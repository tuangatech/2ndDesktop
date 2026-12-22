// Small numbers for `host.world` (docs/platform/01 section 10.2): the integer hash that makes the simulated weather at a
// moment a function of the seed and the time and never of how many frames ran, and a few helpers. They are
// `shared/math.js`, which a new scene can use too. The farm house still keeps a copy of its own in `game/hash.js`: its
// `game/` modules may import `shared/` since 2026-12-22 (B-54) and each one moves there in the PR that needs it, and until
// then tests/host/world-simulation.test.js checks that the two give the same numbers.
export { clamp, clamp01, hash, lerp, smooth, unit } from '../../../shared/math.js';

/** The direction between two bearings in degrees, the short way round (0 to 360). */
export function lerpBearing(a, b, t) {
  const diff = ((((b - a) % 360) + 540) % 360) - 180;
  return (((a + diff * t) % 360) + 360) % 360;
}
