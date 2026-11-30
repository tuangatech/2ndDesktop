// What `host.world.preview` accepts (docs/platform/01 section 10.2, V6b): the season, the weather and the temperature a player
// or the dev kit pins for the session, and, for the dev kit only, the place. Pure, so the world module and its tests share it. The main process holds the same
// session value for the Settings window and has its own copy of these rules (`app/main/world-preview.js`: the page folder is
// not part of the installed app), and `tests/host/world-preview.test.js` checks that the two agree.

import { KINDS } from './weather.js';
import { SEASONS, wrapDay } from './season.js';

/** The day of the year a named season is shown at (the middle of its first month, in the north). */
export const PREVIEW_DAY = Object.freeze({ spring: 95, summer: 196, autumn: 293, winter: 15 });
/** The day of the year a month is shown at: its 15th, in a year of 365 days. */
export const MONTH_DAY = Object.freeze([15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349]);
/** The temperatures a preview may pin (degrees C). */
export const TEMPERATURE_LIMITS = Object.freeze({ min: -30, max: 50 });

/** The temperatures the pickers offer (degrees C): a list, so a keyboard walks it. The main process has the same list. */
export const PREVIEW_TEMPERATURES = Object.freeze([-15, -10, -5, 0, 5, 10, 15, 20, 25, 30, 35, 40]);

/**
 * The places the dev kit offers, to see the other half of the year and a short or a long day: two in the north (one of them
 * far north), one on the equator, two in the south. Coordinates to 0.1 degree, as every place is (`place.js`).
 */
export const PREVIEW_PLACES = Object.freeze(
  [
    { id: 'reykjavik', name: 'Reykjavik', latitude: 64.1, longitude: -21.9 },
    { id: 'london', name: 'London', latitude: 51.5, longitude: -0.1 },
    { id: 'singapore', name: 'Singapore', latitude: 1.4, longitude: 103.8 },
    { id: 'sydney', name: 'Sydney', latitude: -33.9, longitude: 151.2 },
    { id: 'cape-town', name: 'Cape Town', latitude: -33.9, longitude: 18.4 },
  ].map((place) => Object.freeze(place)),
);

/** The place of an id of `PREVIEW_PLACES` (as a place of `host.place`), or undefined. */
export function previewPlace(id) {
  const found = PREVIEW_PLACES.find((place) => place.id === id);
  return (
    found && {
      name: found.name,
      latitude: found.latitude,
      longitude: found.longitude,
      source: 'preview',
    }
  );
}

const FIELDS = ['season', 'kind', 'temperatureC'];

const isWhole = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

/**
 * Checks one field of a patch. A season is a name (`spring` to `winter`), `{ month: 1..12 }` or `{ dayOfYear: 1..365 }`; a
 * kind is one of the weather's kinds; a temperature is a finite number in degrees C. `null` takes the field away.
 * @returns {{ok: true, value: unknown} | {ok: false}}
 */
function checkField(field, value) {
  if (value === null) return { ok: true, value: null };
  if (field === 'kind') return KINDS.includes(value) ? { ok: true, value } : { ok: false };
  if (field === 'temperatureC') {
    const fine =
      typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= TEMPERATURE_LIMITS.min &&
      value <= TEMPERATURE_LIMITS.max;
    return fine ? { ok: true, value } : { ok: false };
  }
  if (typeof value === 'string')
    return SEASONS.includes(value) ? { ok: true, value } : { ok: false };
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const keys = Object.keys(value);
    if (keys.length === 1 && keys[0] === 'month' && isWhole(value.month, 1, 12)) {
      return { ok: true, value: { month: value.month } };
    }
    if (keys.length === 1 && keys[0] === 'dayOfYear' && isWhole(value.dayOfYear, 1, 365)) {
      return { ok: true, value: { dayOfYear: value.dayOfYear } };
    }
  }
  return { ok: false };
}

/**
 * Checks a patch of `preview.set`: only the known fields, each valid or `null`. The `place` field is known only when
 * `options.place` is true (a world that was given a way to move its place: the page's, for the dev kit).
 * @param {unknown} patch
 * @param {{place?: boolean}} [options]
 * @returns {{ok: true, patch: Record<string, unknown>} | {ok: false, reason: string}}
 */
export function checkPreview(patch, { place = false } = {}) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return { ok: false, reason: 'a preview is an object' };
  }
  const out = {};
  for (const key of Object.keys(patch)) {
    if (key === 'place' && place) {
      // The place is an id of `PREVIEW_PLACES`; only the dev kit's world has it (the Settings window and its main process do not).
      if (patch.place === undefined) continue;
      if (patch.place !== null && !previewPlace(patch.place)) {
        return { ok: false, reason: 'a preview place that does not fit' };
      }
      out.place = patch.place;
      continue;
    }
    if (!FIELDS.includes(key)) return { ok: false, reason: `no preview field "${key}"` };
    if (patch[key] === undefined) continue;
    const checked = checkField(key, patch[key]);
    if (!checked.ok) return { ok: false, reason: `a preview ${key} that does not fit` };
    out[key] = checked.value;
  }
  return { ok: true, patch: out };
}

/**
 * The day of the year a previewed season is shown at, for a place: a name is shown in its own season on either hemisphere
 * (a southern place is half a year later); a month and a day are the calendar's own.
 * @param {string|{month: number}|{dayOfYear: number}} season
 * @param {number} latitude
 */
export function previewDay(season, latitude) {
  if (typeof season === 'string') {
    const day = PREVIEW_DAY[season];
    if (day === undefined) throw new Error(`no season "${season}"`);
    return latitude < 0 ? wrapDay(day + 182) : day;
  }
  if ('month' in season) return MONTH_DAY[season.month - 1];
  return season.dayOfYear;
}
