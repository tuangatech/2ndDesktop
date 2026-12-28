// The far shore's meadow (DESIGN.md, "The far shore's meadow"; the owner, 2026-12-27: the band between the far forest and the
// water was flat). Pure shapes, from a seed, in design units anchored on the middle (as the far forest is): soft swells that
// give the band its form, patches of light and shade across it, blades of grass in clumps (thicker toward the water), a fringe of
// grass that breaks the dark line of the shore, and a few strips of pale gravel at the water. The colours are the view's.
import { makeRng } from '../../../shared/rng.js';
import { FAR_SHORE } from '../layout.js';

/** Where the meadow runs, in design units from the middle: the far forest's reach to the left, the bank's tip to the right. */
export const FROM = -1000;
export const TO = 1500;
/** The meadow's top (under the front row of trees) and the dark shore edge at its foot, as heights above the far shore. */
export const TOP = 36;
export const FOOT = 2;

/**
 * The swells: each a slow wave across the band, drawn from its line down to the shore, one over the other (a shaded one far,
 * two lit ones near), `{base, amp, k, phase, light, alpha}`. `base` is the y of the middle of the wave.
 */
export const SWELLS = Object.freeze([
  { base: FAR_SHORE - 24, amp: 5, k: 150, phase: 1, light: false, alpha: 0.32 },
  { base: FAR_SHORE - 15, amp: 4.5, k: 120, phase: 4, light: true, alpha: 0.55 },
  { base: FAR_SHORE - 8, amp: 3, k: 90, phase: 2, light: true, alpha: 0.4 },
]);

/** The y of a swell at `x` (from the middle). */
export const swellAt = (swell, x) =>
  swell.base -
  swell.amp * Math.sin(x / swell.k + swell.phase) -
  swell.amp * 0.55 * Math.sin(x / (swell.k * 0.43) + swell.phase * 2.3);

const spread = (rng) => FROM + rng.next() * (TO - FROM);

/** Patches of light and shade lying across the meadow: `{x, y, rx, ry, light}`. */
function patches(rng) {
  return Array.from({ length: 26 }, (_, i) => ({
    x: spread(rng),
    y: FAR_SHORE - 30 + rng.next() * 24,
    rx: 50 + rng.next() * 130,
    ry: 1.6 + rng.next() * 2.6,
    light: i % 3 !== 0,
  }));
}

/** Blades of grass, in clumps, thicker toward the water: `{x, y, h, lean, tone}` (`y` is the foot, `tone` 0 or 1). */
function blades(rng, count) {
  const out = [];
  while (out.length < count) {
    const cx = spread(rng);
    const depth = rng.next() ** 0.7; // 0 far from the water, 1 at the water
    const cy = FAR_SHORE - 28 + depth * 24;
    const n = 3 + Math.floor(rng.next() * 5);
    for (let k = 0; k < n; k++) {
      out.push({
        x: cx + (rng.next() - 0.5) * 9,
        y: cy + (rng.next() - 0.5) * 2.5,
        h: 3 + depth * 5 + rng.next() * 3,
        lean: (rng.next() - 0.5) * 1.8,
        tone: rng.next() < 0.5 ? 0 : 1,
      });
    }
  }
  return out;
}

/** Everything of the meadow for a seed: the patches, the blades, the fringe along the water and the strips of gravel. */
export function meadowOf(seed) {
  const rng = makeRng(seed);
  const all = blades(rng, 420);
  return {
    patches: patches(rng),
    blades: all,
    fringe: all.slice(0, 90).map((b) => ({ x: b.x, h: b.h * 1.5, lean: b.lean * 1.4 })),
    gravel: Array.from({ length: 14 }, () => ({ x: spread(rng), rx: 18 + rng.next() * 40 })),
  };
}
