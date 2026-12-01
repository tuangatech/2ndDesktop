// The snow cover from the hourly log of the weather connector (v0.3, V7d; docs/platform/02 section 11, DEC-91). Pure.
//
// The simulation builds the cover from the last eight days in four-hour blocks (`snowCoverAt` in weather.js): a block of snow adds
// `0.35 * precipitation + 0.1`, a block above freezing melts `0.012 * temperature`. This is the same rule for real hours: one hour
// is a quarter of a block. The log rows are `{ ms, kind, tempC, precipMmH }` (the connector reduces the stored log to these: the
// kind comes from the WMO code), one for each hour, oldest first; the rain of a row fell in the hour that ENDS at its `ms`.
//
// Only the rows with `ms <= now` are read: an answer also carries the next 24 hours, which are a forecast and not what fell. Where
// the log does not reach (it starts later than eight days ago, or has a hole of more than three hours, after a long sleep) the
// days before come from the simulated cover at the start of the unbroken stretch, so live snow never falls on bare ground. A log
// that is too short, or whose newest past hour is too old, gives null: the caller uses the simulated cover.

import { BLOCK_HOURS, SNOW_BELOW, precipitationAmount } from './weather.js';
import { clamp01 } from './math.js';

const HOUR = 3_600_000;
/** An unbroken stretch of fewer past hours than this is not enough to say how much snow lies. */
export const MIN_PAST_HOURS = 24;
/** The widest gap between two rows that still belongs to one stretch. */
export const MAX_HOLE_MS = 3 * HOUR;
/** The newest past row may be this old; a log that stopped longer ago says nothing about now. */
export const MAX_STALE_MS = 6 * HOUR;

const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const FALLING = new Set(['rain', 'drizzle', 'storm']);

/** The cover after one hour of the log: snow adds, a temperature above freezing melts; a hole in the numbers changes nothing. */
function afterHour(cover, row, summer) {
  const snowing =
    row.kind === 'snow' ||
    (FALLING.has(row.kind) && finite(row.tempC) && row.tempC <= SNOW_BELOW && !summer);
  if (snowing) {
    const amount = precipitationAmount(finite(row.precipMmH) ? row.precipMmH : 0);
    return clamp01(cover + (0.35 * amount + 0.1) / BLOCK_HOURS);
  }
  if (finite(row.tempC) && row.tempC > 0) return clamp01(cover - (0.012 * row.tempC) / BLOCK_HOURS);
  return cover;
}

/**
 * The snow cover at `ms` from the log, or null when the log cannot say.
 * @param {{ms: number, kind: string, tempC: number|null, precipMmH: number|null}[]|null} log  oldest first, one row for each hour
 * @param {number} ms
 * @param {object} options
 * @param {(ms: number) => number} options.seedCover  the simulated cover at a moment: where an unbroken stretch starts
 * @param {(ms: number) => boolean} options.summerAt  whether the place is in its summer then (rain never falls as snow in it)
 * @returns {number|null}
 */
export function liveSnowCover(log, ms, { seedCover, summerAt }) {
  if (!Array.isArray(log) || log.length === 0) return null;
  // The rows up to now (`ms <= now`); a binary search, since the log is sorted.
  let low = 0;
  let high = log.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (log[mid].ms <= ms) low = mid + 1;
    else high = mid;
  }
  const end = low;
  if (end === 0 || ms - log[end - 1].ms > MAX_STALE_MS) return null;
  let first = end - 1;
  while (first > 0 && log[first].ms - log[first - 1].ms <= MAX_HOLE_MS) first--;
  if (end - first < MIN_PAST_HOURS) return null;
  let cover = clamp01(seedCover(log[first].ms));
  for (let i = first + 1; i < end; i++) cover = afterHour(cover, log[i], summerAt(log[i].ms));
  return cover;
}
