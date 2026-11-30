// When the weather connector asks the provider (docs/platform/02 section 11, "When the weather is fetched"). Pure: the state
// and the clock go in, an answer comes out, and nothing here reads the time, the network or a random number. The connector (V7c)
// calls `decide` at every moment the rule may have changed (a timer, a wake, an unlock, a change of the network, a scene that was
// chosen) and does what it says.
//
// The rule, in short: one request an hour while the computer is awake and a weather scene is the active scene. The hour is
// counted from the last answer that worked, shortened by the install's own offset (0 to 10 minutes, picked once), so two
// requests are 50 to 60 minutes apart and a thousand computers do not call on the hour. An error is not "the hour's request": it
// backs off (1, 2, 4, 8, 16, 32 minutes, then the hour) and the next answer that works starts the hour again.
//
// The state: `{ offsetMs, lastOkAt, failures, retryAt }`; `lastOkAt` is null before the first answer, `failures` counts the errors
// since the last answer that worked, `retryAt` is the earliest moment of the next try after an error (or null).

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** The hour between two requests. */
export const INTERVAL_MS = HOUR;
/** The offset of an install is below this (10 minutes); with it two requests are never less than 50 minutes apart. */
export const MAX_OFFSET_MS = 10 * MINUTE;
/** No retry waits longer than the hour, and no `Retry-After` of the provider is believed beyond it. */
export const MAX_BACKOFF_MS = HOUR;
/** A table older than this is not live any more: the scene is simulated again (`platform/02` section 11, "Old data"). */
export const MAX_AGE_MS = 24 * HOUR;
/** A clock that went back (a table "from the future") by more than this makes the table unusable and the next request due. */
const CLOCK_SKEW_MS = 5 * MINUTE;
/** After a wake the network needs a few seconds (`platform/02` section 11, the Mac's `Re W-91`): the delays of the three retries. */
export const RESUME_RETRY_MS = Object.freeze([5_000, 15_000, 45_000]);

/** A new state: no answer yet, no error. */
export function initialState(offsetMs = 0) {
  return { offsetMs: clampOffset(offsetMs), lastOkAt: null, failures: 0, retryAt: null };
}

const clampOffset = (value) =>
  Number.isFinite(value) ? Math.min(MAX_OFFSET_MS - 1, Math.max(0, Math.floor(value))) : 0;

/**
 * The offset of an install, from one number in [0, 1) that the caller draws once and saves. The offset is a spread of load, not a
 * secret, so the caller may use `Math.random` here (the weather connector is not a scene).
 * @param {number} unit
 */
export const pickOffset = (unit) => clampOffset(unit * MAX_OFFSET_MS);

/** The wait after the n-th error in a row (n starts at 1): 1, 2, 4, 8, 16, 32 minutes, then the hour. */
export function backoffMs(failures) {
  if (!Number.isFinite(failures) || failures < 1) return 0;
  return Math.min(MAX_BACKOFF_MS, MINUTE * 2 ** Math.min(failures - 1, 20));
}

/** The state after an answer that was checked and kept. */
export function afterSuccess(state, now) {
  return { ...state, lastOkAt: now, failures: 0, retryAt: null };
}

/**
 * The state after a request that failed (no network, a timeout, a status that is not 200, an answer that was refused).
 * @param {{retryAfterMs?: number}} [options]  the `Retry-After` of a 429 or 503, in milliseconds: it can only make the wait longer, and
 *        never longer than the hour
 */
export function afterFailure(state, now, { retryAfterMs } = {}) {
  const failures = state.failures + 1;
  let wait = backoffMs(failures);
  if (Number.isFinite(retryAfterMs) && retryAfterMs > 0) {
    wait = Math.max(wait, Math.min(retryAfterMs, MAX_BACKOFF_MS));
  }
  return { ...state, failures, retryAt: now + wait };
}

/** A `Retry-After` header (seconds, or a date) as milliseconds from `now`; null when it is missing or not understood. */
export function parseRetryAfter(value, now) {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const text = value.trim();
  if (/^\d+$/.test(text)) return Math.min(Number(text), 24 * 3600) * 1000;
  if (!/^[A-Za-z]{3},/.test(text)) return null; // an HTTP date starts with the day ("Wed, 21 Oct ..."); `Date.parse` takes almost anything
  const date = Date.parse(text);
  return Number.isFinite(date) ? Math.max(0, date - now) : null;
}

/** Whether the clock says the last answer came from the future (the clock was set back): it proves nothing, so a request is due. */
const fromTheFuture = (state, now) =>
  state.lastOkAt !== null && state.lastOkAt > now + CLOCK_SKEW_MS;

/**
 * The earliest moment of the next request, whatever else is true (the scene, the network): now when there is no answer yet or the
 * clock went back, else the last answer plus the hour minus the offset, and after an error not before `retryAt`.
 * @returns {number} epoch milliseconds (a moment that is already past means "now")
 */
export function nextDueAt(state, now) {
  // `retryAt` was made with the clock of that moment: if the clock was set back since, it can be a day away, so it never counts
  // for more than the longest wait of one error from now.
  const retryAt = state.retryAt === null ? null : Math.min(state.retryAt, now + MAX_BACKOFF_MS);
  if (state.lastOkAt === null || fromTheFuture(state, now)) return retryAt ?? now;
  const due = state.lastOkAt + INTERVAL_MS - state.offsetMs;
  return Math.max(due, retryAt ?? 0);
}

/**
 * What to do now.
 * @param {ReturnType<typeof initialState>} state
 * @param {number} now
 * @param {{active: boolean, online: boolean}} context  `active`: a scene that uses weather is the active scene (and the player
 *        allowed the requests, and there is a place), `online`: the system says there is a network
 * @returns {{action: 'fetch'} | {action: 'wait', at: number|null}}  `at` is when to look again by the clock (null: nothing to wait
 *          for by the clock, only for a change of `active` or `online`)
 */
export function decide(state, now, { active, online }) {
  if (!active) return { action: 'wait', at: null };
  const due = nextDueAt(state, now);
  if (due > now) return { action: 'wait', at: due };
  if (!online) return { action: 'wait', at: null };
  return { action: 'fetch' };
}

/** Whether a table that was fetched at `fetchedAt` may still be shown as live at `now` (not older than 24 hours, not from the future). */
export function tableIsLive(fetchedAt, now) {
  if (!Number.isFinite(fetchedAt)) return false;
  return fetchedAt <= now + CLOCK_SKEW_MS && now - fetchedAt <= MAX_AGE_MS;
}
