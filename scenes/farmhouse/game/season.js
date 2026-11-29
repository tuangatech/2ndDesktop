// What the farm house makes of the season (docs/scenes/farmhouse.md section 4 and table 4.2): the tables that turn the day on the
// northern curve into a look (the leaves, their colour, the field, the winter light), as smooth curves and not four switches. The
// season itself (its name, the hemisphere shift, the day on the northern curve) is `host.world`'s since v0.3 (DEC-93); the day
// helpers (`wrapDay`, `northernDay`, `YEAR`) stay for the flowering and the garden, which have their own dates. Pure: no Pixi,
// no clock.

import { smooth } from './hash.js';

export const YEAR = 365;
/** Half a year, as whole days: a southern place is this far from the northern curve (and back: 182 + 183 = 365). */
export const HALF_YEAR = 183;
/** Atlanta's latitude, the place the keys are written for. */
export const HOME_LATITUDE = 33.7;
/** The shifts of the tables for a place (cooler, later spring) use at most this many degrees of latitude away from Atlanta,
 *  until the tables are fitted for other places (0.3). */
export const MAX_SHIFT_DEGREES = 12;

/** A day of the year folded into 1 to 365 (day 366 of a leap year counts as day 1). */
export const wrapDay = (day) => ((((Math.round(day) - 1) % YEAR) + YEAR) % YEAR) + 1;

/** The day on the northern curve: a southern place is half a year later. */
export const northernDay = (dayOfYear, latitude) =>
  latitude < 0 ? wrapDay(dayOfYear + HALF_YEAR) : wrapDay(dayOfYear);

/**
 * A value that moves smoothly (an S curve) between `[day, value]` keys. The keys cover day 1 to day 365 and start and
 * end at the same value, so the year has no jump.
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

// Leaves on the forest: none in winter, fresh in April, full from May, falling from mid-November.
const LEAF = [
  [1, 0],
  [60, 0],
  [85, 0.15],
  [105, 0.6],
  [125, 1],
  [290, 1],
  [315, 0.55],
  [335, 0.1],
  [350, 0],
  [365, 0],
];
// Colour of the leaves: 0 green, about 0.35 first yellow, 0.8 red and orange at the peak (late October), 1 brown.
const TURN = [
  [1, 0],
  [255, 0],
  [275, 0.35],
  [295, 0.8],
  [325, 1],
  [345, 1],
  [365, 0],
];
// The field: pale in winter, bright green in spring, deep in summer, straw patches in autumn.
const GRASS = [
  [1, 0.15],
  [60, 0.3],
  [90, 0.8],
  [120, 1],
  [200, 0.95],
  [250, 0.8],
  [290, 0.55],
  [330, 0.3],
  [365, 0.15],
];
// How wintry the date is (snow is allowed only when this is above 0 or it is cold enough, see `host.world`, the weather).
const WINTER = [
  [1, 1],
  [50, 0.9],
  [80, 0],
  [330, 0],
  [350, 0.8],
  [365, 1],
];

/**
 * The looks of the farm house on a day of the northern curve: the four numbers (0 to 1) that the leaves, their colour, the
 * field and the winter light follow. The curve itself (the name of the season, the hemisphere shift, `day`) is `host.world`'s.
 * @param {number} day  `season.day` of a snapshot of `host.world`
 * @returns {{leaf: number, turn: number, grass: number, winter: number}}
 */
export function seasonLook(day) {
  return {
    leaf: keyed(day, LEAF),
    turn: keyed(day, TURN),
    grass: keyed(day, GRASS),
    winter: keyed(day, WINTER),
  };
}

/** The middle of each season on the northern curve (rule R2): 5 April, 15 July, 20 October, 15 January. */
export const PREVIEW_DAY = Object.freeze({ spring: 95, summer: 196, autumn: 293, winter: 15 });

/**
 * The day of the year a tray preview pins the scene to: the northern day, half a year later in the south, so the
 * preview "Autumn" is autumn at the place.
 * @param {string} name  spring, summer, autumn or winter
 * @param {number} latitude
 */
export function previewDay(name, latitude) {
  const day = PREVIEW_DAY[name];
  if (day === undefined) throw new Error(`no season "${name}"`);
  return latitude < 0 ? wrapDay(day + 182) : day;
}
