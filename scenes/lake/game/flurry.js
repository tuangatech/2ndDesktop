// The snow flurry of the lake (DESIGN.md 4.3): in the cold months, under a cloudy sky, now and then a minute or two of light
// snow that comes and goes, with no snow lying afterwards. It is not an animal, but it comes as the animals do: a window of the
// clock that has it or has not, and a weight for the world the window starts in. It only adds flakes to the ones the weather asks
// for (`fallingOf`); when the weather itself snows, the weather rules. Pure.
import { clamp01 } from '../../../shared/math.js';
import { keyed } from '../../../shared/year.js';

/** A window of 10 minutes, about one in three of them has a flurry (in the cold months), and a flurry lasts 2 to 3 minutes. */
export const FLURRY_VISITOR = Object.freeze({
  name: 'flurry',
  period: 600,
  chance: 1 / 3,
  span: 170,
  spanOf: (u) => 110 + u(1) * 60,
  salt: 80,
  places: ['sky'],
});

/** The flakes of the fullest flurry (the whole snow pool is 360). */
export const FLURRY_FLAKES = 110;

/** The cold months: December to February, a little in the weeks before and after. */
const COLD = [
  [1, 1],
  [55, 1],
  [80, 0],
  [325, 0],
  [345, 1],
  [365, 1],
];

/**
 * How much a window is wanted by the world it starts in: the cold months, a cloudy sky, no rain and no snow already lying; by
 * day (a flurry at night cannot be seen).
 * @param {{weather: object, snowCover: number}} snapshot
 * @param {{night: number}} tod
 * @param {number} days  the northern day of the year
 */
export function flurryWeight(snapshot, tod, days) {
  const { weather } = snapshot;
  if (weather.precipitation >= 0.15 || snapshot.snowCover >= 0.3) return 0;
  const cloudy = clamp01(((weather.cloud ?? 0) - 0.25) / 0.3);
  return keyed(days, COLD) * cloudy * clamp01(1 - tod.night * 2);
}

/**
 * The flakes of a flurry now: they thicken over the first third and thin out over the last, the most in the middle.
 * @param {{x: number}} event  `x` is how far into the event it is, 0 to 1
 * @returns {number}  how many flakes, a whole number
 */
export function flurryFlakes(event) {
  const swell = Math.sin(Math.PI * clamp01(event.x)) ** 1.5;
  return Math.round(FLURRY_FLAKES * swell);
}

/** The counts of falling things with the flakes of a flurry added: the more of the flurry's and the weather's snow. */
export const withFlurry = (counts, event) => ({
  ...counts,
  snow: Math.max(counts.snow, flurryFlakes(event)),
});
