// The rim light of the trees (`game/shade.js`): the silhouette of a picture in one flat colour, drawn behind the tree a few units
// toward the sun, so a thin warm edge shows on the side that faces a low sun. Pure: a picture in, a picture out.
import { makePicture } from '../../../shared/picture/paint.js';

/** How far the rim stands from the tree, in the tree's own units on the screen. */
export const RIM_OFFSET = 2.8;

/** The share of a tree's texture resolution its silhouette is painted at: a rim a few units wide needs no more. */
export const RIM_RESOLUTION = 0.5;

/**
 * The silhouette of a picture, all in white (the scene tints it): every fill and every stroke of the picture.
 * @param {{x: number, y: number, width: number, height: number, pixelWidth: number, ops: object[]}} picture
 * @param {number} [resolution]  pixels a unit
 */
export function silhouetteOf(
  picture,
  resolution = (picture.pixelWidth / picture.width) * RIM_RESOLUTION,
) {
  const ops = [];
  for (const op of picture.ops) {
    if (op.alpha !== undefined && op.alpha < 0.5) continue; // the thin mass of a crown with few leaves is no part of its edge
    if (op.t === 'path') {
      const line = !op.fill && op.stroke;
      ops.push(
        line
          ? { t: 'path', d: op.d, stroke: '#ffffff', width: op.width ?? 1, cap: op.cap ?? 'round' }
          : { t: 'path', d: op.d, fill: '#ffffff' },
      );
    } else if (op.t === 'rect' || op.t === 'ellipse')
      ops.push({ ...op, fill: '#ffffff', alpha: 1 });
  }
  return makePicture(
    { x: picture.x, y: picture.y, width: picture.width, height: picture.height, resolution },
    ops,
  );
}
