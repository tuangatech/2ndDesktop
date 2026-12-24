// The life along the banks (step 2d, after the owner's look: tall grass and flowers in places along the bank): tufts of grass,
// tall grass, reeds with their brown heads, and small flowers, each a picture drawn once. The blades are drawn in a pale warm
// colour so that a sprite's tint makes them green in summer, straw in autumn and dull in winter (a tint only darkens: the light
// base is what lets one picture serve all year); a flower keeps its own colour. Plus where they stand: clumps along each bank,
// from a seed. Pure: no Pixi, no clock.
import { n } from '../../../shared/draw-ops.js';
import { lerp } from '../../../shared/math.js';
import { makePicture } from '../../../shared/picture/paint.js';
import { makeRng } from '../../../shared/rng.js';

/** The pale colour blades are drawn in; a sprite's tint is the season's colour over this (`tintFor`). */
export const BLADE = '#f0ecd0';
/** The flowers: white, yellow, pink, lavender (DESIGN.md 4.2). */
export const FLOWERS = ['#f4f1e4', '#f0d45a', '#eba7bd', '#b9a2dc'];

const RESOLUTION = 1.5;

/** One blade, from its foot at (x, 0) up to a tip at (tx, -h), bending, as a tapered shape. */
function blade(x, h, lean, w) {
  const tx = x + lean;
  const bend = lean * 0.5 + h * 0.08 * Math.sign(lean || 1);
  return (
    `M${n(x - w)} 0 Q${n(x - w + bend * 0.4)} ${n(-h * 0.55)} ${n(tx)} ${n(-h)}` +
    ` Q${n(x + w + bend * 0.5)} ${n(-h * 0.5)} ${n(x + w)} 0Z`
  );
}

/**
 * The kinds of tuft: `count` blades of `height` units, spread `spread` wide, leaning out by up to `lean`.
 */
export const KINDS = Object.freeze({
  grass: { count: [6, 9], height: [16, 30], spread: 12, lean: 9, width: 1.3 },
  tall: { count: [5, 8], height: [34, 54], spread: 14, lean: 12, width: 1.5 },
  reed: { count: [5, 7], height: [62, 100], spread: 14, lean: 7, width: 1.6 },
});

/**
 * A tuft of blades (and, for a reed, the brown heads), around x = 0 on the ground (y = 0, up is negative).
 * @param {keyof typeof KINDS} kind
 * @param {number} variant
 */
export function tuftPicture(kind, variant) {
  const k = KINDS[kind];
  const rng = makeRng(900 + variant * 17 + kind.length);
  const count = rng.int(...k.count);
  const ops = [];
  let top = 0;
  for (let i = 0; i < count; i++) {
    const x = lerp(-k.spread, k.spread, (i + rng.next() * 0.6) / count);
    const h = lerp(k.height[0], k.height[1], rng.next()) * (1 - Math.abs(x) / (k.spread * 3));
    const lean = (x / k.spread) * k.lean + (rng.next() - 0.5) * 6;
    ops.push({ t: 'path', d: blade(x, h, lean, k.width), fill: BLADE });
    top = Math.max(top, h);
    if (kind === 'reed' && i % 2 === 0) {
      // a cattail: a brown head on the stalk
      const cx = x + lean;
      ops.push({ t: 'ellipse', x: n(cx), y: n(-h + 8), rx: 2.2, ry: 8, fill: '#6b4b34' });
    }
  }
  const reach = k.spread + k.lean + 6;
  return makePicture(
    { x: -reach, y: -top - 4, width: 2 * reach, height: top + 6, resolution: RESOLUTION },
    ops,
  );
}

/**
 * A small flower on a stalk: a stalk in the pale blade colour and a head of five petals around a yellow eye (a lavender one is a
 * spike of three).
 * @param {number} colour  an index of `FLOWERS`
 * @param {number} variant
 */
export function flowerPicture(colour, variant) {
  const rng = makeRng(700 + colour * 31 + variant);
  const h = lerp(18, 30, rng.next());
  const lean = (rng.next() - 0.5) * 6;
  const ops = [
    {
      t: 'path',
      d: `M0 0 Q${n(lean * 0.2)} ${n(-h * 0.5)} ${n(lean)} ${n(-h)}`,
      stroke: BLADE,
      width: 1.2,
      cap: 'round',
    },
  ];
  const petals = colour === 3 ? 3 : 5;
  const r = colour === 3 ? 3 : 3.6;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2 + variant;
    const [px, py] =
      colour === 3
        ? [lean + (i - 1) * 1.8, -h - i * 2.2]
        : [lean + Math.cos(a) * r, -h + Math.sin(a) * r];
    ops.push({
      t: 'ellipse',
      x: n(px),
      y: n(py),
      rx: colour === 3 ? 1.9 : 2.5,
      ry: colour === 3 ? 3 : 2.5,
      fill: FLOWERS[colour],
    });
  }
  if (colour !== 3)
    ops.push({ t: 'ellipse', x: n(lean), y: n(-h), rx: 1.6, ry: 1.6, fill: '#e9a73a' });
  return makePicture(
    { x: -12, y: -h - 10, width: 24, height: h + 12, resolution: RESOLUTION },
    ops,
  );
}

/**
 * Where the clumps stand along a bank, from a seed: a list of `{x, kind, variant, scale, flip, colour?}` in the bank's own
 * x (from the bank's edge), nothing past `reach`. Most clumps are grass, some tall grass, some a drift of flowers of one colour;
 * the tip of the bank (the last `tipFrom` units before `reach`) has reeds.
 * @param {number} seed
 * @param {number} reach  how far from its edge the bank goes
 * @param {number} tipFrom  where the reeds start
 */
export function clumpsOf(seed, reach, tipFrom) {
  const rng = makeRng(seed);
  const out = [];
  const clump = (x, mix) => {
    const kind = rng.pick(mix);
    const flowers = kind === 'flowers';
    const items = rng.int(flowers ? 4 : 2, flowers ? 7 : 4);
    const colour = rng.int(0, FLOWERS.length - 1);
    for (let i = 0; i < items; i++) {
      out.push({
        x: x + (rng.next() - 0.5) * (flowers ? 46 : 36),
        kind: flowers ? 'flower' : kind,
        variant: rng.int(0, 2),
        scale: lerp(0.8, 1.25, rng.next()) * (flowers ? 1.5 : 1),
        flip: rng.next() < 0.5,
        ...(flowers ? { colour } : {}),
      });
    }
  };
  for (let x = 20; x < tipFrom; x += rng.range(34, 70)) {
    clump(x, ['grass', 'grass', 'tall', 'flowers', 'flowers', 'flowers']);
  }
  for (let x = tipFrom; x < reach - 10; x += rng.range(26, 46)) {
    clump(x, ['reed', 'reed', 'grass', 'tall']);
  }
  return out;
}
