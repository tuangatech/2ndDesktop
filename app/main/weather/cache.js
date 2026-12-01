// The disk cache of the weather connector (docs/platform/02 section 11): the newest table, the snow log, the place they are for and
// the install's offset, in one small file (`weather-cache.json` in the data folder). The file is **not trusted**: it can be old, cut,
// edited or from another version, so what is read is checked row by row and a part that is wrong is dropped (never repaired), and
// the table of another place is not used. Everything here is pure except `createWeatherCache`, which only wraps the safe JSON
// files of `store.js` (atomic writes, a backup, a damaged file moved aside).
//
// The state: `{ offsetMs, fetchedAt, place, rows, log }`. `offsetMs` is null until the install has picked its offset (0 is a legal pick). `fetchedAt` is when the table arrived (epoch ms, null with no table),
// `place` the rounded place it is for, `rows` the table (the rows of `parse.js`), `log` the snow log.

import path from 'node:path';
import { createDebouncedWriter, readJson } from '../store.js';
import { mergeLog, LOG_MAX } from './log.js';
import { MAX_ROWS, VARIABLES } from './parse.js';
import { MAX_OFFSET_MS, tableIsLive } from './schedule.js';
import { roundCoordinate } from './url.js';
import { KINDS } from './wmo.js';

export const CACHE_FILE = 'weather-cache.json';
const VERSION = 1;
const HOUR = 3_600_000;
/** No time before this (2020-01-01) is a weather hour; the same limit as `parse.js`. */
const EARLIEST_MS = 1_577_836_800_000;

/** An empty cache: no table, no log, no place. */
export const emptyCache = (offsetMs = null) => ({
  offsetMs,
  fetchedAt: null,
  place: null,
  rows: [],
  log: [],
});

const isNumberIn = (value, [low, high]) =>
  typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high;
const nullOr = (value, range) => value === null || isNumberIn(value, range);
const isHour = (ms) => Number.isInteger(ms) && ms >= EARLIEST_MS && ms % HOUR === 0;
const isObject = (value) => value !== null && typeof value === 'object';

function validRow(row) {
  return (
    isObject(row) &&
    isHour(row.ms) &&
    KINDS.includes(row.kind) &&
    nullOr(row.cloud, [0, 1]) &&
    nullOr(row.precipMmH, VARIABLES.precipitation) &&
    nullOr(row.windMs, VARIABLES.wind_speed_10m) &&
    nullOr(row.windDeg, VARIABLES.wind_direction_10m) &&
    nullOr(row.tempC, VARIABLES.temperature_2m)
  );
}

function validLogRow(row) {
  return (
    isObject(row) &&
    isHour(row.ms) &&
    nullOr(row.tempC, VARIABLES.temperature_2m) &&
    (row.code === null ||
      (Number.isInteger(row.code) && isNumberIn(row.code, VARIABLES.weather_code))) &&
    nullOr(row.precipMmH, VARIABLES.precipitation)
  );
}

const ROW_FIELDS = ['ms', 'kind', 'cloud', 'precipMmH', 'windMs', 'windDeg', 'tempC'];
const LOG_FIELDS = ['ms', 'tempC', 'code', 'precipMmH'];

/**
 * A copy of a list of valid rows, one for each hour, oldest first, of at most `max` rows, holding only the `fields` that are
 * known (nothing else that was in the file goes on); else null (the whole list is dropped). `step` is the gap that must be
 * between two rows: the hour for the table (parse.js insists on it), none for the log (a long sleep leaves gaps in it).
 */
function checkedList(list, valid, max, fields, step = null) {
  if (!Array.isArray(list) || list.length > max) return null;
  for (let i = 0; i < list.length; i++) {
    if (!valid(list[i])) return null;
    if (i > 0 && list[i].ms <= list[i - 1].ms) return null;
    if (step !== null && i > 0 && list[i].ms - list[i - 1].ms !== step) return null;
  }
  return list.map((row) => Object.fromEntries(fields.map((name) => [name, row[name]])));
}

