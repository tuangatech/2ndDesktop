// The light on the trees (DESIGN.md 4.1; the owner, 2026-12-28: a rim light at dusk and shadows on the ground): how strong a
// warm rim is on the side of a tree that faces a low sun, and where a tree's shadow lies on the bank. Pure: numbers in, numbers
// out; no Pixi, no clock.
import { clamp, clamp01 } from '../../../shared/math.js';

/** How strong the rim is, 0 to 1: as the low sun's glow along the horizon is (cloud has taken some of it). */
export const rimStrength = (glow) => clamp01(glow * 1.15) * 0.85;

/** The side of a tree the rim is on: 1 for the right, -1 for the left, toward the sun. */
export const rimSide = (sunX, treeX) => (sunX >= treeX ? 1 : -1);

/** How low the sun stands, 0 (high: noon of a summer day) to 1 (on the horizon), from its height in the design (`light.sun.y`). */
export const lowness = (sunY) => clamp01((sunY - 170) / 290);

/**
 * The shadow of a tree on the bank at its foot: the shadow lies on the side away from the sun and is as long as the tree is tall
 * times how low the sun is (a short pool under a high sun, a long streak at the golden hour). A sun near the middle of the sky
 * throws it straight down, so it grows to neither side.
 * @param {{x: number, y: number, alpha: number}} sun  `light.sun`, in screen units (`x` already placed)
 * @param {number} middle  the screen's middle, where the sun stands over the lake's centre
 * @param {{height: number, width: number}} tree  the tree's size on the screen, in units
 * @returns {{shift: number, rx: number, alpha: number}}  the shadow's centre from the tree's foot, its half length, its strength
 */
export function shadowAt(sun, middle, tree) {
  const low = lowness(sun.y);
  const length = clamp(tree.height * (0.18 + 0.82 * low ** 1.5), 0, 380);
  const lean = clamp((middle - sun.x) / 500, -1, 1); // toward the left when the sun is on the right
  const foot = tree.width * 0.36;
  return {
    shift: (lean * length) / 2,
    rx: foot + (Math.abs(lean) * length) / 2,
    alpha: clamp01(sun.alpha) * (0.3 + 0.2 * low),
  };
}
