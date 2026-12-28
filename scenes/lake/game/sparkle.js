// The life of the sky's lights (DESIGN.md 4.1; the owner, 2026-12-27: twinkling stars, sun rays): how a star
// twinkles and how the rays of a low sun breathe. Pure: numbers in, numbers out, no Pixi, no clock (the view gives `t`, in
// seconds, from `host.clock`); every number is a function of its arguments, so a pause or a jump makes no difference.
import { clamp01, unit } from '../../../shared/math.js';

const SEED = 8801;

/**
 * How bright star `i` is at time `t`, as a share of its own brightness (1 at most): each star dims and brightens at a rate of its
 * own, a big one more than a small one, and never to nothing. With reduced motion every star stands at its full brightness.
 * @param {number} i
 * @param {number} t  seconds
 * @param {boolean} [big]  one of the bigger stars
 * @param {boolean} [reduced]
 */
export function twinkleAt(i, t, big = false, reduced = false) {
  if (reduced) return 1;
  const rate = 0.7 + unit(SEED, i, 1) * 2.6; // radians a second: a period of 2 to 9 seconds
  const phase = unit(SEED, i, 2) * 40;
  const depth = big ? 0.45 : 0.16 + 0.22 * unit(SEED, i, 3);
  // a squared wave: a star lingers bright and dips now and then, rather than swinging evenly
  const wave = 0.5 + 0.5 * Math.sin(t * rate + phase);
  return 1 - depth * wave * wave;
}

/**
 * The rays of the sun: `count` beams that fan out from it, `{angle, length, width, alpha, rate, phase}`. The angle is in
 * radians from straight down; the length in design units (the picture of a ray is 900 long), the width a share of its
 * picture's, the alpha its own strength.
 */
export function rayFan(count = 11, seed = 61) {
  return Array.from({ length: count }, (_, i) => ({
    angle: ((i + (unit(seed, i, 1) - 0.5) * 0.7) / count) * Math.PI * 2,
    length: 520 + unit(seed, i, 2) * 520,
    width: 0.8 + unit(seed, i, 3) * 1.5,
    alpha: 0.35 + unit(seed, i, 4) * 0.65,
    rate: 0.15 + unit(seed, i, 5) * 0.35, // radians a second: a breath of 13 to 40 seconds
    phase: unit(seed, i, 6) * 40,
  }));
}

/**
 * One ray at time `t`: it turns a little (a few hundredths of a radian) and breathes between about a third and the whole of its
 * strength. With reduced motion it stands still at two thirds.
 * @returns {{angle: number, alpha: number}}
 */
export function rayAt(ray, t, reduced = false) {
  if (reduced) return { angle: ray.angle, alpha: ray.alpha * 0.66 };
  return {
    angle: ray.angle + 0.035 * Math.sin(t * 0.05 + ray.phase),
    alpha: ray.alpha * (0.67 + 0.33 * Math.sin(t * ray.rate + ray.phase)),
  };
}

/**
 * How strong all the rays are, 0 to 1: the sun's own brightness (cloud and the night have taken some), only a faint share of
 * it: barely there under a high sun, a little more under a low one (`glow`, the golden hour). They were stronger and looked
 * painted on (the owner, 2026-12-28).
 */
export const raysStrength = (sunAlpha, glow) => clamp01(sunAlpha * (0.021 + 0.175 * clamp01(glow)));
