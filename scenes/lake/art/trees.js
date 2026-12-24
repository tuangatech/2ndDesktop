// The lake's leafy trees as pictures (DESIGN.md section 7): a crown of single leaves in five tones over a darker mass, and a
// trunk with its limbs and bark. Pure: a species, a seed and an amount in, a picture (drawing operations, `shared/picture`)
// out; the same on every machine. Every picture is in the tree's own space: x = 0 on the trunk's axis, y = 0 on the ground,
// up is negative. A tree is a crown picture over a trunk picture, so step 2 can paint a crown again alone when its colour or
// its leaves move a step (`amount` is the share of the leaves that are there).
//
// The sizes are those of the mock-ups (`lake-spring.png`): a crown 120 to 200 units across, a few hundred leaves of 8 to 18
// units. The plan had written 380 to 500 and 2,600 leaves: the pictures are far smaller. The maples (1d) are one ellipse of
// leaves; the dogwood, birch and ginkgo (1e) are clusters (`clusters.js`).
import { n } from '../../../shared/draw-ops.js';
import { clamp, lerp, unit } from '../../../shared/math.js';
import { makePicture } from '../../../shared/picture/paint.js';
import { makeRng } from '../../../shared/rng.js';
import { clusterBox, clusterPicture } from './clusters.js';
import { CONIFERS, coniferPicture } from './conifers.js';
import { massFade } from './fade.js';
import { leafOutline, leafPath } from './leaves.js';
import { SUMMER_TREES as T } from './palette.js';

/** Pixels a design unit in a tree's textures: 1.5 so that a leaf stays crisp on a 4K screen. */
export const RESOLUTION = 1.5;

/**
 * The species. A maple's crown is an ellipse of `rx` by `ry` around (0, `cy`); `egg` narrows its top; `leaves` is the number of
 * leaves at full leaf, `size` their length range, `clumps` the number of lighter and darker patches. The other species have a
 * `cluster` crown instead (`clusters.js`): blobs of leaves (the dogwood's tiers, the birch's tufts) or clusters along the limbs
 * (the ginkgo). A trunk widens to `base` units at the ground, rises `top` units (`stems`: one or more, with `marks` on the
 * bark) and sends `limbs` into the crown: `[x, y, attach height, width]`, the last two optional. `bark` is the species' own.
 */
export const SPECIES = Object.freeze({
  sugar: {
    name: 'Sugar maple',
    leaf: 'sugar',
    colours: T.sugar,
    crown: { rx: 100, ry: 78, cy: -125, egg: 0, leaves: 950, size: [11, 15], clumps: 7 },
    trunk: { base: 30, top: 70, width: 15, limbs: [[-42, -112], [40, -120], [2, -158]] }, // prettier-ignore
  },
  red: {
    name: 'Red maple',
    leaf: 'red',
    colours: T.red,
    crown: { rx: 64, ry: 92, cy: -165, egg: 1, leaves: 720, size: [10, 13], clumps: 6 },
    trunk: { base: 22, top: 80, width: 11, limbs: [[-22, -150], [24, -158], [0, -210]] }, // prettier-ignore
  },
  dogwood: {
    name: 'Dogwood',
    colours: T.dogwood,
    cluster: {
      leaf: 'oval',
      size: [13, 18],
      aim: 'out',
      mass: true,
      blobs: [
        { cx: 2, cy: -100, rx: 52, ry: 13, rot: 0, leaves: 120 },
        { cx: -56, cy: -72, rx: 58, ry: 14, rot: -0.06, leaves: 130 },
        { cx: 58, cy: -64, rx: 62, ry: 14, rot: 0.05, leaves: 130 },
        { cx: -14, cy: -48, rx: 40, ry: 11, rot: 0, leaves: 80 },
      ],
    },
    trunk: { base: 20, top: 0, width: 8, limbs: [[-54, -64, 0, 9], [2, -92, 0, 10], [58, -58, 0, 9], [-24, -50, 0, 7]] }, // prettier-ignore
  },
  birch: {
    name: 'Birch',
    colours: T.birch,
    bark: T.birch.bark,
    cluster: {
      leaf: 'birch',
      size: [8, 11],
      aim: 'down',
      mass: false,
      blobs: [
        [-34, -150], [-8, -176], [22, -168], [38, -142], [-42, -118], [-16, -134], [14, -128],
        [40, -110], [-24, -206], [4, -214], [28, -196], [-2, -244], [-18, -180], [10, -150],
      ].map(([cx, cy], i) => ({ cx, cy, rx: 15, ry: 26, rot: ((i % 5) - 2) * 0.06, leaves: 30 })), // prettier-ignore
    },
    trunk: {
      base: 12,
      top: 125,
      width: 6,
      stems: [{ dx: -5, lean: -9 }, { dx: 7, lean: 8 }], // prettier-ignore
      marks: 7,
      limbs: [[-26, -168, -96, 3], [24, -182, -104, 3]], // prettier-ignore
    },
  },
  ginkgo: {
    name: 'Ginkgo',
    colours: T.ginkgo,
    cluster: {
      leaf: 'fan',
      size: [14, 19],
      aim: 'up',
      mass: false,
      along: [0.45, 0.75, 1.0],
      cluster: [24, 11],
      perBlob: 24,
    },
    trunk: {
      base: 20,
      top: 236,
      width: 5,
      limbs: [[-62, -112, -72], [64, -128, -86], [-66, -156, -114], [66, -168, -128], [-52, -192, -156], [52, -204, -170], [-30, -224, -196], [28, -232, -206]], // prettier-ignore
    },
  },
});

