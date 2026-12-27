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

/**
 * A spruce is its tiers: each a skirt of boughs that droops at the tips, a little wider on one side, with a gap or a short
 * bough here and there, so no two trees and no two tiers are one triangle. Three tones: the shade under every tier, the body,
 * and the lit upper side (the sun is on the right, as for the leafy trees), with a few lit needle sprays on its edge.
 */
function sprucePicture(c, seed) {
  const colours = K[c.tone];
  const rng = makeRng(seed);
  const th = c.height / (c.tiers + 0.6); // a tier's height
  const fmt = (points) =>
    points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${n(x)} ${n(y)}`).join('') + 'Z';
  const ops = [
    { t: 'rect', x: -3, y: -16, w: 6, h: 17, fill: K.trunk },
    { t: 'rect', x: -3, y: -16, w: 2, h: 17, fill: K.pine.bark, alpha: 0.6 },
  ];
  const lean = (rng.next() - 0.5) * 0.12; // the whole tree is a little more to one side
  // the leader: a thin spike
  ops.push({
    t: 'path',
    d: `M0 ${n(-c.height)} L${n(2.2)} ${n(-c.height + th * 1.1)} L${n(-2.2)} ${n(-c.height + th * 1.1)}Z`,
    fill: colours.body,
  });
  for (let k = 0; k < c.tiers; k++) {
    const f = (k + 1) / c.tiers;
    const wMax = c.halfWidth * 1.2 * lerp(0.16, 1, f ** 0.9);
    const wl = wMax * (0.86 + rng.next() * 0.2) * (1 + lean);
    const wr = wMax * (0.86 + rng.next() * 0.2) * (1 - lean);
    const yTop = -c.height + th * (k + 0.55);
    const yMid = yTop + th * 0.55;
    const yBottom = Math.min(yTop + th * 1.35, 0);
    // the bottom edge: fingers (the tips of the boughs) drooping, longer toward the ends, with a notch between each
    const fingers = Math.max(2, Math.round(2 + wMax / 11));
    const edge = (w, sign) => {
      const pts = [];
      for (let i = fingers; i >= 1; i--) {
        const u = i / fingers; // 1 at the end of the bough, near 0 at the trunk
        const x = sign * w * u;
        const drop = th * (0.08 + 0.26 * u) * (0.45 + rng.next() * 1.1);
        const short = rng.next() < 0.12 ? 0.55 : 1; // a short bough
        pts.push([x, yBottom + drop * short]);
        pts.push([sign * w * (u - 0.5 / fingers), yBottom - th * 0.22 + rng.next() * th * 0.08]);
      }
      return pts;
    };
    const left = edge(wl, -1); // from the left end in toward the trunk
    const right = edge(wr, 1).reverse(); // from the trunk out to the right end
    const skirt = [[0, yTop], [-wl * 0.55, yMid], [-wl, yBottom - th * 0.1], ...left, [0, yBottom - th * 0.3], ...right, [wr, yBottom - th * 0.1], [wr * 0.55, yMid]]; // prettier-ignore
    ops.push({ t: 'path', d: fmt(skirt), fill: colours.shade });
    // the body: the same skirt a little higher, so the shade shows as the underside of every tier
    const lift = th * 0.2;
    ops.push({
      t: 'path',
      d: fmt(skirt.map(([x, y], i) => [x * 0.98, i < 3 || i > skirt.length - 3 ? y : y - lift])),
      fill: colours.body,
    });
    // the lit upper side on the right: from the tier's top to the right end, thinner toward the end
    const litTop = [[0, yTop + 1], [wr * 0.55, yMid], [wr * 0.96, yBottom - th * 0.2 - lift], [wr * 0.5, yBottom - th * 0.62], [0, yMid + th * 0.05]]; // prettier-ignore
    ops.push({ t: 'path', d: fmt(litTop), fill: colours.lit });
    // a few sprays of needles on the lit edge
    for (let j = 0; j < 2 + Math.floor(wMax / 22); j++) {
      const u = 0.25 + rng.next() * 0.7;
      const x = wr * u;
      const y = lerp(yMid, yBottom - th * 0.3, u) - th * 0.12;
      ops.push({
        t: 'path',
        d: `M${n(x)} ${n(y)} L${n(x + 5 + rng.next() * 3)} ${n(y + 3)} L${n(x + 1)} ${n(y + 3.6)}Z`,
        fill: colours.hi,
        alpha: 0.85,
      });
    }
  }
  const half = c.halfWidth * 1.35 + 4;
  return makePicture(
    { x: -half, y: -c.height - 2, width: 2 * half, height: c.height + 3, resolution: RESOLUTION },
    ops,
  );
}

/** The picture of a pine: a leaning trunk with bark, and pads that are clumps of needles, lit on the right and dark below. */
function pinePicture(c, seed) {
  const rng = makeRng(seed);
  const sway = (rng.next() - 0.5) * 14;
  const top = -c.height + 6;
  const P = K.pine;
  const trunkAt = (y) => sway * (y / top) ** 1.6; // the trunk's x at a height: a curve, more to one side higher up
  const ops = [
    // the trunk: a flare at the foot, thinner toward the top
    {
      t: 'path',
      d: `M-9 0 Q-5 -14 ${n(trunkAt(-40) - 4.5)} -40 Q${n(trunkAt(top / 2) - 3.5)} ${n(top / 2)} ${n(sway - 2)} ${n(top)} L${n(sway + 2)} ${n(top)} Q${n(trunkAt(top / 2) + 3.5)} ${n(top / 2)} ${n(trunkAt(-40) + 4.5)} -40 Q5 -14 9 0Z`,
      fill: P.trunk,
    },
    {
      t: 'path',
      d: `M-5 0 Q${n(trunkAt(-40) - 3)} -30 ${n(trunkAt(top / 2) - 2)} ${n(top / 2)} L${n(sway - 1)} ${n(top)}`,
      stroke: P.trunkLit,
      width: 1.7,
      cap: 'round',
    },
    {
      t: 'path',
      d: `M3 -2 Q${n(trunkAt(-40) + 3)} -34 ${n(trunkAt(top / 2) + 2)} ${n(top / 2)} L${n(sway + 1)} ${n(top)}`,
      stroke: P.bark,
      width: 1.6,
      cap: 'round',
      alpha: 0.7,
    },
  ];
  // bark plates: short dark strokes across the lower trunk
  for (let i = 0; i < 9; i++) {
    const y = -8 - i * 11 - rng.next() * 4;
    const x = trunkAt(y);
    ops.push({
      t: 'path',
      d: `M${n(x - 3.5)} ${n(y)} L${n(x + 0.5 + rng.next() * 2)} ${n(y + 1.2)}`,
      stroke: P.bark,
      width: 1.1,
      cap: 'round',
      alpha: 0.55,
    });
  }
  // each limb rises from the trunk in a curve to its pad
  for (const [x, y] of c.pads) {
    const ax = trunkAt(y + 16);
    ops.push({
      t: 'path',
      d: `M${n(ax)} ${n(y + 20)} Q${n(ax + x * 0.45)} ${n(y + 18)} ${n(x * 0.9)} ${n(y + 7)}`,
      stroke: P.trunk,
      width: 3.4,
      cap: 'round',
    });
  }
  // the pads, the lowest first. A pad is a clump of lobes (a cloud of needles): the dark underside, the body, the lit lobes on
  // the upper right, a bright touch, and a few sprays of needles at the rim.
  const pads = [...c.pads].sort((p, q) => q[1] - p[1]);
  const LOBES = [[-0.66, 0.06, 0.36, 0.26], [-0.34, -0.1, 0.42, 0.3], [0.04, -0.16, 0.46, 0.32], [0.42, -0.08, 0.42, 0.3], [0.7, 0.05, 0.34, 0.24], [0, 0.1, 0.62, 0.22]]; // prettier-ignore
  for (const [x, y, r] of pads) {
    const lobes = LOBES.map(([u, v, w, h]) => [
      x + u * r * (0.94 + rng.next() * 0.14),
      y + v * r * (0.9 + rng.next() * 0.3),
      w * r * (0.9 + rng.next() * 0.2),
      h * r * (0.9 + rng.next() * 0.25),
    ]);
    for (const [lx, ly, rx, ry] of lobes)
      ops.push({ t: 'ellipse', x: lx, y: ly + 4.5, rx: rx * 1.02, ry: ry * 1.05, fill: P.shade });
    for (const [lx, ly, rx, ry] of lobes)
      ops.push({ t: 'ellipse', x: lx, y: ly, rx, ry, fill: P.pad });
    for (const [lx, ly, rx, ry] of lobes.slice(1, 5))
      ops.push({
        t: 'ellipse',
        x: lx + rx * 0.18,
        y: ly - ry * 0.28,
        rx: rx * 0.74,
        ry: ry * 0.6,
        fill: P.top,
      });
    for (const [lx, ly, rx, ry] of lobes.slice(2, 5))
      ops.push({
        t: 'ellipse',
        x: lx + rx * 0.3,
        y: ly - ry * 0.5,
        rx: rx * 0.36,
        ry: ry * 0.3,
        fill: P.hi,
        alpha: 0.85,
      });
    for (let j = 0; j < 6; j++) {
      const side = j % 2 ? 1 : -1;
      const sx = x + side * r * (0.62 + rng.next() * 0.38);
      const sy = y + (rng.next() - 0.3) * r * 0.18;
      ops.push({
        t: 'path',
        d: `M${n(sx)} ${n(sy)} L${n(sx + side * 5.5)} ${n(sy + 3)} L${n(sx + side * 3.5)} ${n(sy - 1)}Z`,
        fill: P.pad,
      });
    }
  }
  const reach = Math.max(...c.pads.map(([x, , r]) => Math.abs(x) + r)) + 10;
  return makePicture(
    { x: -reach, y: top - 18, width: 2 * reach, height: -top + 20, resolution: RESOLUTION },
    ops,
  );
}

/** The picture of a conifer of the table. */
export function coniferPicture(id, seed) {
  const c = CONIFERS[id];
  return c.kind === 'pine' ? pinePicture(c, seed) : sprucePicture(c, seed);
}
