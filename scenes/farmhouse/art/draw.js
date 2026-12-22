// The farm house's pictures are lists of drawing operations (plain data), painted once and uploaded as one texture. How an
// operation is painted, and how a picture is turned into a texture, is the shared kit's (`shared/picture/`, written here
// first); this file gives it the farm house's design width and keeps the names the art modules import.

import { band, gradient } from '../../../shared/draw-ops.js';
import { hexNumber, rgba } from '../../../shared/colour.js';
import { makePicture as makeStrip, paint } from '../../../shared/picture/paint.js';
import { DESIGN } from '../layout.js';

export { band, gradient, hexNumber, paint, rgba };

/**
 * A picture: its operations and the strip of the design it covers (x, y, width, height in design units), drawn at a
 * resolution (pixels per design unit). A strip with no `width` is as wide as the whole design.
 * @param {{x?: number, y: number, width?: number, height: number, resolution: number}} strip
 * @param {Array<object>} ops
 */
export const makePicture = (strip, ops) =>
  makeStrip({ ...strip, width: strip.width ?? DESIGN.width }, ops);
