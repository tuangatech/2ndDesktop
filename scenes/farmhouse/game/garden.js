// The garden in front of the house (scenes/farmhouse/DESIGN.md rule R24, DEC-81): the tulips of spring and the red berries of
// the holly in winter. Pure, like the flowering trees (game/flowering.js), and with the same shift of the dates for a
// place other than Atlanta (a later spring, an earlier autumn).

import {
  DAYS_PER_DEGREE,
  HOME_LATITUDE,
  envelope,
  rises,
  shiftedDays,
} from '../../../shared/year.js';

export { DAYS_PER_DEGREE };

// Day-of-year events on the northern curve for Atlanta. Tulips: the shoots come up [from, full], the flowers grow from a bud
// to open [from, full, full ends, gone] and the leaves lie down [from, gone] (early June). Holly: the berries colour in [from, full] in autumn and are taken by the birds [from, gone] in
// late winter.
const TULIPS = { shoot: [52, 80], bloom: [62, 92, 112, 132], leaves: [140, 160] };
const HOLLY = { ripen: [296, 322], taken: [58, 92] };

/**
 * What the garden shows on a day.
 * @param {number} dayOfYear
 * @param {number} [latitude]  the place; Atlanta by default
 * @returns {{shoot: number, bloom: number, berries: number}}  all 0 to 1: how far the tulips' stems and leaves have come up
 *   (they go down again in early summer), how far the flowers have grown from a bud to open, and how many berries the holly has
 */
export function gardenAt(dayOfYear, latitude = HOME_LATITUDE) {
  const { day, spring, autumn } = shiftedDays(dayOfYear, latitude, DAYS_PER_DEGREE);
  return {
    shoot: rises(spring, TULIPS.shoot) * (1 - rises(spring, TULIPS.leaves)),
    bloom: envelope(spring, TULIPS.bloom),
    // The berries ripen in the autumn half of the year and are gone by the end of winter; the year's two halves meet at
    // 0 in the middle of the summer.
    berries: day >= 182 ? rises(autumn, HOLLY.ripen) : 1 - rises(spring, HOLLY.taken),
  };
}