/** How far a seed moves one number of a species' shape: `amount` either way, from the seed and the number's place `k`. */
const wobble = (seed, k, amount) => (unit(seed, k, 31) * 2 - 1) * amount;
const tenth = (v) => Math.round(v * 10) / 10;

/**
 * The shape of one tree: its species' shape, every number moved a little by the seed (a crown wider or narrower, higher or lower,
 * its blobs and limbs shifted, a trunk thicker or thinner), so no two trees of a species have one outline. The same seed gives
 * the same shape; `seed` undefined is the species' own shape. The crown and the trunk of a tree both read this, so they agree.
 */
export function shapeOf(species, seed) {
  const base = SPECIES[species];
  if (seed === undefined) return base;
  let k = 0;
  const w = (amount) => wobble(seed, k++, amount);
  const trunk = {
    ...base.trunk,
    width: tenth(base.trunk.width * (1 + w(0.12))),
    limbs: base.trunk.limbs.map(([x, y, ...rest]) => [tenth(x + w(8)), tenth(y + w(7)), ...rest]),
  };
  if (base.crown) {
    const rx = tenth(base.crown.rx * (1 + w(0.12)));
    const ry = tenth(base.crown.ry * (1 + w(0.12)));
    const crown = {
      ...base.crown,
      rx,
      ry,
      cy: tenth(base.crown.cy + w(6)),
      leaves: Math.round((base.crown.leaves * rx * ry) / (base.crown.rx * base.crown.ry)),
    };
    return { ...base, crown, trunk };
  }
  const cluster = { ...base.cluster };
  if (base.cluster.blobs)
    cluster.blobs = base.cluster.blobs.map((b) => ({
      ...b,
      cx: tenth(b.cx + w(9)),
      cy: tenth(b.cy + w(7)),
      rx: tenth(b.rx * (1 + w(0.14))),
      ry: tenth(b.ry * (1 + w(0.14))),
      rot: Math.round((b.rot + w(0.05)) * 100) / 100,
    }));
  return { ...base, cluster, trunk };
}

/** The radius of a crown's edge at `angle` (1 is the ellipse): a few waves, so no two crowns have one outline. */
function edgeOf(rng) {
  const [p1, p2, p3] = [rng.next() * 6.28, rng.next() * 6.28, rng.next() * 6.28];
  return (a) =>
    1 + 0.06 * Math.sin(3 * a + p1) + 0.04 * Math.sin(5 * a + p2) + 0.025 * Math.sin(9 * a + p3);
}

/** A point of the crown for the polar position (r, a): the ellipse, narrower at the top for an egg, flat below. */
function crownPoint(c, r, a) {
  const u = r * Math.cos(a);
  const v = r * Math.sin(a);
  const width = c.egg ? lerp(1, 0.62, (1 - v) / 2) : 1; // v = -1 is the top
  return [u * c.rx * width, c.cy + v * c.ry * (v > 0 ? 0.86 : 1)];
}

