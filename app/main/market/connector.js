// The market connector (DEC-249, scenes/market/DESIGN.md): the part that makes the requests. It joins the pure pieces (url.js,
// session.js, table.js) with a `fetch`, a clock and timers that are handed in, so a test drives it with a fake provider.
//
// One round at a time: whatever is due, one request after the other, then the new `quotes@1` table.
//   - the market's days and hours: once a day;
//   - the daily closes: once for each session, and again when the session has closed (its close);
//   - the session's 5-minute bars: at the start, then every 15 minutes, and once when the session has closed;
//   - the last trades: each round while the market is open, every 30 seconds, every 3 minutes while the desktop is covered.
// After the close nothing is asked until the next session, but for the calendar of a new day. Nothing is asked without a key,
// while another scene is active, or while the computer sleeps or is locked (`pace: 'stop'`). An error waits longer each time.
// It never logs the key, a symbol, an address or an answer: a reason, and nothing else.
import { readCappedText } from '../capped-body.js';
import { daysBefore, inNewYork, nextOpen, parseCalendar, sessionAt, stepAt } from './session.js';
import { dailyCloses, parseBars, parseSnapshots, quotesTable, stepCloses } from './table.js';
import { barsUrl, calendarUrl, keyHeaders, snapshotsUrl } from './url.js';

export const INTERVAL_MS = Object.freeze({ normal: 30_000, slow: 3 * 60_000 });
export const TIMEOUT_MS = 10_000;
export const MAX_BYTES = 4 * 1024 * 1024;
export const MAX_PAGES = 20;
export const BARS_MS = 15 * 60_000;
/** The whole market's prices are free once they are 15 minutes old; one minute of margin. */
export const DELAY_MS = 16 * 60_000;
export const MAX_BACKOFF_MS = 10 * 60_000;
/** A refused key does not get better by asking; a new key starts over (`reload`). */
export const KEY_WAIT_MS = 60 * 60_000;
const MAX_WAIT_MS = 60 * 60_000;
/** Enough calendar days for the 30-day chart behind, and the next open after a long weekend ahead. */
const CALENDAR_BACK = 45;
const CALENDAR_AHEAD = 10;
const TOO_LONG = 'the answer is too long';

/**
 * One request with a key that was just typed, for "Save and test": 'ok', 'refused' (Alpaca does not take it) or
 * 'unreachable'. Nothing of it is logged.
 * @param {{fetch: (url: string, init: object) => Promise<Response>, key: {id: string, secret: string}, now?: () => number}} deps
 * @returns {Promise<'ok'|'refused'|'unreachable'>}
 */
