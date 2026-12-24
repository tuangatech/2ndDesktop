// The crowns made of clusters (step 1e): the dogwood's flat tiers, the birch's hanging tufts and the ginkgo's leaves along its
// limbs. A crown of this kind is a list of blobs (an ellipse, turned, with its own number of leaves); the maples' one big
// ellipse is in `trees.js`. Pure: a species' spec, a seed and an amount in, a picture out, in the tree's own space (x = 0 on the
// trunk's axis, y = 0 on the ground, up is negative).
import { n } from '../../../shared/draw-ops.js';
import { clamp, lerp, unit } from '../../../shared/math.js';
import { makePicture } from '../../../shared/picture/paint.js';
import { makeRng } from '../../../shared/rng.js';
import { leafOutline, leafPath } from './leaves.js';
import { massFade } from './fade.js';

/**
 * The blobs of a crown: the spec's own list, or, for `along: 'limbs'`, small clusters along each limb of the trunk (the ginkgo
 * keeps its leaves on short spurs along the limbs) and a round tuft on the top.
 */
export function blobsOf(spec, trunk) {
  if (spec.blobs) return spec.blobs;
  const blobs = [];
  for (const [x, y, from = -trunk.top] of trunk.limbs) {
    const angle = Math.atan2(y - from, x); // the way the limb points
    for (const t of spec.along) {
      blobs.push({
        cx: lerp(0, x, t),
        cy: lerp(from, y, t),
        rx: spec.cluster[0],
        ry: spec.cluster[1],
        rot: angle + Math.PI / 2,
        leaves: spec.perBlob,
      });
    }
  }
  const [tx, ty] = [0, -trunk.top];
  blobs.push({
    cx: tx,
    cy: ty - 8,
    rx: spec.cluster[1] * 1.5,
    ry: spec.cluster[1] * 1.7,
    rot: 0,
    leaves: spec.perBlob,
  });
  return blobs;
}

