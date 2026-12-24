// The lake's winter and its litter (DESIGN.md 4.2): how much snow lies (on the boughs, the conifers, the banks, the mountains),
// how far the ice runs out from the shore, and how many fallen leaves lie on the ground and float near the shore. Everything is
// in whole steps, so the scene redraws only when one moves. Pure: numbers in, numbers out, no clock.
import { clamp01, smooth } from '../../../shared/math.js';

/** The steps snow and ice are drawn in. */
export const WINTER_STEPS = 8;

/**
 * The snow and the ice of a moment from the snapshot's `snowCover` (0 to 1): the ice forms a little later than the snow and is
 * thickest when the snow is deepest.
 * @param {{snowCover: number}} snapshot
 * @returns {{snow: number, ice: number}}  0 to 1
 */
export function winterAt(snapshot) {
  const cover = clamp01(snapshot.snowCover ?? 0);
  // half a cover is already a white bank (the world holds a cover of 0.5 while snow falls), a full one is the picture's
  return { snow: clamp01(cover * 1.8), ice: smooth(clamp01((cover - 0.1) / 0.5)) };
}

/** The steps of a winter. */
export const winterSteps = ({ snow, ice }) => ({
  snow: Math.round(snow * WINTER_STEPS),
  ice: Math.round(ice * WINTER_STEPS),
});

/** The amount of a step (0 to 1). */
export const fromWinterSteps = (steps) => steps / WINTER_STEPS;
