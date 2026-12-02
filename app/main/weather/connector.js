// The weather connector (v0.3, V7c; docs/platform/02 section 11): the part that makes the request. It joins the pure pieces of V7a and
// V7b (the URL, the parser, the schedule, the cache) with a `fetch`, a clock and timers that are handed in, so a test drives it with
// a fake provider and fake timers and never touches the network. The main process gives it Electron's `net.fetch` (the system proxy
// and the system's trusted certificates, `Re W-91`) and `net.isOnline`.
//
// What it does:
//   - it asks `decide` (schedule.js) whether a request is due: only while a weather scene is active, the player allowed it and there
//     is a place; the hour is counted from the last good answer, minus the offset of the install;
//   - it makes one request at a time, with a timeout (DEC-88, 10 s) and a cap on the bytes read, and refuses an answer that does not
//     match the place that was asked for;
//   - an error backs off (1, 2, 4 ... 32 minutes, then the hour), and a `Retry-After` can only lengthen it;
//   - after a wake or an unlock the network needs a few seconds, so the first errors there are retried after 5, 15 and 45 seconds and
//     are not counted as errors of the schedule (`RESUME_RETRY_MS`);
//   - what the world sees is the table of the cache while it is live, for this place and allowed by the player (`rows()`), and the
//     log the snow cover is built from (`snowLog()`), each a new array at each answer; the player turning the weather off, or the
//     network setting going to Never, makes both null at the next look (`poke()`).
// It never logs the place, the URL or the answer: a reason, and nothing else.

import { applyAnswer, forPlace, liveRows, samePlace } from './cache.js';
import { needsSeed } from './log.js';
import { MAX_BYTES, parseForecast } from './parse.js';
import {
  MAX_BACKOFF_MS,
  RESUME_RETRY_MS,
  afterFailure,
  afterSuccess,
  decide,
  initialState,
  parseRetryAfter,
  pickOffset,
} from './schedule.js';
import { forecastUrl } from './url.js';
import { kindOfCode } from './wmo.js';

/** A request that has not finished in this time is given up (DEC-88). */
export const TIMEOUT_MS = 10_000;
/** How long after a wake the first errors are forgiven: the three quick retries (65 s) and some margin. */
const WAKE_WINDOW_MS = 2 * 60_000;
/** While a request is due but the system says there is no network, the connector looks again this often (Electron has no event for it in main). */
export const OFFLINE_CHECK_MS = 30_000;

