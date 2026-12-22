// Where one falling thing (a drop of rain, a flake, a leaf, a petal) is at a time: a function of its index, the clock and the
// wind only (R1), so nothing is added up from frame to frame. The sideways part is two bounded things, never a speed times the
// clock (the clock is about 1.8 billion seconds, so a speed that changes a little, such as the wind or a sway, would move a
// thing by a screen width from one frame to the next): a sway, an offset that swings a few units to each side, and a lean,
// which grows with how far the thing has fallen and so changes smoothly when the wind does. Written for the farm house and the
// same for every scene with weather (the lake): the design space the thing falls in is an argument. Pure.
import { unit } from './math.js';

/** The four falling things: each number is both the kind of the motion and a salt of the seeded positions. */
export const KIND = Object.freeze({ rain: 61, snow: 62, leaves: 63, petals: 64 });

/** For each kind: the fall speed (units a second), the lean (sideways units for each unit fallen, for a wind of 1) and the sway. */
export const MOTION = Object.freeze({
  rain: { speed: [760, 960], lean: 0.28, sway: 0 },
  snow: { speed: [50, 95], lean: 0.8, sway: 14, swayRate: 0.7, swayPhase: 1 },
  // Petals (DEC-79): a third slower than they were while they jumped about; the lean is the wind's, a gentle slant.
  petals: { speed: [24, 44], lean: 0.6, sway: 26, swayRate: 0.7, swayPhase: 1.7 },
  // The autumn leaves fall a fifth faster than the petals (the owner, 2026-12-06), with the same lean and sway.
  leaves: { speed: [28.8, 52.8], lean: 0.6, sway: 26, swayRate: 0.7, swayPhase: 1.7 },
});

const mod = (v, m) => ((v % m) + m) % m;

/**
 * @param {{width: number, height: number}} design  the scene's design space (the layout it is drawn in)
 * @param {number} seed
 * @param {number} i      the index of the thing
 * @param {number} kind   a `KIND`
 * @param {number} t      the clock in seconds
 * @param {number} wind   0 to 1
 * @returns {{x: number, y: number, slope: number, u2: number, u3: number}}  the place (design units), how far it leans
 *   sideways for each unit down, and two numbers that belong to the thing (for its size and look)
 */
export function fallAt(design, seed, i, kind, t, wind) {
  const W = design.width;
  const H = design.height;
  const u1 = unit(seed, i, kind, 1);
  const u2 = unit(seed, i, kind, 2);
  const u3 = unit(seed, i, kind, 3);
  const m =
    kind === KIND.rain
      ? MOTION.rain
      : kind === KIND.snow
        ? MOTION.snow
        : kind === KIND.petals
          ? MOTION.petals
          : MOTION.leaves;
  const speed = m.speed[0] + u3 * (m.speed[1] - m.speed[0]);
  const y = mod(u2 * (H + 80) + speed * t, H + 80) - 40;
  const sway = m.sway ? Math.sin(t * m.swayRate + i * m.swayPhase) * m.sway : 0;
  const lean = wind * m.lean;
  // The lean is the way down times the slant (so it is 0 at the top of the screen and grows as the thing falls).
  const x = mod(u1 * (W + 300) + lean * (y + 40) + sway, W + 300) - 150;
  return { x, y, slope: lean, u2, u3 };
}
