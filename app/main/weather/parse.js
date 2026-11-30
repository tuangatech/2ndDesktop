// The answer of the weather provider, checked and turned into rows (docs/platform/02 section 11, DEC-91). Pure: the connector
// hands in the text of the answer and gets rows or a reason. The answer comes from outside, so **nothing is trusted**: the
// whole answer is refused (and the table the connector already has stays) when its shape or a number is wrong, and a
// value that is only missing (`null`, which the provider writes for a gap) becomes a hole that the world simulates over.
//
// A table row, in the units of `weather@1` (what `app/page/world/live.js` reads, oldest first, one for each hour):
//   { ms, kind, cloud, precipMmH, windMs, windDeg, tempC }
// `ms` is epoch milliseconds (the answer is in unix time, GMT: there is no time zone here), `cloud` is 0 to 1, a hole is `null`.
// A log row (the snow log, section 11): `{ ms, tempC, code, precipMmH }`, the three values the snow cover is built from.

import { kindOfCode } from './wmo.js';

const HOUR_S = 3600;
/** More than the 24 hours ahead and the 72 hours of the seed, with room; a longer answer is not ours. */
export const MAX_ROWS = 200;
/**
 * The text of an answer is about 1.3 KB (24 hours) or 3.8 KB (96 hours); more than this is not an answer of ours. This counts
 * characters of a text that is already read: the connector (V7c) must also cap the bytes it reads from the network before it
 * decodes them (with the 10 second timeout, DEC-88).
 */
export const MAX_BYTES = 64 * 1024;
/** No table starts before this unix time (2020-01-01): a number that small is a mistake, not a forecast. */
const EARLIEST_S = 1_577_836_800;

/** The range of each variable of the answer; the cache checks its own rows against the same numbers. */
export const VARIABLES = {
  temperature_2m: [-90, 60],
  weather_code: [0, 999],
  cloud_cover: [0, 100],
  precipitation: [0, 500],
  wind_speed_10m: [0, 120],
  wind_direction_10m: [0, 360],
};

const refuse = (reason) => ({ ok: false, reason });

/**
 * Checks one column: an array of `length` numbers within the range, or `null` for a gap.
 * @returns {string|null} the reason it is wrong, or null
 */
function checkColumn(name, column, length, [low, high]) {
  if (!Array.isArray(column)) return `${name} is not a list`;
  if (column.length !== length) return `${name} has ${column.length} values, not ${length}`;
  for (const value of column) {
    if (value === null) continue;
    if (typeof value !== 'number' || !Number.isFinite(value))
      return `${name} has a value that is not a number`;
    if (value < low || value > high) return `${name} has a value out of its range`;
  }
  return null;
}

const orNull = (value) => (value === null || value === undefined ? null : value);

/**
 * Parses and checks the text (or the parsed JSON) of a forecast answer.
 * @param {string|object} answer
 * @param {{latitude: number, longitude: number}} asked  the place that was asked for: the answer must be for about there
 *        (within a degree, round the globe for the longitude), or it is refused. **Required**: without it the check of the
 *        place would be skipped without a sound, so a call that forgets it is refused too.
 * @returns {{ok: true, rows: object[], log: object[]} | {ok: false, reason: string}}
 */
export function parseForecast(answer, asked) {
  let body = answer;
  if (typeof answer === 'string') {
    if (answer.length > MAX_BYTES) return refuse('the answer is too long');
    try {
      body = JSON.parse(answer);
    } catch {
      return refuse('the answer is not JSON');
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body))
    return refuse('the answer is not an object');
  if (body.error) return refuse('the provider answered with an error');
  if (!asked || !Number.isFinite(asked.latitude) || !Number.isFinite(asked.longitude))
    return refuse('no place was asked for, so the answer cannot be checked against one');
  const { latitude, longitude } = body;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude))
    return refuse('the answer has no place');
  // The longitude is compared round the globe: 179.9 and -179.9 are 0.2 degrees apart.
  const lonGap = Math.abs(longitude - asked.longitude) % 360;
  if (Math.abs(latitude - asked.latitude) > 1 || Math.min(lonGap, 360 - lonGap) > 1) {
    return refuse('the answer is for another place');
  }
  const hourly = body.hourly;
  if (!hourly || typeof hourly !== 'object' || Array.isArray(hourly))
    return refuse('the answer has no hourly values');
  const time = hourly.time;
  if (!Array.isArray(time) || time.length < 1 || time.length > MAX_ROWS)
    return refuse('the hours are not a list of a fitting size');
  for (let i = 0; i < time.length; i++) {
    const t = time[i];
    if (!Number.isInteger(t) || t < EARLIEST_S || t % HOUR_S !== 0)
      return refuse('an hour is not a whole hour in unix time');
    if (i > 0 && t - time[i - 1] !== HOUR_S) return refuse('the hours are not one after the other');
  }
  for (const [name, range] of Object.entries(VARIABLES)) {
    const reason = checkColumn(name, hourly[name], time.length, range);
    if (reason) return refuse(reason);
  }
  // A WMO code is a whole number (the table of `wmo.js` and the cache both rely on it).
  if (hourly.weather_code.some((code) => code !== null && !Number.isInteger(code)))
    return refuse('a weather code is not a whole number');
  const rows = [];
  const log = [];
  for (let i = 0; i < time.length; i++) {
    const ms = time[i] * 1000;
    const temperature = orNull(hourly.temperature_2m[i]);
    const code = orNull(hourly.weather_code[i]);
    const cloud = orNull(hourly.cloud_cover[i]);
    const precipitation = orNull(hourly.precipitation[i]);
    const speed = orNull(hourly.wind_speed_10m[i]);
    const direction = orNull(hourly.wind_direction_10m[i]);
    rows.push({
      ms,
      kind: kindOfCode(code, cloud ?? undefined),
      cloud: cloud === null ? null : cloud / 100,
      precipMmH: precipitation,
      windMs: speed,
      windDeg: direction,
      tempC: temperature,
    });
    log.push({ ms, tempC: temperature, code, precipMmH: precipitation });
  }
  return { ok: true, rows, log };
}
