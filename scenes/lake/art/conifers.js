// The lake's conifers as pictures (DESIGN.md section 7, step 1f): the spruce, a tall dark triangle of tiers with a sawtooth
// edge, and the pine, a slim reddish trunk with flat pads of needles. Plainer than the leafy trees, as the mock-up's are, so
// each is one picture (no leaves, nothing that changes with the year but the snow of step 2). Pure: a kind and a seed in, a
// picture out, in the tree's own space (x = 0 on the trunk's axis, y = 0 on the ground, up is negative).
import { n } from '../../../shared/draw-ops.js';
import { lerp } from '../../../shared/math.js';
import { makePicture } from '../../../shared/picture/paint.js';
import { makeRng } from '../../../shared/rng.js';
import { CONIFER_COLOURS as K } from './palette.js';

/** Pixels a design unit in a tree's textures (as `trees.js`). */
const RESOLUTION = 1.5;

/**
 * The kinds. A spruce is `height` units tall and `halfWidth` wide at the foot, in `tiers` tiers, in a `tone` of the palette; a
 * pine has `pads` (flat discs of needles: `[x, y, radius]`) on a trunk `height` units tall.
 */
export const CONIFERS = Object.freeze({
  'spruce-tall': { kind: 'spruce', height: 356, halfWidth: 56, tiers: 15, tone: 'dark' },
  'spruce-tall-light': { kind: 'spruce', height: 330, halfWidth: 52, tiers: 14, tone: 'light' },
  'spruce-mid': { kind: 'spruce', height: 200, halfWidth: 34, tiers: 9, tone: 'dark' },
  'spruce-small': { kind: 'spruce', height: 96, halfWidth: 17, tiers: 5, tone: 'dark' },
  pine: {
    kind: 'pine',
    height: 282,
    pads: [[-36, -132, 38], [42, -152, 42], [-42, -184, 40], [44, -208, 36], [-28, -232, 32], [24, -252, 26], [0, -274, 22]], // prettier-ignore
  },
});

/** The outline of a spruce, as the points of its left side from the apex down, in tiers with a notch between each. */
function spruceSide(c, rng) {
  const th = c.height / (c.tiers + 0.4); // a tier's height
  const side = [[0, -c.height]];
  for (let k = 0; k < c.tiers; k++) {
    const w = c.halfWidth * lerp(0.18, 1, (k + 1) / c.tiers) * (0.94 + rng.next() * 0.12);
    const yBottom = -c.height + th * (k + 1.4);
    side.push([-w, Math.min(yBottom, 0)]);
    if (k < c.tiers - 1) side.push([-w * 0.52, yBottom - th * 0.5]); // the notch, in and up
  }
  return side;
}

/** The picture of a spruce. */
function sprucePicture(c, seed) {
  const colours = K[c.tone];
  const rng = makeRng(seed);
  const left = spruceSide(c, rng);
  const right = left.map(([x, y]) => [-x, y]);
  const outline = [...left, ...right.reverse()];
  const path = (points) =>
    points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${n(x)} ${n(y)}`).join('') + 'Z';
  // the lit side: from the axis out to the right edge
  const lit = [[0, -c.height], ...right.slice().reverse(), [0, 0]];
  const ops = [
    { t: 'rect', x: -3, y: -8, w: 6, h: 9, fill: K.trunk },
    { t: 'path', d: path(outline), fill: colours.body },
    { t: 'path', d: path(lit), fill: colours.lit },
  ];
  const half = c.halfWidth + 2;
  return makePicture(
    { x: -half, y: -c.height - 2, width: 2 * half, height: c.height + 3, resolution: RESOLUTION },
    ops,
  );
}

/** An eight-sided disc: the flat pad of needles seen a little from above. */
function pad(cx, cy, rx, ry) {
  let d = '';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    d += `${i === 0 ? 'M' : 'L'}${n(cx + Math.cos(a) * rx)} ${n(cy + Math.sin(a) * ry)}`;
  }
  return d + 'Z';
}

/** The picture of a pine. */
function pinePicture(c, seed) {
  const rng = makeRng(seed);
  const sway = (rng.next() - 0.5) * 8;
  const top = -c.height + 6;
  const ops = [
    // the trunk, a little curved, widest at the ground; a lit stroke along its left side
    {
      t: 'path',
      d: `M-5 0 Q${n(sway - 4)} ${n(top / 2)} ${n(sway - 2)} ${n(top)} L${n(sway + 2)} ${n(top)} Q${n(sway + 4)} ${n(top / 2)} 5 0Z`,
      fill: K.pine.trunk,
    },
    {
      t: 'path',
      d: `M-3 0 Q${n(sway - 3)} ${n(top / 2)} ${n(sway - 1)} ${n(top)}`,
      stroke: K.pine.trunkLit,
      width: 1.6,
      cap: 'round',
    },
  ];
  for (const [x, y] of c.pads) {
    const ax = sway * (y / top) * 0.9; // the trunk's x at this height
    ops.push({
      t: 'path',
      d: `M${n(ax)} ${n(y + 14)} Q${n(ax + x * 0.4)} ${n(y + 10)} ${n(x)} ${n(y + 4)}`,
      stroke: K.pine.trunk,
      width: 3,
      cap: 'round',
    });
  }
  for (const [x, y, r] of c.pads) {
    ops.push(
      { t: 'path', d: pad(x, y + 3, r, r * 0.3), fill: K.pine.pad },
      { t: 'path', d: pad(x - r * 0.06, y, r * 0.88, r * 0.26), fill: K.pine.top },
    );
  }
  const reach = Math.max(...c.pads.map(([x, , r]) => Math.abs(x) + r)) + 2;
  return makePicture(
    { x: -reach, y: top - 14, width: 2 * reach, height: -top + 16, resolution: RESOLUTION },
    ops,
  );
}

/** The picture of a conifer of the table. */
export function coniferPicture(id, seed) {
  const c = CONIFERS[id];
  return c.kind === 'pine' ? pinePicture(c, seed) : sprucePicture(c, seed);
}
