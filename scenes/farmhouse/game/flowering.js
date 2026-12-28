// The two flowering trees in front of the house (table 4.2 of scenes/farmhouse/DESIGN.md): what each shows on a day of
// the year. Pure. The dates are Atlanta's (the default place, DEC-60). For a typed city (0.3) the spring events move
// about 4 days later for each degree of latitude further from the equator than Atlanta and the autumn ones earlier (a
// rule of thumb to be tuned by eye, not a climate model); a southern city is shifted by half a year.

import {
  DAYS_PER_DEGREE,
  HOME_LATITUDE,
  envelope,
  rises,
  shiftedDays,
} from '../../../shared/year.js';
import { smooth } from './hash.js';

export const SPECIES = ['cherry', 'dogwood'];
export { DAYS_PER_DEGREE };

// Day-of-year events on the northern curve for Atlanta. blossom: [from, full, full ends, gone]; leafIn: [from, full];
// leafOut: [from, bare]; turn: [from, full colour]; berries: [from, full, full ends, gone].
const TREES = {
  // Pink and white blossom in late March and April with petals falling, dark green leaves with a bronze tint, orange-red.
  cherry: {
    blossom: [78, 90, 106, 122],
    leafIn: [105, 130],
    turn: [272, 305],
    leafOut: [308, 324],
  },
  // White blossom in flat tiers in April, deep red leaves and red berries in October and November.
  dogwood: {
    blossom: [95, 106, 120, 132],
    leafIn: [112, 135],
    turn: [280, 312],
    leafOut: [316, 335],
    berries: [284, 296, 322, 340],
  },
};

/**
 * What a flowering tree shows.
 * @param {string} species  one of SPECIES
 * @param {number} dayOfYear
 * @param {number} [latitude]  the place; Atlanta by default
 * @returns {{blossom: number, leaf: number, turn: number, berries: number, petals: number}}
 *          all 0 to 1; `leaf` is how many leaves there are (0 bare), `turn` how far the autumn colour has gone,
 *          `petals` the falling blossom (while the blossom fades)
 */
export function floweringAt(species, dayOfYear, latitude = HOME_LATITUDE) {
  const spec = TREES[species];
  if (!spec) throw new Error(`no tree "${species}"`);
  const { spring: s, autumn: a } = shiftedDays(dayOfYear, latitude, DAYS_PER_DEGREE);
  const leaf = rises(s, spec.leafIn) * (1 - rises(a, spec.leafOut));
  const blossom = envelope(s, spec.blossom);
  const fading =
    blossom > 0 ? smooth((s - spec.blossom[2]) / (spec.blossom[3] - spec.blossom[2])) : 0;
  return {
    blossom,
    leaf,
    turn: rises(a, spec.turn) * (leaf > 0 ? 1 : 0),
    berries: spec.berries ? envelope(a, spec.berries) : 0,
    petals: fading > 0 && fading < 1 ? Math.sin(Math.PI * fading) * blossom : 0,
  };
}
