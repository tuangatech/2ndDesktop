// The lake's year (DESIGN.md 4.2): when each leafy tree puts out its leaves, turns and drops them, from the day of the year.
// The dates are the design's table (a day of the year, north of the equator, for Atlanta); a place further from the equator is
// later in spring and earlier in autumn (`shared/year.js` `shiftedDays`), and each tree has its own offset of a few days so
// they do not all change at once. Pure: a day in, plain numbers out, so every day of the year can be tested without a screen.
import { mix } from '../../../shared/colour.js';
import { clamp01, unit } from '../../../shared/math.js';
import { HOME_LATITUDE, envelope, rises, shiftedDays } from '../../../shared/year.js';
import { TREE_TONES } from '../art/palette.js';

/**
 * The dates of each species, as days of the year. `out`: the leaves open between its two days (about two weeks); `young`: the
 * days after that in which the spring green ages to the summer's; `turn`: the colour changes between its two days; `fall`:
 * the leaves drop between its two days and the last is gone on the second. A species not here keeps its leaves (the conifers).
 */
export const YEAR_TABLE = Object.freeze({
  red: { out: [74, 88], young: 30, turn: [253, 267], fall: [296, 310] },
  dogwood: { out: [74, 88], young: 30, turn: [265, 279], fall: [296, 310] },
  sugar: { out: [85, 99], young: 30, turn: [273, 287], fall: [296, 310] },
  birch: { out: [74, 88], young: 30, turn: [273, 287], fall: [296, 310] },
  ginkgo: { out: [85, 99], young: 30, turn: [292, 306], fall: [327, 334] },
});

/** The flowers on the banks: from late March they open, they are at their best from mid April to late May and are gone by June (DESIGN.md 4.2). */
export const BLOOM = [85, 105, 150, 175];

/** The dogwood's blossom, in days: the flowers open from late March, are full from the start of April to mid April and are gone by the end of April (DESIGN.md 4.2). */
export const DOGWOOD_BLOOM = [83, 92, 110, 122];

/** The spring tone of a tree: from early March, whole from April to the end of May, gone by the end of June. */
export const SPRING_TONE = [60, 90, 150, 180];

/** The fallen leaves on the banks and the water, in days: they come with the fall, lie through November, start to go a few days into the winter (1 December is day 335) and are gone by 10 December. */
export const LITTER_COMES = [290, 325];
export const LITTER_GOES = [337, 345];

/** The land's growing season, 0 (winter) to 1. */
const growOf = (days) => rises(days.spring, [60, 100]) * (1 - rises(days.autumn, [292, 335]));

/**
 * The colour the season multiplies into a tree's leaves or needles (`TREE_TONES`): white in summer and autumn. A tree that
 * keeps its leaves is darker in winter; in spring every tree is toned a little and about half of them more.
 * @param {string} species
 * @param {number} index  the tree's number (which trees are the darker ones)
 * @param {{spring: number, autumn: number}} days
 */
export function toneOf(species, index, days) {
  const winter = YEAR_TABLE[species] ? 0 : 1 - growOf(days);
  const spring = unit(index, 92) < 0.5 ? TREE_TONES.springDeep : TREE_TONES.spring;
  return mix(mix('#ffffff', spring, envelope(days.spring, SPRING_TONE)), TREE_TONES.winter, winter);
}

/** The steps a look is painted in: a crown is painted again when its leaves or its colour cross one. */
export const LEAF_STEPS = 10;
export const BLOOM_STEPS = 4; // the dogwood's blossom, 0 (none) to 4 (full)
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
  if (!row) return { leaf: 1, colour: 1, bloom: 0 };
  const spring = days.spring + offset;
  const autumn = days.autumn + offset;
  const open = rises(spring, row.out);
  const gone = rises(autumn, row.fall);
  return {
    leaf: open * (1 - gone),
    colour: rises(spring, [row.out[0] + 7, row.out[1] + row.young]) + rises(autumn, row.turn),
    bloom: species === 'dogwood' ? envelope(spring, DOGWOOD_BLOOM) * open : 0,
  };
}

/** The steps of a look: whole numbers, so two trees at the same step share one picture. */
export function stepsOf({ leaf, colour, bloom = 0 }) {
  return {
    leaf: Math.round(clamp01(leaf) * LEAF_STEPS),
    colour: Math.round(colour * COLOUR_STEPS), // 0 to 2 * COLOUR_STEPS
    bloom: Math.round(clamp01(bloom) * BLOOM_STEPS),
  };
}

/** The amount and the colour of a step. */
export const fromSteps = ({ leaf, colour, bloom = 0 }) => ({
  leaf: leaf / LEAF_STEPS,
  colour: colour / COLOUR_STEPS,
  bloom: bloom / BLOOM_STEPS,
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
    grow: growOf(days),
    turn: rises(days.autumn, [250, 292]),
    bloom: envelope(days.spring, BLOOM),
    // the fallen leaves lie from the end of the fall to a few days into the winter (the owner, 2026-12-27), then are gone
    litter: rises(days.autumn, LITTER_COMES) * (1 - rises(days.autumn, LITTER_GOES)),
    leaf,
    c: colour,
  };
}
