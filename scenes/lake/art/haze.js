// The haze of the trees that stand farther back (the owner, 2026-12-28: "hazier back trees"): a picture drawn again with every
// colour mixed part of the way toward the haze of the air, so the second row on the mounds is paler and cooler than the trees
// in front, and the eye puts it behind them. Pure: a picture in, a picture out (the shapes are the same, only the colours move).
// The grade of the light multiplies over it as over any tree, so at night and at dusk the haze darkens with the rest.
import { mix } from '../../../shared/colour.js';

/** The colour of the air between the eye and a tree: a cool grey-green, near the far forest's. */
export const HAZE = '#a4bcc0';

/** How hazy a tree stands, 0 to 1: the mounds' second row most, the other trees of the back layer a little, the rest not. */
export const hazeOf = (tree) =>
  tree.haze ?? (tree.behind ? 0.36 : tree.layer === 'trees-back' ? 0.12 : 0);

const tone = (fill, amount) => {
  if (typeof fill === 'string') return mix(fill, HAZE, amount);
  return { ...fill, stops: fill.stops.map(([o, c, a]) => [o, mix(c, HAZE, amount), a]) };
};

function hazeOps(ops, amount) {
  return ops.map((op) => {
    const out = { ...op };
    if (op.fill) out.fill = tone(op.fill, amount);
    if (op.stroke) out.stroke = tone(op.stroke, amount);
    if (op.colour) out.colour = mix(op.colour, HAZE, amount);
    if (op.ops) out.ops = hazeOps(op.ops, amount);
    return out;
  });
}

/**
 * The same picture in the haze.
 * @param {{ops: object[]}} picture
 * @param {number} amount  0 (none) to 1 (all haze)
 */
export const hazePicture = (picture, amount) =>
  amount > 0 ? { ...picture, ops: hazeOps(picture.ops, amount) } : picture;