/** The box a crown's picture covers (tree space): the ellipse and a leaf's length on every side. */
export function crownBox(species, seed) {
  const { cluster, trunk, crown: c } = shapeOf(species, seed);
  if (cluster) return clusterBox(cluster, trunk);
  const pad = c.size[1];
  return {
    x: -c.rx - pad,
    y: c.cy - c.ry - pad,
    width: 2 * (c.rx + pad),
    height: 1.86 * c.ry + 2 * pad,
  };
}

/**
 * The picture of a crown.
 * @param {keyof typeof SPECIES} species
 * @param {number} seed
 * @param {number} [amount]  0 to 1, the share of the leaves that are there (all of them by default)
 * @param {{leaves: string[], mass?: string}} [look]  the colours of the leaves (the species' summer ones by default)
 */
export function crownPicture(species, seed, amount = 1, look) {
  const { cluster, trunk, colours: summer, crown: c, leaf } = shapeOf(species, seed);
  const colours = look ?? summer;
  if (cluster) return clusterPicture({ ...cluster, colours }, trunk, seed, amount, RESOLUTION);
  const rng = makeRng(seed);
  const edge = edgeOf(rng);
  const outline = leafOutline(leaf);
  const clumps = Array.from({ length: c.clumps }, () => {
    const a = rng.next() * Math.PI * 2;
    const r = Math.sqrt(rng.next()) * 0.85;
    return { u: r * Math.cos(a), v: r * Math.sin(a), light: (rng.next() - 0.5) * 0.7 };
  });

  // the darker mass, a little inside the edge so that the leaves make the outline
  let mass = '';
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const [x, y] = crownPoint(c, 0.84 * edge(a), a);
    mass += `${i === 0 ? 'M' : 'L'}${n(x)} ${n(y)}`;
  }
  const ops = [{ t: 'path', d: mass + 'Z', fill: colours.mass, ...massFade(amount) }];

  const leaves = [];
  for (let i = 0; i < c.leaves; i++) {
    const a = rng.next() * Math.PI * 2;
    const rim = rng.next() < 0.14; // a few leaves on the very edge: the outline is made of leaves
    const r = (rim ? lerp(0.9, 1, rng.next()) : Math.sqrt(rng.next()) * 0.96) * edge(a);
    const [x, y] = crownPoint(c, r, a);
    const u = r * Math.cos(a);
    const v = r * Math.sin(a);
    const near = clumps.reduce((b, k) =>
      Math.hypot(u - k.u, v - k.v) < Math.hypot(u - b.u, v - b.v) ? k : b,
    );
    const light = 0.5 - 0.3 * u - 0.36 * v + near.light + (rng.next() - 0.5) * 0.3;
    leaves.push({
      x,
      y,
      angle: rng.next() * Math.PI * 2,
      size: lerp(c.size[0], c.size[1], rng.next()),
      tone: clamp(Math.round(light * 4), 0, 4),
      kept: unit(seed, i, 7) < amount, // the same leaves go first whatever the amount
    });
  }
  leaves.sort((p, q) => p.y - q.y); // the lower leaves are drawn over the upper ones
  for (const l of leaves) {
    if (l.kept)
      ops.push({
        t: 'path',
        d: leafPath(outline, l.x, l.y, l.size, l.angle),
        fill: colours.leaves[l.tone],
      });
  }
  const box = crownBox(species, seed);
  return makePicture({ ...box, resolution: RESOLUTION }, ops);
}

