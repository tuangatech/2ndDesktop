// The two birds (docs/scenes/farmhouse.md rule R23, DEC-80): a robin and a blue jay that cross the sky once in about twenty
// minutes by day, one chasing the other, climbing and dropping as they go. Pure, like the other rules: everything is a
// function of the moment, the seed and the weather (R1), nothing is added up from frame to frame and nothing steps.

import { smooth, unit } from './hash.js';
import { stormness } from './weather.js';

const TAU = Math.PI * 2;

export const BIRDS = Object.freeze({
  /** One flight in each slot of this many seconds, at a time of the slot that comes from the seed. */
  period: 1200,
  /** How long one bird takes to cross the design's width, in seconds. */
  crossing: 34,
  /** How long the second bird follows the first, in seconds. */
  lag: 1,
  /** The design's width, and how far past each edge they start and end (so they come from outside the screen). */
  width: 2100,
  margin: 90,
  /** Up and down: the number of rises and falls on the way across, and how high each goes (design units). */
  waves: 5,
  rise: 58,
  /** Wing beats a second: the robin beats faster than the jay. */
  beats: { robin: 2.4, jay: 2 },
});

/** The kinds, the one in front first (it changes from flight to flight). */
export const KINDS = Object.freeze(['robin', 'jay']);

/** The flight that is going on at this moment: how many seconds into it, and the slot it belongs to; null between flights. */
export function flightAt(ms, seed) {
  const seconds = ms / 1000;
  const span = BIRDS.crossing + BIRDS.lag;
  const shifted = seconds + unit(seed, 71, 1) * BIRDS.period;
  const slot = Math.floor(shifted / BIRDS.period);
  const start = unit(seed, 71, 3, slot) * (BIRDS.period - span);
  const into = shifted - slot * BIRDS.period - start;
  return into > 0 && into < span ? { slot, into } : null;
}

/**
 * How much the sky is theirs: 1 by day in fair weather, a ramp to 0 at dusk and in rain, snow, a storm or thick fog.
 * @param {number} nightness  0 (day) to 1 (night)
 * @param {{precipitation: number, fog?: number, wind?: number, kind?: string}} weather
 */
export function birdWeather(nightness, weather) {
  const day = 1 - smooth(nightness / 0.3);
  const dry = 1 - smooth(weather.precipitation / 0.1);
  const clear = 1 - stormness(weather);
  const fog = 1 - smooth(((weather.fog ?? 0) - 0.4) / 0.4);
  return day * dry * clear * fog;
}

/** Where one bird is when it has flown `p` of the way across (0 to 1): the height by the way and the climb. */
function path(p, base, phase) {
  const a = BIRDS.waves * TAU * p + phase;
  const y = base + BIRDS.rise * (Math.sin(a) + 0.3 * Math.sin(2.3 * a + 1.1));
  // The slope: how many units it goes up or down for each unit across.
  const dydp = BIRDS.rise * BIRDS.waves * TAU * (Math.cos(a) + 0.69 * Math.cos(2.3 * a + 1.1));
  return { y, slope: dydp / (BIRDS.width + 2 * BIRDS.margin) };
}

/**
 * The two birds at a moment.
 * @param {number} ms
 * @param {{seed: number, nightness: number,
 *          weather: {precipitation: number, fog?: number, wind?: number, kind?: string}}} context
 * @returns {{amount: number, birds: {kind: string, x: number, y: number, tilt: number, facing: number, wing: number}[]}}
 *   `amount` 0 to 1 (a ramp: it is 0 when no flight is going on or the weather is wrong), and for each bird where it is
 *   (design units), how far it is turned (radians, nose up is negative before the flip), which way it faces (1 right,
 *   -1 left) and the wing's stroke, -1 (up) to 1 (down)
 */
export function birdsAt(ms, { seed, nightness, weather }) {
  const none = { amount: 0, birds: [] };
  const flight = flightAt(ms, seed);
  if (!flight) return none;
  const amount = birdWeather(nightness, weather);
  if (amount <= 0.001) return none;
  const { slot, into } = flight;
  const facing = unit(seed, 72, slot) < 0.5 ? 1 : -1;
  const base = 330 + unit(seed, 73, slot) * 150;
  const phase = unit(seed, 74, slot) * TAU;
  const first = unit(seed, 75, slot) < 0.5 ? 0 : 1;
  const birds = [];
  for (let i = 0; i < 2; i++) {
    const p = (into - i * BIRDS.lag) / BIRDS.crossing;
    if (p <= 0 || p >= 1) continue; // not yet in, or already out
    const kind = KINDS[(first + i) % 2];
    const along = -BIRDS.margin + p * (BIRDS.width + 2 * BIRDS.margin);
    const { y, slope } = path(p, base + i * 12, phase);
    const flap = (into * BIRDS.beats[kind] + i * 0.37) % 1;
    birds.push({
      kind,
      x: facing === 1 ? along : BIRDS.width - along,
      y,
      // The nose follows the slope (a little less than the slope itself).
      tilt: facing * Math.atan(slope * 0.8),
      facing,
      wing: Math.sin(TAU * flap),
    });
  }
  return { amount, birds };
}
