// Small numbers for `host.world` (docs/platform/01 section 10.2): an integer hash, so the simulated weather at a moment is a
// function of the seed and the time and never of how many frames ran, and a few helpers. It is a copy of the farm house's
// `game/hash.js` on purpose: a scene loaded from a folder cannot import from the host, and until the farm house is refitted
// (v0.3, step V5b) the two must give the same numbers, which tests/host/world-simulation.test.js checks.

/** A 32-bit hash of a list of integers. */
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

/** The direction between two bearings in degrees, the short way round (0 to 360). */
export function lerpBearing(a, b, t) {
  const diff = ((((b - a) % 360) + 540) % 360) - 180;
  return (((a + diff * t) % 360) + 360) % 360;
}
