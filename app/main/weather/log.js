// The snow log (docs/platform/02 section 11, DEC-91): a rolling hourly record of the temperature, the weather code and the
// rain that the farm house builds its snow cover from (the last 8 days). The cache keeps it; each answer adds its hours; a new
// install, or a cache that was asleep for more than 27 hours, asks for the past 72 hours once so live snow does not fall on bare ground. Pure.

const HOUR = 3_600_000;
/**
 * 8 days of hours. The log keeps the forecast hours too (an answer carries 24 ahead), so about seven days of it are past: the snow
 * cover (V7d) must read only the rows with `ms <= now`.
 */
export const LOG_MAX = 192;
/** A log with fewer past hours than this is seeded again. */
const SEED_BELOW_HOURS = 48;
/**
 * A log whose newest past hour is older than this has a hole in it. It is the same limit as the hole of the snow cover
 * (`MAX_HOLE_MS` in `app/page/world/snow.js`, a test holds them equal): the log keeps the 24 forecast hours of the last answer, so a
 * sleep of more than 27 hours leaves a gap of more than 3 hours before the next answer, and only a seed (the past 72 hours, asked
 * once) fills it. With a longer limit a weekend away lost the live snow for a day.
 */
export const STALE_AFTER = 3 * HOUR;

/**
 * Adds the rows of an answer to the log: sorted by time, one row for each hour (a later answer replaces an earlier one for the
 * same hour, because a past hour of a later answer is nearer the truth than the forecast of it), and at most `LOG_MAX` rows
 * (the oldest go first). Returns a new array; neither argument is changed.
 * @param {{ms: number}[]} log
 * @param {{ms: number}[]} rows
 */
export function mergeLog(log, rows) {
  const byHour = new Map();
  for (const row of log ?? []) byHour.set(row.ms, row);
  for (const row of rows) byHour.set(row.ms, row);
  const merged = [...byHour.values()].sort((a, b) => a.ms - b.ms);
  return merged.length > LOG_MAX ? merged.slice(merged.length - LOG_MAX) : merged;
}

/**
 * Whether the next request should ask for the past 72 hours too: no log, a log whose newest past hour is more than 3 hours old,
 * or fewer than 48 past hours in it.
 * @param {{ms: number}[]} log
 * @param {number} now  epoch milliseconds
 */
export function needsSeed(log, now) {
  const past = (log ?? []).filter((row) => row.ms <= now);
  if (past.length === 0) return true;
  if (now - past.at(-1).ms > STALE_AFTER) return true;
  return past.length < SEED_BELOW_HOURS;
}
