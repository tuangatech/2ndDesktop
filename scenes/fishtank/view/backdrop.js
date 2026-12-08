// The far reef: grey rocks and corals, soft and low in contrast, that stand behind everything and give the water
// depth (the blurry distant reef in an aquarium picture). Pure functions, no drawing: they turn the tank seed and the
// layout into a list of sprites, and TankScene places them. Everything is sized in units and measured from the left
// edge, so a wider tank only shows more of the same reef and never stretches it.

import { makeRng } from '../../../shared/rng.js';

/** The art frames of the far reef (scenes/fishtank/art/far-*.svg, drawn by gen-reef-art.mjs). */
export const FAR_FRAMES = ['far-rock-a', 'far-rock-b', 'far-coral', 'far-fan'];

// Pieces are made over a fixed span of units, and the ones beyond the tank's right edge are dropped, so a wider tank
// shows the same pieces further right (a count or a position that depended on the width would make the reef slide
// while a window is resized). 1600 units is about 4.5 tanks of 32:9.
const SPAN_UNITS = 1600;

/**
 * @param {number} seed  the tank's decor seed
 * @param {{width:number, sandTop:number, unit:number}} layout
 * @param {Record<string, number>} widths  the width of each far frame in units at scale 1
 * @returns {Array<{frame:string, x:number, y:number, scale:number, flip:boolean}>}
 *   left to right; (x, y) is the middle of the base in pixels, scale is the factor on the frame at 1 unit
 */
export function backdropPieces(seed, { width, sandTop, unit }, widths) {
  const rng = makeRng((seed ^ 0x9e3779b9) + 7919);
  const pieces = [];
  let x = rng.range(-20, 30);
  let previousHalf = 0;
  while (x < SPAN_UNITS) {
    // Every value is drawn for every piece, kept or not, so no piece depends on how many were kept before it.
    const frame = rng.pick(FAR_FRAMES);
    const scale = rng.range(0.8, 1.25);
    const flip = rng.next() < 0.5;
    const lift = rng.range(-4, 3);
    const gap = rng.range(0.7, 1.15);
    const half = ((widths[frame] ?? 100) * scale) / 2;
    x += (previousHalf + half) * gap;
    previousHalf = half;
    if (x - half > width / unit + 4) continue;
    pieces.push({
      frame,
      x: x * unit,
      y: sandTop - lift * unit,
      scale: scale * unit,
      flip,
    });
  }
  return pieces;
}