/** The ops of one stem: wide at the ground, `width` at the top, a lit left side and a shaded right side, furrows or marks. */
function stemOps(t, bark, { dx = 0, lean = 0 }, rng) {
  const half = t.width / 2;
  const flare = t.base / 2;
  const topX = dx + lean;
  const topY = -t.top;
  const body = `M${n(dx - flare)} 0 Q${n(dx - half - 1)} ${n(topY * 0.4)} ${n(topX - half)} ${n(topY)} L${n(topX + half)} ${n(topY)} Q${n(dx + half + 1)} ${n(topY * 0.4)} ${n(dx + flare)} 0Z`;
  const ops = [
    { t: 'path', d: body, fill: bark.body },
    {
      t: 'path',
      d: `M${n(dx + flare * 0.1)} 0 Q${n(dx + half * 0.3)} ${n(topY * 0.45)} ${n(topX + half * 0.2)} ${n(topY)} L${n(topX + half)} ${n(topY)} Q${n(dx + half + 1)} ${n(topY * 0.4)} ${n(dx + flare)} 0Z`,
      fill: bark.shade,
    },
    {
      t: 'path',
      d: `M${n(dx - flare + 2)} 0 Q${n(dx - half + 1)} ${n(topY * 0.4)} ${n(topX - half + 2)} ${n(topY)}`,
      stroke: bark.light,
      width: 2.4,
      cap: 'round',
    },
  ];
  for (let i = 0; i < 4; i++) {
    const x = dx + lerp(-half * 0.6, half * 0.6, rng.next());
    const y0 = -rng.next() * t.top * 0.3;
    ops.push({
      t: 'path',
      d: `M${n(x)} ${n(y0)} L${n(x + (rng.next() - 0.5) * 2)} ${n(y0 - t.top * lerp(0.25, 0.5, rng.next()))}`,
      stroke: bark.line,
      width: 1,
      alpha: 0.55,
    });
  }
  for (let i = 0; i < (t.marks ?? 0); i++) {
    // the dark dashes across a birch's white bark
    const y = -lerp(0.08, 0.92, rng.next()) * t.top;
    const x = dx + lean * (-y / t.top) + (rng.next() - 0.5) * half;
    ops.push({
      t: 'path',
      d: `M${n(x)} ${n(y)} L${n(x + 2.6)} ${n(y)}`,
      stroke: bark.line,
      width: 1.8,
      cap: 'round',
    });
  }
  return ops;
}

/** The picture of a trunk (or stems) and the limbs that go up into the crown. */
export function trunkPicture(species, seed) {
  const { trunk: t, bark = T.bark } = shapeOf(species, seed);
  const rng = makeRng(seed + 101);
  const stems = t.stems ?? [{ dx: 0, lean: (rng.next() - 0.5) * 6 }]; // one trunk leans a little
  const ops = t.top > 0 ? stems.flatMap((stem) => stemOps(t, bark, stem, rng)) : [];
  const lean = t.top > 0 ? stems[0].dx + stems[0].lean : 0;
  for (const [x, y, from = -t.top, width = t.width * 0.55] of t.limbs) {
    // a limb is two strokes, thick then thin, bending a little
    const ax = t.top > 0 ? lean * (from / -t.top) : 0;
    const mx = lerp(ax, x, 0.5) + (rng.next() - 0.5) * 8;
    const my = lerp(from, y, 0.5);
    ops.push(
      {
        t: 'path',
        d: `M${n(ax)} ${n(from + 4)} Q${n(ax)} ${n(my)} ${n(mx)} ${n(my)}`,
        stroke: bark.body,
        width,
        cap: 'round',
      },
      {
        t: 'path',
        d: `M${n(mx)} ${n(my)} Q${n(mx)} ${n(y)} ${n(x)} ${n(y)}`,
        stroke: bark.body,
        width: width * 0.55,
        cap: 'round',
      },
    );
  }
  const stemReach = Math.max(...stems.map((s) => Math.abs(s.dx + s.lean)), 0);
  const reach = Math.max(stemReach, ...t.limbs.map(([x]) => Math.abs(x))) + t.width + t.base / 2;
  const top = Math.min(-t.top, ...t.limbs.map(([, y]) => y)) - 4;
  return makePicture(
    { x: -reach, y: top, width: 2 * reach, height: -top + 2, resolution: RESOLUTION },
    ops,
  );
}

/**
 * The pictures of a tree, back to front: a leafy tree is a trunk and a crown, a conifer one picture. Each is in the tree's own
 * space (`x` = 0 on the trunk's axis, `y` = 0 on the ground).
 */
export function treePictures(species, seed) {
  if (CONIFERS[species]) return [coniferPicture(species, seed)];
  return [trunkPicture(species, seed), crownPicture(species, seed)];
}

/**
 * Every tree of the picture and where it stands (step 1f; the places are read from the mock-up `lake-spring.png`, doubled to
 * the design's 1920 units). `x` is in the design, held to the `anchor` (`layout.place`); the foot stands `sink` units below the
 * top edge of the front bank at that x, so the bank's lip covers it. Trees of the same species and seed share their pictures.
 * A tree may also lean (`lean`, radians about its foot), be mirrored (`flip`), stretched in height (`stretch`) or toned (`shade`, a
 * tint of near-white: warmer, cooler or darker). `trees-back` is behind `trees-front`: the conifers stand behind the leafy trees, and the tall ones at the outer edges.
 */
