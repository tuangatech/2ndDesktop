// The market connector (DEC-249, scenes/market/DESIGN.md): the part that makes the requests. It joins the pure pieces (url.js,
// session.js, table.js) with a `fetch`, a clock and timers that are handed in, so a test drives it with a fake provider.
//
// One round at a time: whatever is due, one request after the other, then the new `quotes@1` table.
//   - the market's days and hours: once a day;
//   - the daily closes: once for each session, and again when the session has closed (its close);
//   - the session's 5-minute bars: at the start, then every 15 minutes, and once when the session has closed. The whole
//     market's are 16 minutes late, so the steps since then are taken from the one exchange whose newest bars are free;
//   - the last trades: each round while the market is open, every 30 seconds, every 3 minutes while the desktop is covered,
//     and nothing once it has been covered for half an hour (`poke` starts again when it is uncovered).
// A change of the symbols waits a few seconds for the next one, and asks only for the symbols it has not got.
// After the close nothing is asked until the next session, but for the calendar of a new day. Nothing is asked without a key,
// while another scene is active, or while the computer sleeps or is locked (`pace: 'stop'`). An error waits longer each time.
// It never logs the key, a symbol, an address or an answer: a reason, and nothing else.
import { fetchText, TIMED_OUT } from '../provider-fetch.js';
import {
  daysBefore,
  inNewYork,
  nextOpen,
  parseCalendar,
  sessionAt,
  STEP_MS,
  stepAt,
} from './session.js';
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
/** A change of the symbols waits this long for the next one: each one typed into Settings is a change. */
export const RELOAD_WAIT_MS = 3_000;
/** Covered for this long, nobody looks at the prices: nothing is asked until the desktop is uncovered. */
export const COVER_LIMIT_MS = 30 * 60_000;
/** A refused key does not get better by asking; a new key starts over (`reload`). */
export const KEY_WAIT_MS = 60 * 60_000;
/** A table older than this while the market is open is not called up to date. */
const FRESH_MS = 10 * 60_000;
const MAX_WAIT_MS = 60 * 60_000;
/** Enough calendar days for the 30-day chart behind, and the next open after a long weekend ahead. */
const CALENDAR_BACK = 45;
const CALENDAR_AHEAD = 10;
const TOO_LONG = 'the answer is too long';
/** A 403 with these words is about what the plan gives (too recent a time, say), not about the key. */
const NOT_IN_PLAN = /subscription does not permit/i;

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
 * @param {(quotes: object|null) => void} [deps.onChange]  a new table, or null: there is none any more; also the same one
 *   again when `health()` changes without a new table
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
  let refused = false; // the provider does not take the key, until a round with it succeeds
  let toldHealth = '{}'; // what `health()` was at the last `onChange`
  let coveredSince = null; // when the pace became 'slow', while it has been

  function clear() {
    data = {
      calendar: null,
      daily: null, // {session, at, closes, symbols: the symbols asked for}
      bars: null, // the same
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
    if (pace === 'stop' || !key) {
      coveredSince = null;
      return; // `poke` or `reload` looks again
    }
    const at = now();
    if (pace === 'slow') {
      coveredSince ??= at;
      if (at - coveredSince >= COVER_LIMIT_MS) return; // `poke` looks again when it is uncovered
    } else {
      coveredSince = null;
    }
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
    if (!isOnline()) {
      tellHealth();
      return look(at + INTERVAL_MS.normal);
    }
    void round();
  }

  function publish() {
    toldHealth = JSON.stringify(health());
    onChange(table);
  }

  /** The prices stopped or the key was refused: the listener hears of it though the table is the same. */
  function tellHealth() {
    if (JSON.stringify(health()) !== toldHealth) publish();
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
    if (error.keyRefused) refused = true;
    tellHealth();
  }

  async function ask(url, signal) {
    const { key, pace } = getContext();
    if (!key || pace === 'stop') throw Object.assign(new Error('stopped'), { quiet: true });
    let response;
    let text;
    let failure = null;
    try {
      ({ response, text } = await fetchText(fetch, url, {
        headers: keyHeaders(key),
        signal,
        timeoutMs: TIMEOUT_MS,
        maxBytes: MAX_BYTES,
        tooLong: TOO_LONG,
        readFailed: true, // an error answer may say why (an unknown symbol, a plan without the data)
      }));
    } catch (error) {
      failure = reasonOf(error);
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
      error.keyRefused =
        response.status === 401 ||
        (response.status === 403 && !NOT_IN_PLAN.test(json?.message ?? ''));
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
    if (!symbols.length) {
      // Nothing is asked for any more, so a table kept from before would only grow old.
      if (table) {
        table = null;
        publish();
      }
      return;
    }
    if (data.bars && data.bars.session !== session.date) {
      data.live = {};
      data.trades = {};
    }
    const end = new Date(at - DELAY_MS).toISOString();

    // What is due is asked for all the symbols; what is not due, only for those not fetched yet (added in Settings since).
    const daily = data.daily;
    const dailyDue = daily?.session !== session.date || (at >= settledAt && daily.at < settledAt);
    const newDaily = dailyDue ? symbols : symbols.filter((symbol) => !daily.symbols.has(symbol));
    if (newDaily.length) {
      const bars = await allBars(
        {
          symbols: newDaily,
          timeframe: '1Day',
          start: daysBefore(session.openMs, CALENDAR_BACK),
          end,
        },
        signal,
      );
      data.daily = {
        session: session.date,
        at: dailyDue ? at : daily.at,
        closes: { ...(dailyDue ? null : daily.closes), ...dailyCloses(bars) },
        symbols: new Set([...(dailyDue ? [] : daily.symbols), ...newDaily]),
      };
    }

    const own = data.bars;
    const barsDue =
      own?.session !== session.date ||
      (at < settledAt ? Math.abs(at - own.at) >= BARS_MS : own.at < settledAt);
    const newBars = barsDue ? symbols : symbols.filter((symbol) => !own.symbols.has(symbol));
    if (newBars.length) {
      // In the first 16 minutes of a session the whole market has nothing to give yet.
      const until = Math.min(at - DELAY_MS, session.closeMs);
      const bars =
        until > session.openMs ? await sessionBars(newBars, session.openMs, until, signal) : {};
      // A step that is still being made at `until` would hold an older price than the one seen since.
      const whole = Object.fromEntries(
        Object.entries(bars).map(([symbol, list]) => [
          symbol,
          list.filter((bar) => bar.ms + STEP_MS <= until),
        ]),
      );
      data.bars = {
        session: session.date,
        at: barsDue ? at : own.at,
        closes: { ...(barsDue ? null : own.closes), ...stepCloses(whole, session) },
        symbols: new Set([...(barsDue ? [] : own.symbols), ...newBars]),
      };
      const steps = Math.max(0, Math.floor((until - session.openMs) / STEP_MS));
      await fillNewest(newBars, session, session.openMs + steps * STEP_MS, at, signal);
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

    refused = false;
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
    publish();
  }

  const sessionBars = (symbols, from, to, signal, feed) =>
    allBars(
      {
        symbols,
        timeframe: '5Min',
        start: new Date(from).toISOString(),
        end: new Date(to).toISOString(),
        feed,
      },
      signal,
    );

  /**
   * The steps the whole market's bars do not reach yet, after a start or a sleep: without them the line of today would lie
   * flat and then jump. A price seen at the time stays. It is only a nicety, so a failure does not stop the prices.
   */
  async function fillNewest(symbols, session, from, at, signal) {
    const to = Math.min(at, session.closeMs);
    if (from >= to) return;
    let bars;
    try {
      bars = await sessionBars(symbols, from, to, signal, 'iex');
    } catch (error) {
      if (error.quiet || signal.aborted) throw error;
      log('market: the newest bars were not given');
      return;
    }
    for (const [symbol, steps] of Object.entries(stepCloses(bars, session))) {
      for (const [step, close] of Object.entries(steps)) (data.live[symbol] ??= {})[step] ??= close;
    }
  }

  function giveUp() {
    clearTimeout(timer);
    timer = null;
    running?.abort();
    running = null;
  }

  /**
   * How the key is doing, for Settings: `{refused: true}`; `{updated: {open, time, day}}` while the prices arrive; else
   * `{}`, when nothing can be said.
   */
  function health() {
    if (refused) return { refused: true };
    if (!table || failures || !isOnline()) return {};
    if (table.open && now() - table.updatedAt > FRESH_MS) return {};
    return { updated: { open: table.open, time: table.time, day: table.day } };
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
    health,
    /** The computer woke up or was unlocked: the errors before are forgotten. */
    resumed() {
      failures = 0;
      retryAt = null;
      evaluate();
    },
    /**
     * The key or the symbols changed. The market's days are the same for any key and symbols, so they are kept. With
     * `keepTable` (the same key, other symbols) the last table stays until the new one, so the board does not empty for a
     * moment, what was fetched is kept for the symbols still asked for, and the next round waits `RELOAD_WAIT_MS` in case
     * more changes follow. A new key starts over at once. Either is the owner at work, so the half hour of cover starts
     * again: Settings can be open over a covered desktop.
     */
    reload({ keepTable = false } = {}) {
      giveUp();
      coveredSince = null;
      const kept = data;
      clear();
      data.calendar = kept.calendar;
      lastRoundAt = null;
      retryAt = null;
      failures = 0;
      if (keepTable) {
        Object.assign(data, { ...kept, unknown: new Set() }); // a symbol refused before is tried again
        look(now() + RELOAD_WAIT_MS);
        return;
      }
      refused = false;
      if (table) {
        table = null;
        publish();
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
  if (message === TOO_LONG || message === TIMED_OUT) return message;
  return /net::\w+/.exec(message)?.[0] ?? 'the request failed';
}