/** The box a cluster crown's picture covers: every blob and a leaf's length on every side. */
export function clusterBox(spec, trunk) {
  const pad = spec.size[1];
  const blobs = blobsOf(spec, trunk);
  const reach = (b) => Math.max(b.rx, b.ry);
  const x0 = Math.min(...blobs.map((b) => b.cx - reach(b))) - pad;
  const x1 = Math.max(...blobs.map((b) => b.cx + reach(b))) + pad;
  const y0 = Math.min(...blobs.map((b) => b.cy - reach(b))) - pad;
  const y1 = Math.max(...blobs.map((b) => b.cy + reach(b))) + pad;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** A point of a blob for the polar position (r, a) in its own turned ellipse. */
function inBlob(b, r, a) {
  const u = r * Math.cos(a) * b.rx;
  const v = r * Math.sin(a) * b.ry;
  const cos = Math.cos(b.rot);
  const sin = Math.sin(b.rot);
  return [b.cx + u * cos - v * sin, b.cy + u * sin + v * cos];
}

/** The way a leaf points: outward and level (`out`), outward and up (`up`), hanging (`down`) or any way (`free`). */
function aim(kind, side, rng) {
  if (kind === 'out') return side * (Math.PI / 2) + (rng.next() - 0.5) * 0.7;
  if (kind === 'up') return side * 0.85 + (rng.next() - 0.5) * 0.9;
  if (kind === 'down') return Math.PI + (rng.next() - 0.5) * 1.2;
  return rng.next() * Math.PI * 2;
}

/**
 * The picture of a cluster crown.
 * @param {object} spec  `{leaf, colours: {mass, leaves}, size: [min, max], aim, mass: boolean, blobs | along + cluster + perBlob}`
 * @param {object} trunk  the species' trunk (the limbs the ginkgo's clusters follow)
 * @param {number} seed
 * @param {number} amount  0 to 1, the share of the leaves that are there
 * @param {number} [bloom]  0 to 1, the share of the flowers that are open (a flowering tree's blossom; none by default)
 */
export function clusterPicture(spec, trunk, seed, amount, resolution, bloom = 0) {
  const rng = makeRng(seed);
  const outline = leafOutline(spec.leaf);
  const blobs = blobsOf(spec, trunk);
  const box = clusterBox(spec, trunk);
  const ops = [];
  if (spec.mass) {
    for (const b of blobs) {
      let d = '';
      for (let i = 0; i < 16; i++) {
        const [x, y] = inBlob(b, 0.78, (i / 16) * Math.PI * 2);
        d += `${i === 0 ? 'M' : 'L'}${n(x)} ${n(y)}`;
      }
      ops.push({ t: 'path', d: d + 'Z', fill: spec.colours.mass, ...massFade(amount) });
    }
  }
  const leaves = [];
  let index = 0;
  for (const [k, b] of blobs.entries()) {
    const shade = (rng.next() - 0.5) * 0.3; // a blob a little lighter or darker than its neighbours
    for (let i = 0; i < b.leaves; i++, index++) {
      const a = rng.next() * Math.PI * 2;
      const r = Math.sqrt(rng.next()) * 1.02;
      const [x, y] = inBlob(b, r, a);
      const high = 1 - (y - box.y) / box.height; // 1 at the top of the tree
      const side = x >= 0 ? 1 : -1;
      const light =
        0.2 +
        0.55 * high -
        0.12 * (x / (box.width / 2)) -
        0.12 * (r * Math.sin(a)) +
        shade +
        (rng.next() - 0.5) * 0.3;
      leaves.push({
        x,
        y,
        angle: aim(spec.aim, side, rng),
        size: lerp(spec.size[0], spec.size[1], rng.next()),
        tone: clamp(Math.round(light * 4), 0, 4),
        kept: unit(seed, k, i, 7) < amount,
        order: y + (spec.aim === 'out' ? 0 : rng.next() * 6),
      });
    }
  }
  leaves.sort((p, q) => p.order - q.order);
  for (const l of leaves) {
    if (l.kept)
      ops.push({
        t: 'path',
        d: leafPath(outline, l.x, l.y, l.size, l.angle),
        fill: spec.colours.leaves[l.tone],
      });
  }
  if (bloom > 0 && spec.blossom) blossom(ops, spec.blossom, blobs, seed, bloom);
  return makePicture({ ...box, resolution }, ops);
}

/**
 * The flowers of a flowering tree (the dogwood's white and pink): small four-petalled flowers with a yellow eye, on the upper
 * edge of every blob. They come from a random stream of their own, so the leaves of a tree do not change with its blossom.
 */
function blossom(ops, spec, blobs, seed, bloom) {
  const rng = makeRng(seed + 9001);
  for (const [k, b] of blobs.entries()) {
    const colours = k % 3 === 2 ? spec.colours.slice().reverse() : spec.colours;
    const flowers = Math.round((b.leaves / spec.per) * bloom);
    for (let i = 0; i < flowers; i++) {
      const a = -rng.next() * Math.PI; // the upper half of the blob
      const r = lerp(0.35, 1, Math.sqrt(rng.next()));
      const [x, y] = inBlob(b, r, a);
      const colour = rng.next() < 0.78 ? colours[0] : colours[1];
      const s = spec.size * lerp(0.8, 1.2, rng.next());
      for (let p = 0; p < 4; p++) {
        const t = (p / 4) * Math.PI * 2 + 0.4;
        ops.push({
          t: 'ellipse',
          x: n(x + Math.cos(t) * s * 0.62),
          y: n(y + Math.sin(t) * s * 0.62),
          rx: n(s * 0.62),
          ry: n(s * 0.62),
          fill: colour,
        });
      }
      ops.push({ t: 'ellipse', x: n(x), y: n(y), rx: n(s * 0.3), ry: n(s * 0.3), fill: spec.eye });
    }
  }
}
