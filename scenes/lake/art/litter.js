// The fallen leaves (DESIGN.md 4.2: "fallen leaves lie under the trees and float near the shore"): where each one lies, from a
// seed. A leaf is `{x, drop, size, turn, tone, water}` in the bank's own x (from its edge), `drop` units below the bank's top
// edge (a leaf on the bank) or below the water line (a floating one). Pure: no Pixi, no clock.
import { makeRng } from '../../../shared/rng.js';
import { LITTER_COLOURS } from './palette.js';
import { TREES } from './trees.js';

/**
 * @param {number} seed
 * @param {'left'|'right'} side
 * @param {number} reach  how far from its edge the bank goes
 */
export function litterOf(seed, side, reach) {
  const rng = makeRng(seed);
  const trees = TREES.filter(
    (t) => t.anchor === side && !t.behind && t.species !== 'shrub' && t.scale > 0.6,
  ).map((t) => (side === 'left' ? t.x : 1920 - t.x));
  const out = [];
  // on the bank: most of them in a drift under each tree, some anywhere
  for (let i = 0; i < 120; i++) {
    const near = rng.next() < 0.7 && trees.length;
    const x = near ? rng.pick(trees) + rng.range(-70, 70) : rng.range(10, reach - 20);
    out.push({
      x: Math.max(0, Math.min(reach - 14, x)),
      drop: rng.range(1, 26),
      size: rng.range(3.6, 5.6),
      turn: rng.range(0, Math.PI),
      tone: rng.int(0, LITTER_COLOURS.length - 1),
      water: false,
      order: rng.next(),
    });
  }
  // on the water, close to the shore
  for (let i = 0; i < 40; i++) {
    out.push({
      x: rng.range(reach * 0.2, reach + 40),
      drop: rng.range(8, 58),
      size: rng.range(3.2, 5),
      turn: rng.range(0, Math.PI),
      tone: rng.int(0, LITTER_COLOURS.length - 1),
      water: true,
      order: rng.next(),
    });
  }
  return out.sort((a, b) => a.drop - b.drop);
}
