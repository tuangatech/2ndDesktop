// The year, as the scenes and the host count it (B-54 item 3): a day of the year on the northern curve, curves that move
// smoothly between dated keys, and the dates of a tree, a flower or a bird that shift with the place. Pure: no clock, no Pixi.
// The farm house's tables (`LEAF`, `TURN`, `GRASS`, the flowering trees' dates) and the lake's own stay in the scenes; what is
// here is only how a day is wrapped, shifted and turned into a number from 0 to 1.

import { clamp, smooth } from './math.js';

export const YEAR = 365;
/** Half a year, as whole days: a southern place is this far from the northern curve (and back: 182 + 183 = 365). */
export const HALF_YEAR = 183;
/** Atlanta's latitude, the place the tables are written for. */
export const HOME_LATITUDE = 33.7;
/** The tables are shifted for a place (cooler, a later spring) by at most this many degrees of latitude away from Atlanta. */
export const MAX_SHIFT_DEGREES = 12;
/** How many days a date moves for each degree of latitude further from the equator than Atlanta (a rule of thumb, tuned by eye). */
export const DAYS_PER_DEGREE = 4;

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
  const d = clamp(day, keys[0][0], keys.at(-1)[0]);
  for (let i = 1; i < keys.length; i++) {
    if (d <= keys[i][0]) {
      const [d0, v0] = keys[i - 1];
      const [d1, v1] = keys[i];
      return v0 + (v1 - v0) * smooth((d - d0) / (d1 - d0));
    }
  }
  return keys.at(-1)[1];
}

/**
 * The days a place reads its tables at: `day` the northern day, `spring` that day moved back (a later spring is an earlier day
 * on the table) and `autumn` moved forward (an earlier autumn is a later day), the two kept inside 1 to 365.
 * @param {number} dayOfYear
 * @param {number} [latitude]  degrees, north positive; Atlanta by default
 * @param {number} [daysPerDegree]
 * @returns {{day: number, spring: number, autumn: number}}
 */
export function shiftedDays(dayOfYear, latitude = HOME_LATITUDE, daysPerDegree = DAYS_PER_DEGREE) {
  const away = clamp(Math.abs(latitude) - HOME_LATITUDE, -MAX_SHIFT_DEGREES, MAX_SHIFT_DEGREES);
  const shift = away * daysPerDegree;
  const day = northernDay(dayOfYear, latitude);
  return { day, spring: clamp(day - shift, 1, YEAR), autumn: clamp(day + shift, 1, YEAR) };
}

/** 0 before `from`, 1 from `full`, an S curve between: `[from, full]`. */
export const rises = (day, [from, full]) => smooth((day - from) / (full - from));

/**
 * The envelope of something that comes and goes: 0 before `from`, 1 from `full` to `ends`, 0 from `gone`, S curves between
 * (a blossom, a bloom, the berries): `[from, full, ends, gone]`.
 */
export const envelope = (day, [from, full, ends, gone]) =>
  smooth((day - from) / (full - from)) * (1 - smooth((day - ends) / (gone - ends)));