/** Reads the body of a response as text, and gives up (without reading the rest) when it is longer than `maxBytes`. */
export async function readCapped(response, maxBytes = MAX_BYTES) {
  const declared = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await response.body?.cancel?.().catch?.(() => {});
    throw new Error('the answer is too long');
  }
  if (!response.body?.getReader) {
    const text = await response.text();
    if (text.length > maxBytes) throw new Error('the answer is too long');
    return text;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new Error('the answer is too long');
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

/**
 * @typedef {object} Context
 * @property {boolean} active  a scene that reads the weather is the active scene
 * @property {boolean} allowed  the player allowed requests to the provider (V8 gives the real answer; no consent: false)
 * @property {{latitude: number, longitude: number}|null} place  the player's place, or null
 */

/**
 * @param {object} deps
 * @param {{load: () => object, save: (state: object) => void, flush?: () => void}} deps.cache  `createWeatherCache` of cache.js
 * @param {(url: string, init: {signal: AbortSignal}) => Promise<Response>} deps.fetch  Electron's `net.fetch` (a fake one in tests)
 * @param {() => boolean} deps.isOnline  `net.isOnline`
 * @param {() => Context} deps.getContext
 * @param {(rows: object[]|null, snowLog: object[]|null) => void} [deps.onChange]  what the world sees changed: the table and the
 *        log of the snow (a new array each, or null: simulated)
 * @param {() => number} [deps.now]
 * @param {() => number} [deps.random]  one number in [0, 1), for the offset of the install, drawn once
 * @param {(place: object, options: {seed: boolean}) => string} [deps.buildUrl]
 * @param {(message: string) => void} [deps.log]
 */
export function createWeatherConnector({
  cache,
  fetch,
  isOnline,
  getContext,
  onChange = () => {},
  now = Date.now,
  random = Math.random,
  buildUrl = forecastUrl,
  log = () => {},
}) {
  let state = null;
  let sched = null;
  let timer = null;
  let busy = false;
  let stopped = false;
  let abort = null;
  // The request that now runs was given up because the player no longer allows it: nothing of it is kept or counted.
  let dropped = false;
  // The quick retries after a wake: how many were used, and until when the wake counts (a deadline, so a wake that finds nothing
  // due does not forgive an error of the next hour).
  let resumeStep = 0;
  let resumeUntil = 0;
  // A wake was reported and nothing has been decided yet; and the request that now runs (or its quick retry) is the wake's own.
  let wakePending = false;
  let wakeChain = false;
  let shown;
  let shownLog;
  let reducedFrom = null;
  let reduced = null;

  const usable = (context) => Boolean(context.active && context.allowed && context.place);

  function start() {
    stopped = false;
    state = cache.load();
    if (state.offsetMs === null) {
      state = { ...state, offsetMs: pickOffset(random()) };
      cache.save(state);
    }
    sched = { ...initialState(state.offsetMs), lastOkAt: state.fetchedAt };
    shown = undefined;
    shownLog = undefined;
    evaluate();
  }

  function stop() {
    stopped = true;
    clearTimeout(timer);
    timer = null;
    abort?.abort();
    cache.flush?.();
  }

  /** The table for the world now: the rows while they are live and for this place, else null (the weather is simulated). */
  function rows() {
    const { place, allowed } = getContext();
    // What the player has not allowed (or has switched off since) is not shown: the scene is simulated at once, whatever the cache holds.
    return allowed && place && state ? liveRows(state, place, now()) : null;
  }

  /**
   * The hourly log for the snow cover of the world (V7d): `{ms, kind, tempC, precipMmH}` for each hour, the kind from the WMO code,
   * for this place, or null. A new array whenever the stored log changes. The world reads only the rows up to its clock.
   */
  function snowLog() {
    const { place, allowed } = getContext();
    if (!allowed || !place || !state || state.log.length === 0 || !samePlace(state.place, place)) {
      return null;
    }
    if (reducedFrom !== state.log) {
      reducedFrom = state.log;
      reduced = state.log.map((row) => ({
        ms: row.ms,
        kind: kindOfCode(row.code),
        tempC: row.tempC,
        precipMmH: row.precipMmH,
      }));
    }
    return reduced;
  }

  function emitIfChanged() {
    const next = rows();
    const log = snowLog();
    if (next === shown && log === shownLog) return;
    shown = next;
    shownLog = log;
    onChange(next, log);
  }

  function look(at) {
    clearTimeout(timer);
    timer = setTimeout(evaluate, Math.max(0, Math.min(at - now(), MAX_BACKOFF_MS)));
    timer.unref?.();
  }

  /** The place the player has now: a table and a log of another place are dropped, and the first request for the new one is due. */
  function followPlace(place) {
    // A state that holds no place (no table, no log yet) has nothing to drop: and must keep its errors.
    if (!place || !state.place || samePlace(state.place, place)) return;
    state = forPlace(state, place);
    sched = { ...sched, lastOkAt: null, failures: 0, retryAt: null };
  }

  function evaluate() {
    if (stopped || !state) return;
    clearTimeout(timer);
    timer = null;
    if (busy) {
      // "Never", or "Use live weather" turned off, while a request is on its way: give it up, and the world is simulated now.
      if (!getContext().allowed) {
        dropped = true;
        abort?.abort();
        emitIfChanged();
      }
      return;
    }
    const context = getContext();
    followPlace(context.place);
    emitIfChanged();
    const usableNow = usable(context);
    if (!usableNow) wakeChain = false; // a wake's quick retries do not wait for a scene or a yes that may come much later
    const next = decide(sched, now(), { active: usableNow, online: isOnline() });
    if (next.action === 'fetch') {
      // Only a request that the wake itself made is forgiven; an error of an ordinary hour counts, whenever the computer slept.
      if (wakePending) wakeChain = true;
      wakePending = false;
      void request(context.place);
    } else if (next.at !== null) {
      wakePending = false; // nothing was due at the wake
      look(next.at);
    } else if (usableNow) {
      look(now() + OFFLINE_CHECK_MS); // due, but no network: the wake stays pending, and the next look may be the wake's request
    } else {
      wakePending = false;
    }
  }

  async function request(place) {
    busy = true;
    dropped = false;
    const controller = new AbortController();
    abort = controller;
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let failure = null;
    try {
      const response = await fetch(buildUrl(place, { seed: needsSeed(state.log, now()) }), {
        signal: controller.signal,
      });
      if (!response.ok) {
        failure = {
          reason: `the provider answered with status ${response.status}`,
          retryAfterMs: parseRetryAfter(response.headers?.get?.('retry-after'), now()),
        };
        await response.body?.cancel?.().catch?.(() => {});
      } else {
        const text = await readCapped(response);
        const parsed = parseForecast(text, place);
        if (!parsed.ok) failure = { reason: parsed.reason };
        else if (stopped || dropped || !samePlace(place, getContext().place)) {
          failure = { drop: true };
        } else {
          state = applyAnswer(state, place, parsed, now());
          cache.save(state);
          sched = afterSuccess(sched, now());
          wakeChain = false;
        }
      }
    } catch (error) {
      failure = { reason: controller.signal.aborted ? 'the request timed out' : errorText(error) };
    } finally {
      clearTimeout(timeout);
      abort = null;
      busy = false;
    }
    if (stopped) return;
    if (failure && !failure.drop && !dropped) fail(failure);
    evaluate();
  }

  function fail({ reason, retryAfterMs }) {
    // A `Retry-After` is the provider's own word and only lengthens the wait, so it never counts as the network coming back.
    const waking =
      wakeChain &&
      now() < resumeUntil &&
      resumeStep < RESUME_RETRY_MS.length &&
      retryAfterMs == null;
    if (waking) {
      // Just after a wake: the network is not back yet. Not an error of the schedule; the same request again, a little later.
      log(`weather: ${reason} (retry ${resumeStep + 1} after the wake)`);
      const wait = RESUME_RETRY_MS[resumeStep++];
      const at = now() + wait;
      sched = { ...sched, retryAt: at };
      return;
    }
    wakeChain = false;
    sched = afterFailure(sched, now(), { retryAfterMs });
    log(
      `weather: ${reason} (error ${sched.failures}, next try in ${Math.round((sched.retryAt - now()) / 60_000)} min)`,
    );
  }

  return {
    start,
    stop,
    /** The scene, the setting, the place or the network may have changed: look at once. */
    poke: () => evaluate(),
    /** The computer woke up or was unlocked: look at once, and forgive the first errors while the network comes back. */
    resumed() {
      // A second event (resume, then unlock-screen a few seconds later) goes on with the chain that is running: it does not start
      // the three quick retries again, and it does not lose the ones that are left.
      if (!wakeChain) resumeStep = 0;
      resumeUntil = now() + WAKE_WINDOW_MS;
      // A request that is on its way when the computer wakes up was made before the network was back: its error is the wake's.
      wakePending = !busy;
      wakeChain = wakeChain || busy;
      evaluate();
    },
    rows,
    snowLog,
  };
}

const errorText = (error) => String(error?.message ?? error).slice(0, 200);
