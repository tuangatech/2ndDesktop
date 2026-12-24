// The lake's year (DESIGN.md 4.2): when each leafy tree puts out its leaves, turns and drops them, from the day of the year.
// The dates are the design's table (a day of the year, north of the equator, for Atlanta); a place further from the equator is
// later in spring and earlier in autumn (`shared/year.js` `shiftedDays`), and each tree has its own offset of a few days so
// they do not all change at once. Pure: a day in, plain numbers out, so every day of the year can be tested without a screen.
import { clamp01, unit } from '../../../shared/math.js';
import { HOME_LATITUDE, envelope, rises, shiftedDays } from '../../../shared/year.js';

/**
 * The dates of each species, as days of the year. `out`: the leaves open between its two days (about two weeks); `young`: the
 * days after that in which the spring green ages to the summer's; `turn`: the colour changes between its two days; `fall`:
 * the leaves drop between its two days and the last is gone on the second. A species not here keeps its leaves (the conifers).
 */
export const YEAR_TABLE = Object.freeze({
  red: { out: [74, 88], young: 30, turn: [258, 272], fall: [291, 305] },
  dogwood: { out: [74, 88], young: 30, turn: [270, 284], fall: [291, 305] },
  sugar: { out: [85, 99], young: 30, turn: [278, 292], fall: [291, 305] },
  birch: { out: [74, 88], young: 30, turn: [278, 292], fall: [291, 305] },
  ginkgo: { out: [85, 99], young: 30, turn: [297, 311], fall: [322, 329] },
});

/** The flowers on the banks: from late March they open, they are at their best from mid April to late May and are gone by June (DESIGN.md 4.2). */
export const BLOOM = [85, 105, 150, 175];

/** The steps a look is painted in: a crown is painted again when its leaves or its colour cross one. */
export const LEAF_STEPS = 10;
export const COLOUR_STEPS = 8; // for each of the two halves of the colour's way (spring to summer, summer to autumn)

/** A tree's own offset in days, a few either way, from its number. */
export const offsetOf = (index) => Math.round((unit(index, 91) * 2 - 1) * 6);

/**
 * How much of its leaves a tree has, and their colour, on a day.
 * @param {keyof typeof YEAR_TABLE} species
 * @param {{spring: number, autumn: number}} days  `shiftedDays(...)` of the place
 * @param {number} [offset]  the tree's own days
 * @returns {{leaf: number, colour: number}}  `leaf` 0 (bare) to 1; `colour` 0 young spring green, 1 summer, 2 autumn
 */
export function lookAt(species, days, offset = 0) {
  const row = YEAR_TABLE[species];
  if (!row) return { leaf: 1, colour: 1 };
  const spring = days.spring + offset;
  const autumn = days.autumn + offset;
  const open = rises(spring, row.out);
  const gone = rises(autumn, row.fall);
  return {
    leaf: open * (1 - gone),
    colour: rises(spring, [row.out[0] + 7, row.out[1] + row.young]) + rises(autumn, row.turn),
  };
}

/** The steps of a look: whole numbers, so two trees at the same step share one picture. */
export function stepsOf({ leaf, colour }) {
  return {
    leaf: Math.round(clamp01(leaf) * LEAF_STEPS),
    colour: Math.round(colour * COLOUR_STEPS), // 0 to 2 * COLOUR_STEPS
  };
}

/** The amount and the colour of a step. */
export const fromSteps = ({ leaf, colour }) => ({
  leaf: leaf / LEAF_STEPS,
  colour: colour / COLOUR_STEPS,
});

/**
 * The days a place reads the table at, from the snapshot of `host.world`.
 * @param {{dayOfYear: number}} season
 * @param {number} [latitude]
 */
export const daysOf = (season, latitude = HOME_LATITUDE) => shiftedDays(season.dayOfYear, latitude);

/**
 * How the land's own colour stands: `grow` (0 winter dull, 1 growing), `turn` (0 to 1, the autumn straw), `leaf` and `colour` of
 * the far trees (the sugar maple's, the middle of the table).
 */
export function landLookAt(days) {
  const { leaf, colour } = lookAt('sugar', days);
  return {
    grow: rises(days.spring, [60, 100]) * (1 - rises(days.autumn, [292, 335])),
    turn: rises(days.autumn, [250, 292]),
    bloom: envelope(days.spring, BLOOM),
    leaf,
    c: colour,
  };
}