export async function testKey({ fetch, key, now = Date.now }) {
  try {
    const response = await fetch(calendarUrl(daysBefore(now(), 0), daysBefore(now(), -7)), {
      headers: keyHeaders(key),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await response.body?.cancel();
    if (response.status === 401 || response.status === 403) return 'refused';
    return response.ok ? 'ok' : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

/**
 * @param {object} deps
 * @param {(url: string, init: object) => Promise<Response>} deps.fetch
 * @param {() => boolean} deps.isOnline
 * @param {() => {pace: 'normal'|'slow'|'stop', key: {id: string, secret: string}|null, symbols: string[]}} deps.getContext
 * @param {(quotes: object|null) => void} [deps.onChange]  a new table, or null: there is none any more
 * @param {() => number} [deps.now]
 * @param {(message: string) => void} [deps.log]
 */
export function createMarketConnector({
  fetch,
  isOnline,
  getContext,
  onChange = () => {},
  now = Date.now,
  log = () => {},
}) {
  let data;
  let table = null;
  let timer = null;
  let running = null; // the AbortController of the round that now runs
  let stopped = true;
  let lastRoundAt = null;
  let retryAt = null;
  let failures = 0;

  function clear() {
    data = {
      calendar: null,
      daily: null,
      bars: null,
      live: {},
      trades: {},
      asked: [], // the symbols of the last table
      unknown: new Set(), // the symbols the provider refused
    };
  }
  clear();

  function look(at) {
    clearTimeout(timer);
    timer = setTimeout(evaluate, Math.max(0, Math.min(at - now(), MAX_WAIT_MS)));
    timer.unref?.();
  }

  /** The session shown at `at`, and whether all of it has been fetched (nothing more to ask until the next one). */
  function view(at) {
    const session = data.calendar && sessionAt(data.calendar.sessions, at);
    if (!session) return { session: null, settled: false };
    const settledAt = session.closeMs + DELAY_MS;
    const settled =
      data.daily?.session === session.date &&
      data.daily.at >= settledAt &&
      data.bars?.session === session.date &&
      data.bars.at >= settledAt;
    return { session, settled, settledAt };
  }

  function evaluate() {
    clearTimeout(timer);
    timer = null;
    if (stopped || running) return;
    const { pace, key } = getContext();
    if (pace === 'stop' || !key) return; // `poke` or `reload` looks again
    const at = now();
    // A clock that was set back leaves the last round in the future: it would hold the requests until the clock caught up.
    if (lastRoundAt > at) {
      lastRoundAt = null;
      retryAt = null;
    }
    if (retryAt !== null && at < retryAt) return look(retryAt);
    const { settled } = view(at);
    const sameDay = data.calendar?.date === inNewYork(at).date;
    if (retryAt === null && lastRoundAt !== null && sameDay) {
      if (settled) return look(nextOpen(data.calendar.sessions, at) ?? at + MAX_WAIT_MS);
      if (at < lastRoundAt + INTERVAL_MS[pace]) return look(lastRoundAt + INTERVAL_MS[pace]);
    }
    if (!isOnline()) return look(at + INTERVAL_MS.normal);
    void round();
  }

  async function round() {
    const controller = new AbortController();
    running = controller;
    lastRoundAt = now();
    retryAt = null;
    try {
      await requests(controller.signal);
      failures = 0;
    } catch (error) {
      if (running === controller) fail(error);
    }
    if (running !== controller) return; // given up: `reload` or `stop` took over
    running = null;
    evaluate();
  }

  function fail(error) {
    if (error.quiet) return; // the computer was locked, or the scene left, in the middle of a round
    if (error.unknownSymbol) {
      data.unknown.add(error.unknownSymbol);
      log('market: a symbol the provider does not know is left out');
      lastRoundAt = null; // the same round again, without it
      return;
    }
    failures++;
    const backoff = Math.min(INTERVAL_MS.normal * 2 ** (failures - 1), MAX_BACKOFF_MS);
    const wait = Math.min(
      Math.max(error.keyRefused ? KEY_WAIT_MS : backoff, error.waitMs ?? 0),
      MAX_WAIT_MS,
    );
    retryAt = now() + wait;
    log(`market: ${error.message} (error ${failures}, next try in ${Math.round(wait / 1000)} s)`);
  }

  async function ask(url, signal) {
    const { key, pace } = getContext();
    if (!key || pace === 'stop') throw Object.assign(new Error('stopped'), { quiet: true });
    const limit = AbortSignal.timeout(TIMEOUT_MS);
    let response;
    let text;
    let failure = null;
    try {
      response = await fetch(url, {
        headers: keyHeaders(key),
        signal: AbortSignal.any([signal, limit]),
      });
      text = await readCappedText(response, MAX_BYTES, TOO_LONG);
    } catch (error) {
      failure = limit.aborted ? 'the request timed out' : reasonOf(error);
    }
    if (failure) throw new Error(failure); // no `cause`: the first error may quote the key
    signal.throwIfAborted();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // Told apart below: an error answer need not be JSON.
    }
    if (!response.ok) {
      const error = new Error(`the provider answered with status ${response.status}`);
      error.keyRefused = response.status === 401 || response.status === 403;
      const after = Number(response.headers?.get?.('retry-after'));
      error.waitMs = Number.isFinite(after) && after > 0 ? after * 1000 : 0;
      const unknown = /^invalid symbol: ([A-Z0-9.]+)$/.exec(json?.message ?? '')?.[1];
      // Only a symbol that was asked for, and only once: each retry then has one symbol less.
      const asked = getContext().symbols.includes(unknown) && !data.unknown.has(unknown);
      if (response.status === 400 && asked) {
        error.unknownSymbol = unknown;
      }
      throw error;
    }
    return required(json, 'the answer is not JSON');
  }

  async function allBars(request, signal) {
    const bars = {};
    let pageToken = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const json = await ask(barsUrl({ ...request, pageToken }), signal);
      const parsed = required(parseBars(json, request.symbols), 'the answer is not bars');
      for (const [symbol, list] of Object.entries(parsed.bars)) (bars[symbol] ??= []).push(...list);
      pageToken = parsed.token;
      if (!pageToken) return bars;
    }
    throw new Error('the bars have too many pages');
  }

  async function requests(signal) {
    const today = inNewYork(now()).date;
    if (data.calendar?.date !== today) {
      const url = calendarUrl(daysBefore(now(), CALENDAR_BACK), daysBefore(now(), -CALENDAR_AHEAD));
      const sessions = required(parseCalendar(await ask(url, signal)), 'the answer is no calendar');
      data.calendar = { date: today, sessions };
    }
    const symbols = getContext().symbols.filter((symbol) => !data.unknown.has(symbol));
    const at = now();
    const { session, settledAt } = view(at);
    if (!session) throw new Error('the calendar has no past session');
    if (!symbols.length) return;
    if (data.bars && data.bars.session !== session.date) {
      data.live = {};
      data.trades = {};
    }
    const end = new Date(at - DELAY_MS).toISOString();

    const daily = data.daily;
    if (daily?.session !== session.date || (at >= settledAt && daily.at < settledAt)) {
      const bars = await allBars(
        { symbols, timeframe: '1Day', start: daysBefore(session.openMs, CALENDAR_BACK), end },
        signal,
      );
      data.daily = { session: session.date, at, closes: dailyCloses(bars) };
    }

    const own = data.bars;
    const barsDue =
      own?.session !== session.date ||
      (at < settledAt ? Math.abs(at - own.at) >= BARS_MS : own.at < settledAt);
    if (barsDue) {
      // In the first 16 minutes of a session the whole market has nothing to give yet.
      const bars =
        at - DELAY_MS > session.openMs
          ? await allBars(
              {
                symbols,
                timeframe: '5Min',
                start: new Date(session.openMs).toISOString(),
                end: new Date(Math.min(at - DELAY_MS, session.closeMs)).toISOString(),
              },
              signal,
            )
          : {};
      data.bars = { session: session.date, at, closes: stepCloses(bars, session) };
    }

    if (at < session.closeMs) {
      const json = await ask(snapshotsUrl(symbols), signal);
      const trades = required(parseSnapshots(json, symbols), 'the answer is no prices');
      data.trades = trades;
      const step = stepAt(session, at);
      for (const [symbol, trade] of Object.entries(trades)) {
        if (step >= 0 && trade.ms >= session.openMs) (data.live[symbol] ??= {})[step] = trade.price;
      }
    }

    data.asked = symbols;
    table = quotesTable({
      sessions: data.calendar.sessions,
      session,
      symbols,
      daily: data.daily.closes,
      final: data.daily.at >= settledAt,
      bars: data.bars.closes,
      live: data.live,
      trades: data.trades,
      now: now(),
    });
    onChange(table);
  }

  function giveUp() {
    clearTimeout(timer);
    timer = null;
    running?.abort();
    running = null;
  }

  return {
    start() {
      stopped = false;
      evaluate();
    },
    stop() {
      stopped = true;
      giveUp();
    },
    /** The symbols with no prices since the last `reload`: refused by the provider, or left out of its answers. */
    unknown: () => [
      ...data.unknown,
      ...(table ? data.asked.filter((symbol) => !Object.hasOwn(table.symbols, symbol)) : []),
    ],
    /** The scene, the cover or the power may have changed: look at once. */
    poke: () => evaluate(),
    /** The computer woke up or was unlocked: the errors before are forgotten. */
    resumed() {
      failures = 0;
      retryAt = null;
      evaluate();
    },
    /** The key or the holdings changed: everything is fetched again. */
    reload() {
      giveUp();
      clear();
      lastRoundAt = null;
      retryAt = null;
      failures = 0;
      if (table) {
        table = null;
        onChange(null);
      }
      evaluate();
    },
    /** The last table, or null. */
    quotes: () => table,
  };
}

/** `value`, or an error with the reason when the answer gave none. */
function required(value, reason) {
  if (value === null) throw new Error(reason);
  return value;
}

/**
 * Why a request could not be made, in words that are safe to log. Never the error's own: the one about a header that cannot
 * be sent quotes the header, and that is the key.
 */
function reasonOf(error) {
  const message = String(error?.message);
  if (message === TOO_LONG) return TOO_LONG;
  return /net::\w+/.exec(message)?.[0] ?? 'the request failed';
}
