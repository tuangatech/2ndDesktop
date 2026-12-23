// The lake's leafy trees as pictures (DESIGN.md section 7): a crown of single leaves in five tones over a darker mass, and a
// trunk with its limbs and bark. Pure: a species, a seed and an amount in, a picture (drawing operations, `shared/picture`)
// out; the same on every machine. Every picture is in the tree's own space: x = 0 on the trunk's axis, y = 0 on the ground,
// up is negative. A tree is a crown picture over a trunk picture, so step 2 can paint a crown again alone when its colour or
// its leaves move a step (`amount` is the share of the leaves that are there).
//
// Step 1d has the two maples, the sizes of the mock-ups (`lake-spring.png`): a crown 120 to 200 units across, a few hundred
// leaves of 10 to 15 units. The plan had written 380 to 500 and 2,600 leaves: the pictures are far smaller.
import { n } from '../../../shared/draw-ops.js';
import { clamp, lerp, unit } from '../../../shared/math.js';
import { makePicture } from '../../../shared/picture/paint.js';
import { makeRng } from '../../../shared/rng.js';
import { leafOutline, leafPath } from './leaves.js';
import { SUMMER_TREES as T } from './palette.js';

/** Pixels a design unit in a tree's textures: 1.5 so that a leaf stays crisp on a 4K screen. */
export const RESOLUTION = 1.5;

/**
 * The species. A crown is an ellipse of `rx` by `ry` around (0, `cy`); `egg` narrows its top; `leaves` is the number of leaves
 * at full leaf, `size` their length range, `clumps` the number of lighter and darker patches. A trunk widens to `base` units
 * at the ground, rises `top` units and sends `limbs` (end points) into the crown.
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
});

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
export function crownBox(species) {
  const { crown: c } = SPECIES[species];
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
 * @param {'sugar'|'red'} species
 * @param {number} seed
 * @param {number} [amount]  0 to 1, the share of the leaves that are there (all of them by default)
 */
export function crownPicture(species, seed, amount = 1) {
  const { crown: c, leaf, colours } = SPECIES[species];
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
  const ops = [{ t: 'path', d: mass + 'Z', fill: colours.mass }];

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
  const box = crownBox(species);
  return makePicture({ ...box, resolution: RESOLUTION }, ops);
}

/** The picture of a trunk and the limbs that go up into the crown. */
export function trunkPicture(species, seed) {
  const { trunk: t } = SPECIES[species];
  const rng = makeRng(seed + 101);
  const half = t.width / 2;
  const flare = t.base / 2;
  const lean = (rng.next() - 0.5) * 6; // the trunk leans a little
  const topX = lean;
  const topY = -t.top;
  const bark = T.bark;
  // the trunk: wide at the ground, `width` at the top, a lit left side and a shaded right side
  const body = `M${n(-flare)} 0 Q${n(-half - 1)} ${n(topY * 0.4)} ${n(topX - half)} ${n(topY)} L${n(topX + half)} ${n(topY)} Q${n(half + 1)} ${n(topY * 0.4)} ${n(flare)} 0Z`;
  const ops = [
    { t: 'path', d: body, fill: bark.body },
    {
      t: 'path',
      d: `M${n(flare * 0.1)} 0 Q${n(half * 0.3)} ${n(topY * 0.45)} ${n(topX + half * 0.2)} ${n(topY)} L${n(topX + half)} ${n(topY)} Q${n(half + 1)} ${n(topY * 0.4)} ${n(flare)} 0Z`,
      fill: bark.shade,
    },
    {
      t: 'path',
      d: `M${n(-flare + 2)} 0 Q${n(-half + 1)} ${n(topY * 0.4)} ${n(topX - half + 2)} ${n(topY)}`,
      stroke: bark.light,
      width: 2.4,
      cap: 'round',
    },
  ];
  for (let i = 0; i < 4; i++) {
    // furrows
    const x = lerp(-half * 0.6, half * 0.6, rng.next());
    const y0 = -rng.next() * t.top * 0.3;
    ops.push({
      t: 'path',
      d: `M${n(x)} ${n(y0)} L${n(x + (rng.next() - 0.5) * 2)} ${n(y0 - t.top * lerp(0.25, 0.5, rng.next()))}`,
      stroke: bark.line,
      width: 1,
      alpha: 0.55,
    });
  }
  for (const [x, y] of t.limbs) {
    // a limb is two strokes, thick then thin, bending a little
    const mx = lerp(topX, x, 0.5) + (rng.next() - 0.5) * 8;
    const my = lerp(topY, y, 0.5);
    ops.push(
      {
        t: 'path',
        d: `M${n(topX)} ${n(topY + 4)} Q${n(topX)} ${n(my)} ${n(mx)} ${n(my)}`,
        stroke: bark.body,
        width: t.width * 0.55,
        cap: 'round',
      },
      {
        t: 'path',
        d: `M${n(mx)} ${n(my)} Q${n(mx)} ${n(y)} ${n(x)} ${n(y)}`,
        stroke: bark.body,
        width: t.width * 0.3,
        cap: 'round',
      },
    );
  }
  const reach = Math.max(...t.limbs.map(([x]) => Math.abs(x))) + t.width;
  const top = Math.min(...t.limbs.map(([, y]) => y)) - 4;
  return makePicture(
    { x: -reach, y: top, width: 2 * reach, height: -top + 2, resolution: RESOLUTION },
    ops,
  );
}

/**
 * The trees of the picture and where they stand (step 1d: two maples; 1f places them all). `x` is in the design, held to the
 * `anchor` (layout.place); `base` is the y of the trunk's foot, on the bank.
 */
export const TREES = Object.freeze([
  { species: 'sugar', anchor: 'left', x: 330, base: 706, scale: 1, seed: 11, layer: 'trees-front' },
  { species: 'red', anchor: 'right', x: 1610, base: 697, scale: 1, seed: 23, layer: 'trees-front' },
]);
