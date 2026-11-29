// The season of `host.world` (docs/platform/01 section 10.2): the name, the day on the northern curve, and the mean
// temperature of the day at a place. The curve is continuous over the day of the year (not four switches) and folded for the
// hemisphere: a southern place is half a year later. What a tree or a field does with the day (the farm house's `LEAF`,
// `TURN`, `GRASS` and `WINTER`) stays in the scene; the host does not know what a tree is. Pure: no clock, no Pixi.

import { smooth } from './math.js';

export const YEAR = 365;
/** Half a year, as whole days: a southern place is this far from the northern curve (and back: 182 + 183 = 365). */
export const HALF_YEAR = 183;
export const SEASONS = Object.freeze(['spring', 'summer', 'autumn', 'winter']);
/** Atlanta's latitude, the place the tables are written for. */
export const HOME_LATITUDE = 33.7;
/** The tables are shifted for a place (cooler) by at most this many degrees of latitude away from Atlanta. */
export const MAX_SHIFT_DEGREES = 12;
/** Cooling per degree of latitude away from Atlanta (towards the pole), degrees C. */
const COOLING_PER_DEGREE = 0.7;

/** A day of the year folded into 1 to 365 (day 366 of a leap year counts as day 1). */
export const wrapDay = (day) => ((((Math.round(day) - 1) % YEAR) + YEAR) % YEAR) + 1;

/** The day on the northern curve: a southern place is half a year later. */
export const northernDay = (dayOfYear, latitude) =>
  latitude < 0 ? wrapDay(dayOfYear + HALF_YEAR) : wrapDay(dayOfYear);

/**
 * A value that moves smoothly (an S curve) between `[day, value]` keys. The keys cover day 1 to day 365 and start and
 * end at the same value, so the year has no jump. (The host's own copy; a scene keeps its own for its tables.)
 * @param {number} day  1 to 365, may have a fraction
 * @param {[number, number][]} keys
 */
export function keyed(day, keys) {
  const d = Math.max(keys[0][0], Math.min(keys.at(-1)[0], day));
  for (let i = 1; i < keys.length; i++) {
    if (d <= keys[i][0]) {
      const [d0, v0] = keys[i - 1];
      const [d1, v1] = keys[i];
      return v0 + (v1 - v0) * smooth((d - d0) / (d1 - d0));
    }
  }
  return keys.at(-1)[1];
}

// Mean daily temperature (degrees C) of Atlanta by day of the year; the year starts and ends at the same value.
const MEAN = [
  [1, 6.5],
  [46, 8.5],
  [74, 12],
  [105, 16.5],
  [135, 21],
  [166, 25],
  [197, 26.5],
  [227, 26],
  [258, 23],
  [288, 17],
  [319, 11],
  [349, 7.5],
  [365, 6.5],
];

/** The name of the season of a northern day (meteorological: March, June, September, December). */
export function seasonName(northDay) {
  if (northDay >= 60 && northDay < 152) return 'spring';
  if (northDay >= 152 && northDay < 244) return 'summer';
  if (northDay >= 244 && northDay < 335) return 'autumn';
  return 'winter';
}

/**
 * The season at a day of the year for a place.
 * @param {number} dayOfYear  1 to 366
 * @param {number} latitude  degrees, north positive
 * @returns {{name: string, day: number, position: number, south: boolean}}
 *          `day` is the northern day, an exact integer 1 to 365 (after the hemisphere shift; a scene's tables are
 *          `keyed(day, ...)`); `position` (0 to 1) is for a smooth number and is never turned back into a day
 */
export function seasonOf(dayOfYear, latitude) {
  const day = northernDay(dayOfYear, latitude);
  return { name: seasonName(day), day, position: (day - 1) / YEAR, south: latitude < 0 };
}

/** The mean temperature of a day at a place (degrees C), before the day's own variation. */
export function meanTemperature(dayOfYear, latitude) {
  const day = northernDay(dayOfYear, latitude);
  const away = Math.max(
    -MAX_SHIFT_DEGREES,
    Math.min(MAX_SHIFT_DEGREES, Math.abs(latitude) - HOME_LATITUDE),
  );
  return keyed(day, MEAN) - away * COOLING_PER_DEGREE;
}
