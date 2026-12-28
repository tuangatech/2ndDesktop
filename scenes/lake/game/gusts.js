// How the leaves and the petals fall (DESIGN.md 4.3; the owner, 2026-12-28: they fell without a break, too much): quiet most of
// the time, one now and then, and about every three minutes a gust that builds up, peaks and dies away; a windy day brings a
// second one. Each leaf lets go at the crown, falls once and is gone, so while the wind and the season hold, none appears in mid-air. Pure: which are in the air is a
// function of the clock and the wind, so nothing is kept from frame to frame and a pause or a jump makes no difference.
import { clamp01, unit } from '../../../shared/math.js';
import { KIND, fallSeconds } from '../../../shared/falling.js';

export const GUST = Object.freeze({
  /** A stretch of the clock, in seconds, with one gust in it, and a second when the wind is up. */
  window: 180,
  /** When in its window the gust starts, and the second one (far enough on that the first has come down). */
  first: [0, 60],
  second: [96, 140],
  /** A gust's leaves let go over this many seconds, more of them in the middle. */
  release: [6, 12],
  /** The second gust: none up to this wind, a whole one from the other. */
  calmWind: 0.3,
  fullWind: 0.7,
  /** Between the gusts one lets go in every stretch of this many seconds. */
  single: 22,
  /** The most in a gust: with the single one, 12 leaves or 15 petals in the air. */
  most: Object.freeze({ [KIND.leaves]: 11, [KIND.petals]: 14 }),
  /** The count the season asks for at its height (`fallingAt`): a gust is as full as the season is. */
  full: Object.freeze({ [KIND.leaves]: 36, [KIND.petals]: 50 }),
});

const between = ([a, b], u) => a + u * (b - a);

/** How many leaves or petals a gust has, from what the season asks for and the wind. */
export const gustSize = (kind, count, wind) =>
  Math.round(GUST.most[kind] * clamp01(count / GUST.full[kind]) * (0.75 + 0.25 * clamp01(wind)));

/**
 * The leaves or petals in the air at second `t`.
 * @param {{width: number, height: number}} design  the space they fall through
 * @param {number} seed
 * @param {number} kind   `KIND.leaves` or `KIND.petals`
 * @param {number} count  what the season and the weather ask for (`fallingAt`); 0 is none
 * @param {number} t      the clock in seconds
 * @param {number} wind   0 to 1
 * @returns {{id: number, age: number}[]}  `id` belongs to the thing for as long as it falls; `age` the seconds since it let go
 */
export function inTheAir(design, seed, kind, count, t, wind) {
  const air = [];
  if (!(count > 0)) return air;
  const add = (id, start) => {
    const age = t - start;
    if (age >= 0 && age < fallSeconds(design, seed, id, kind)) air.push({ id, age });
  };
  // the single one: somewhere in its stretch, early enough to be down before the next
  const stretch = Math.floor(t / GUST.single);
  const single = stretch * 64 + 63;
  const spare = Math.max(0, GUST.single - fallSeconds(design, seed, single, kind));
  add(single, stretch * GUST.single + unit(seed, single, kind, 4) * spare);
  // the gusts of this window: its leaves let go in a rise and a fall (the mean of two random numbers)
  const window = Math.floor(t / GUST.window);
  const windy = clamp01((wind - GUST.calmWind) / (GUST.fullWind - GUST.calmWind));
  const size = gustSize(kind, count, wind);
  [
    [GUST.first, size],
    [GUST.second, Math.round(size * windy)],
  ].forEach(([when, many], g) => {
    const from = window * GUST.window + between(when, unit(seed, window, g, kind, 5));
    const release = between(GUST.release, unit(seed, window, g, kind, 6));
    for (let k = 0; k < many; k++) {
      const id = window * 64 + g * 24 + k;
      add(id, from + (release * (unit(seed, id, kind, 7) + unit(seed, id, kind, 8))) / 2);
    }
  });
  return air;
}
