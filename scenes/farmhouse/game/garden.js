// The garden in front of the house (docs/scenes/farmhouse.md rule R24, DEC-81): the tulips of spring and the red berries of
// the holly in winter. Pure, like the flowering trees (game/flowering.js), and with the same shift of the dates for a
// place other than Atlanta (a later spring, an earlier autumn).

import { smooth } from './hash.js';
import { HOME_LATITUDE, MAX_SHIFT_DEGREES, YEAR, northernDay } from './season.js';

export const DAYS_PER_DEGREE = 4;

// Day-of-year events on the northern curve for Atlanta. Tulips: the shoots come up [from, full], the flowers grow from a bud
// to open [from, full, full ends, gone] and the leaves lie down [from, gone] (early June). Holly: the berries colour in [from, full] in autumn and are taken by the birds [from, gone] in
// late winter.
const TULIPS = { shoot: [52, 80], bloom: [62, 92, 112, 132], leaves: [140, 160] };
const HOLLY = { ripen: [296, 322], taken: [58, 92] };

const up = (day, [a, b]) => smooth((day - a) / (b - a));
const bump = (day, [a, b, c, d]) => smooth((day - a) / (b - a)) * (1 - smooth((day - c) / (d - c)));

/**
 * What the garden shows on a day.
 * @param {number} dayOfYear
 * @param {number} [latitude]  the place; Atlanta by default
 * @returns {{shoot: number, bloom: number, berries: number}}  all 0 to 1: how far the tulips' stems and leaves have come up
 *   (they go down again in early summer), how far the flowers have grown from a bud to open, and how many berries the holly has
 */
export function gardenAt(dayOfYear, latitude = HOME_LATITUDE) {
  const away = Math.max(
    -MAX_SHIFT_DEGREES,
    Math.min(MAX_SHIFT_DEGREES, Math.abs(latitude) - HOME_LATITUDE),
  );
  const shift = away * DAYS_PER_DEGREE;
  const day = northernDay(dayOfYear, latitude);
  const wrap = (d) => Math.max(1, Math.min(YEAR, d));
  const spring = wrap(day - shift); // a later spring is an earlier day on the table
  const autumn = wrap(day + shift); // an earlier autumn is a later day on the table
  return {
    shoot: up(spring, TULIPS.shoot) * (1 - up(spring, TULIPS.leaves)),
    bloom: bump(spring, TULIPS.bloom),
    // The berries ripen in the autumn half of the year and are gone by the end of winter; the year's two halves meet at
    // 0 in the middle of the summer.
    berries: day >= 182 ? up(autumn, HOLLY.ripen) : 1 - up(spring, HOLLY.taken),
  };
}