export const TREES = Object.freeze([
  // the left bank: a clump at the edge (a spruce, the dogwood, a pine, two spruces and the sugar maple close together), then the
  // ginkgo alone and a young red maple alone at the tip, leaning out over the water
  {
    species: 'spruce-tall',
    anchor: 'left',
    x: 34,
    sink: 10,
    scale: 1,
    seed: 3,
    layer: 'trees-back',
  },
  {
    species: 'pine',
    anchor: 'left',
    x: 118,
    sink: 10,
    scale: 1,
    lean: 0.02,
    seed: 5,
    layer: 'trees-back',
  },
  {
    species: 'red',
    anchor: 'left',
    x: 580,
    sink: 8,
    scale: 0.84,
    lean: 0.06,
    shade: 0xe0eae6,
    seed: 61,
    layer: 'trees-front',
  },
  {
    species: 'spruce-mid',
    anchor: 'left',
    x: 176,
    sink: 10,
    scale: 1,
    shade: 0xe8e8e8,
    seed: 7,
    layer: 'trees-back',
  },
  {
    species: 'spruce-small',
    anchor: 'left',
    x: 300,
    sink: 10,
    scale: 1,
    shade: 0xeef0e6,
    seed: 9,
    layer: 'trees-back',
  },
  {
    species: 'sugar',
    anchor: 'left',
    x: 236,
    sink: 9,
    scale: 1,
    stretch: 1.06,
    shade: 0xfff4dc,
    seed: 11,
    layer: 'trees-front',
  },
  {
    species: 'ginkgo',
    anchor: 'left',
    x: 430,
    sink: 9,
    scale: 1,
    lean: -0.04,
    seed: 31,
    layer: 'trees-front',
  },
  {
    species: 'dogwood',
    anchor: 'left',
    x: 92,
    sink: 8,
    scale: 0.9,
    shade: 0xf2f0dc,
    seed: 41,
    layer: 'trees-front',
  },
  // the right bank, from the water: a dogwood and a small spruce at the tip, a birch alone, then a clump of five (a young maple,
  // a pine, the big maple, two spruces); so the banks differ in where they gather and where they leave air
  {
    species: 'spruce-small',
    anchor: 'right',
    x: 1346,
    sink: 10,
    scale: 1,
    flip: true,
    seed: 9,
    layer: 'trees-back',
  },
  {
    species: 'dogwood',
    anchor: 'right',
    x: 1262,
    sink: 7,
    scale: 0.72,
    stretch: 1.12,
    flip: true,
    shade: 0xe6efe6,
    seed: 43,
    layer: 'trees-front',
  },
  {
    species: 'birch',
    anchor: 'right',
    x: 1452,
    sink: 9,
    scale: 1,
    shade: 0xfff8ea,
    seed: 53,
    layer: 'trees-front',
  },
  {
    species: 'red',
    anchor: 'right',
    x: 1596,
    sink: 9,
    scale: 0.85,
    stretch: 1.08,
    shade: 0xdee6de,
    seed: 23,
    layer: 'trees-front',
  },
  {
    species: 'pine',
    anchor: 'right',
    x: 1646,
    sink: 10,
    scale: 0.94,
    stretch: 1.06,
    flip: true,
    lean: -0.03,
    shade: 0xe4e4e4,
    seed: 5,
    layer: 'trees-back',
  },
  {
    species: 'sugar',
    anchor: 'right',
    x: 1724,
    sink: 9,
    scale: 1.04,
    stretch: 0.93,
    shade: 0xeee8dc,
    seed: 13,
    layer: 'trees-front',
  },
  {
    species: 'spruce-tall',
    anchor: 'right',
    x: 1796,
    sink: 10,
    scale: 1,
    stretch: 0.94,
    flip: true,
    seed: 3,
    layer: 'trees-back',
  },
  {
    species: 'spruce-tall-light',
    anchor: 'right',
    x: 1892,
    sink: 10,
    scale: 1,
    seed: 17,
    layer: 'trees-back',
  },
]);