const roundedPlace = (place) =>
  isObject(place) &&
  Number.isFinite(place.latitude) &&
  Number.isFinite(place.longitude) &&
  Math.abs(place.latitude) <= 90 &&
  Math.abs(place.longitude) <= 180
    ? { latitude: roundCoordinate(place.latitude), longitude: roundCoordinate(place.longitude) }
    : null;

/** Whether two places are the same place at the precision that leaves the machine (0.1 degree). */
export function samePlace(a, b) {
  const x = roundedPlace(a);
  const y = roundedPlace(b);
  if (!x || !y || x.latitude !== y.latitude) return false;
  // 180 and -180 are one meridian, as in `parseForecast`.
  const gap = Math.abs(x.longitude - y.longitude);
  return Math.min(gap, 360 - gap) < 0.05;
}

/**
 * Makes a state from what was read from the disk. Never throws. The offset is kept when it is in range (it is no secret and its
 * only job is to spread the load); the table, its time and the place stand or fall together; the log is checked by itself.
 * @param {unknown} data  the parsed JSON, or anything
 */
export function normalizeCache(data) {
  if (!isObject(data) || Array.isArray(data) || data.version !== VERSION) return emptyCache();
  const state = emptyCache(
    isNumberIn(data.offsetMs, [0, MAX_OFFSET_MS - 1]) ? Math.floor(data.offsetMs) : null,
  );
  const place = roundedPlace(data.place);
  if (!place) return state; // without its place a table and a log mean nothing
  const rows = checkedList(data.rows, validRow, MAX_ROWS, ROW_FIELDS, HOUR);
  if (rows && rows.length > 0 && Number.isFinite(data.fetchedAt) && data.fetchedAt > 0) {
    state.fetchedAt = data.fetchedAt;
    state.rows = rows;
  }
  const log = checkedList(data.log, validLogRow, LOG_MAX, LOG_FIELDS);
  if (log) state.log = log;
  if (state.fetchedAt !== null || state.log.length > 0) state.place = place;
  return state;
}

/** The same state for the player's place now: a table and a log made for another place are dropped, the offset stays. */
export function forPlace(state, place) {
  return state.place && samePlace(state.place, place) ? state : emptyCache(state.offsetMs);
}

/**
 * The state after an answer that was checked (`parseForecast`): the table is replaced, the log gets the new hours (and starts
 * again when the place changed), and the time and the place are the answer's.
 * @param {ReturnType<typeof emptyCache>} state
 * @param {{latitude: number, longitude: number}} place  the place that was asked for
 * @param {{rows: object[], log: object[]}} parsed
 * @param {number} now
 */
export function applyAnswer(state, place, parsed, now) {
  const kept = forPlace(state, place);
  return {
    offsetMs: state.offsetMs,
    fetchedAt: now,
    place: roundedPlace(place),
    rows: parsed.rows,
    log: mergeLog(kept.log, parsed.log),
  };
}

/** The table to give to `createWorld({ table })`: the rows while they are live and for this place, else null (simulated). */
export function liveRows(state, place, now) {
  if (state.fetchedAt === null || state.rows.length === 0) return null;
  if (!samePlace(state.place, place)) return null;
  return tableIsLive(state.fetchedAt, now) ? state.rows : null;
}

/** What is written to the file: the state with its version. */
export const toFile = (state) => ({
  version: VERSION,
  offsetMs: state.offsetMs,
  fetchedAt: state.fetchedAt,
  place: state.place,
  rows: state.rows,
  log: state.log,
});

/**
 * The file in the data folder. `load` never throws and never returns a bad state; `save` is debounced and atomic (a failed write
 * is retried and reported to `onError`, it never throws); `flush` writes at once (on quit).
 */
export function createWeatherCache({ dir, now = Date.now, delayMs = 2000, onError = () => {} }) {
  const file = path.join(dir, CACHE_FILE);
  const writer = createDebouncedWriter(file, delayMs, { onError });
  return {
    file,
    load() {
      const pending = writer.pending();
      if (pending) return normalizeCache(pending);
      const result = readJson(file, { now });
      return result.status === 'ok' ? normalizeCache(result.data) : emptyCache();
    },
    save(state) {
      writer.queue(toFile(state));
    },
    flush: () => writer.flushSync(),
  };
}
