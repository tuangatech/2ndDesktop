// The small numbers every scene and the host use: a hash that gives the same number on every machine, a few clamps and
// curves, and the two ways to turn an angle into a short turn. One copy, so `host.world` (the simulated weather) and a
// scene that must agree with it (the farm house's animals, the fish tank's steering) cannot drift apart. Pure.

/** A 32-bit hash of a list of integers: the same numbers in, the same number out, on every machine. */
export function hash(...ints) {
  let h = 0x811c9dc5;
  for (const n of ints) {
    h ^= n | 0;
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return h >>> 0;
}

/** A number in [0, 1) from a list of integers. */
export const unit = (...ints) => hash(...ints) / 4294967296;

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const clamp01 = (v) => clamp(v, 0, 1);

/** Smooth step: 0 below 0, 1 above 1, an S curve between. */
export const smooth = (t) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};

export const lerp = (a, b, t) => a + (b - a) * t;

/** How much of the way to a target a thing that closes `rate` of the gap each second has gone in `dt` seconds (0 to 1). */
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

const TAU = Math.PI * 2;
/** An angle in radians as the same turn from -pi to pi (by rounding the number of full turns away). */
export const wrapAngle = (angle) => angle - TAU * Math.round(angle / TAU);
/** An angle in radians as the same turn from -pi to pi (through its sine and cosine; the fish tank's steering uses this). */
export const wrapPi = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
