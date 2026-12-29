// The season of `host.world` (docs/platform/01 section 10.2): the name, the day on the northern curve, and the mean
// temperature of the day at a place. The curve is continuous over the day of the year (not four switches) and folded for the
// hemisphere: a southern place is half a year later. What a tree or a field does with the day (the farm house's `LEAF`,
// `TURN`, `GRASS` and `WINTER`) stays in the scene; the host does not know what a tree is. Pure: no clock, no Pixi.

import {
  HOME_LATITUDE,
  MAX_SHIFT_DEGREES,
  YEAR,
  keyed,
  northernDay,
} from '../../../shared/year.js';

// The day helpers are `shared/year.js`, which a scene can use too (the farm house's flowering and the lake's year do).
export {
  HALF_YEAR,
  HOME_LATITUDE,
  MAX_SHIFT_DEGREES,
  YEAR,
  keyed,
  northernDay,
  wrapDay,
} from '../../../shared/year.js';
export const SEASONS = Object.freeze(['spring', 'summer', 'autumn', 'winter']);
/** Cooling per degree of latitude away from Atlanta (towards the pole), degrees C. */
const COOLING_PER_DEGREE = 0.7;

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

/** The northern days on which spring, summer, autumn and winter start. */
const STARTS = [60, 152, 244, 335];

/** How many days of its season lie behind a northern day: 0 on the season's first. */
export function daysIntoSeason(northDay) {
  const start = STARTS.findLast((day) => northDay >= day);
  return start === undefined ? northDay + YEAR - STARTS.at(-1) : northDay - start;
}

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
