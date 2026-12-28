// The life along the banks (step 2d, after the owner's look: tall grass and flowers in places along the bank): tufts of grass,
// tall grass, reeds with their brown heads, and small flowers, each a picture drawn once. The blades are drawn in a pale warm
// colour so that a sprite's tint makes them green in summer, straw in autumn and dull in winter (a tint only darkens: the light
// base is what lets one picture serve all year); a flower keeps its own colour. Plus where they stand: clumps along each bank,
// from a seed. Pure: no Pixi, no clock.
import { n } from '../../../shared/draw-ops.js';
import { lerp } from '../../../shared/math.js';
import { makePicture } from '../../../shared/picture/paint.js';
import { toRgb } from '../../../shared/colour.js';
import { makeRng } from '../../../shared/rng.js';

/** The pale colour blades are drawn in; a sprite's tint is the season's colour over this (`tintFor`). */
export const BLADE = '#f0ecd0';
/** The flowers: white, yellow, pink, lavender (DESIGN.md 4.2). */
export const FLOWERS = ['#f4f1e4', '#f0d45a', '#eba7bd', '#b9a2dc'];

const RESOLUTION = 1.5;

/** The tint that turns the pale blade colour into `colour` (a tint only darkens, so each channel is held to 255). */
export function bladeTint(colour) {
  const base = toRgb(BLADE);
  const [r, g, b] = toRgb(colour).map((v, i) => Math.min(255, Math.round((v * 255) / base[i])));
  return (r << 16) | (g << 8) | b;
}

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
  sprig: { count: [4, 6], height: [6, 12], spread: 7, lean: 5, width: 1.1 },
  grass: { count: [6, 9], height: [11, 20], spread: 11, lean: 8, width: 1.2 },
  tall: { count: [5, 8], height: [22, 36], spread: 13, lean: 10, width: 1.4 },
  reed: { count: [4, 6], height: [34, 52], spread: 12, lean: 6, width: 1.5 },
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
      ops.push({ t: 'ellipse', x: n(cx), y: n(-h + 5), rx: 1.8, ry: 5.5, fill: '#6b4b34' });
    }
  }
  const reach = k.spread + k.lean + 6;
  return makePicture(
    { x: -reach, y: -top - 4, width: 2 * reach, height: top + 6, resolution: RESOLUTION },
    ops,
  );
}

/**
 * The kinds of the near reeds (DEC-209), the same shapes as `KINDS` at the size of something close to the viewer: a clump of
 * cattails a quarter of the screen high, and a lower clump of tall grass. Drawn once at full size, so they are not stretched.
 */
export const FRONT_KINDS = Object.freeze({
  reed: { count: [5, 7], height: [210, 330], spread: 46, lean: 24, width: 7, head: [10, 28] },
  tall: { count: [6, 9], height: [100, 170], spread: 50, lean: 30, width: 6 },
});

/**
 * A clump of the near reeds, around x = 0 on the ground (y = 0, up is negative): blades in the pale colour (a tint makes them
 * dark in the light of the day), and on a reed the brown heads of the cattails, taller blades in the middle.
 * @param {keyof typeof FRONT_KINDS} kind
 * @param {number} variant
 */
export function frontPicture(kind, variant) {
  const k = FRONT_KINDS[kind];
  const ops = [];
  let top = 0;
  for (const { x, h, lean, head } of frontStems(kind, variant)) {
    ops.push({ t: 'path', d: blade(x, h, lean, k.width), fill: BLADE });
    top = Math.max(top, h);
    if (head) {
      // a cattail: a brown head on the stalk, a thin dark top
      const [rx, ry] = k.head;
      ops.push({ t: 'ellipse', x: n(x + lean), y: n(-h + ry * 0.9), rx, ry, fill: '#6b4b34' });
    }
  }
  const reach = k.spread + k.lean + 24;
  return makePicture(
    { x: -reach, y: -top - 10, width: 2 * reach, height: top + 12, resolution: RESOLUTION },
    ops,
  );
}

/**
 * The stems of a clump of the near reeds, in the clump's own space (x = 0 on its axis, up is `h`): the foot of a stem, its
 * height, how far its tip leans and whether it carries a cattail. The picture is made from them, and so are the places where a
 * dragonfly perches (`tip` of a stem is at `x + lean`, `h`).
 * @param {keyof typeof FRONT_KINDS} kind
 * @param {number} variant
 * @returns {{x: number, h: number, lean: number, head: boolean}[]}
 */
export function frontStems(kind, variant) {
  const k = FRONT_KINDS[kind];
  const rng = makeRng(3100 + variant * 29 + kind.length);
  const count = rng.int(...k.count);
  const out = [];
  for (let i = 0; i < count; i++) {
    const x = lerp(-k.spread, k.spread, (i + rng.next() * 0.6) / count);
    const h = lerp(k.height[0], k.height[1], rng.next()) * (1 - Math.abs(x) / (k.spread * 3));
    const lean = (x / k.spread) * k.lean + (rng.next() - 0.5) * 14;
    out.push({ x, h, lean, head: Boolean(k.head) && i % 2 === 0 });
  }
  return out;
}

/**
 * A small flower on a stalk: a stalk in the pale blade colour and a head of five petals around a yellow eye (a lavender one is a
 * spike of three).
 * @param {number} colour  an index of `FLOWERS`
 * @param {number} variant
 */
export function flowerPicture(colour, variant) {
  const rng = makeRng(700 + colour * 31 + variant);
  const h = lerp(5, 11, rng.next());
  const lean = (rng.next() - 0.5) * 3;
  const ops = [
    {
      t: 'path',
      d: `M0 0 Q${n(lean * 0.2)} ${n(-h * 0.5)} ${n(lean)} ${n(-h)}`,
      stroke: BLADE,
      width: 0.9,
      cap: 'round',
    },
  ];
  const petals = colour === 3 ? 3 : 5;
  const r = colour === 3 ? 1.6 : 1.9;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2 + variant;
    const [px, py] =
      colour === 3
        ? [lean + (i - 1) * 1, -h - i * 1.3]
        : [lean + Math.cos(a) * r, -h + Math.sin(a) * r];
    ops.push({
      t: 'ellipse',
      x: n(px),
      y: n(py),
      rx: colour === 3 ? 1 : 1.5,
      ry: colour === 3 ? 1.6 : 1.5,
      fill: FLOWERS[colour],
    });
  }
  if (colour !== 3)
    ops.push({ t: 'ellipse', x: n(lean), y: n(-h), rx: 0.9, ry: 0.9, fill: '#e9a73a' });
  return makePicture({ x: -8, y: -h - 6, width: 16, height: h + 8, resolution: RESOLUTION }, ops);
}

/**
 * Where the clumps stand along a bank, from a seed: a list of `{x, drop, kind, variant, scale, flip, colour?}` in the bank's own
 * x (from the bank's edge) and `drop` units below its top edge, nothing past `reach`, the lowest (nearest the viewer) last.
 * Short sprigs dot the whole face of the bank; clumps of grass and a few of tall grass stand along its top; flowers come in a
 * handful of small drifts of one or two colours with single ones between (only here and there, and small beside a tree); the
 * tip of the bank (the last `tipFrom` units before `reach`), at the water, has the reeds.
 * @param {number} seed
 * @param {number} reach  how far from its edge the bank goes
 * @param {number} tipFrom  where the reeds start
 */
export function clumpsOf(seed, reach, tipFrom) {
  const rng = makeRng(seed);
  const out = [];
  const add = (x, drop, kind, extra = {}) =>
    out.push({
      x,
      drop,
      kind,
      variant: rng.int(0, 2),
      scale: lerp(0.85, 1.2, rng.next()),
      flip: rng.next() < 0.5,
      ...extra,
    });
  for (let x = 10; x < reach - 6; x += rng.range(14, 26)) add(x, rng.range(3, 24), 'sprig');
  for (let x = 20; x < tipFrom; x += rng.range(40, 80)) {
    const tall = rng.next() < 0.35;
    for (let i = rng.int(1, 2); i > 0; i--)
      add(x + rng.range(-14, 14), rng.range(0, 3), tall ? 'tall' : 'grass');
  }
  for (let x = tipFrom; x < reach - 10; x += rng.range(34, 64)) {
    const reed = rng.next() < 0.6;
    for (let i = reed ? rng.int(1, 3) : 1; i > 0; i--)
      add(x + rng.range(-12, 12), rng.range(0, 3), reed ? 'reed' : 'tall');
  }
  // the flowers: a few drifts (one main colour, now and then a white among them) and singles between
  for (let x = rng.range(30, 90); x < reach - 40; x += rng.range(90, 160)) {
    const colour = rng.int(0, FLOWERS.length - 1);
    for (let i = rng.int(4, 8); i > 0; i--) {
      add(x + rng.range(-28, 28), rng.range(1, 18), 'flower', {
        colour: rng.next() < 0.2 ? 0 : colour,
      });
    }
  }
  for (let i = 0; i < 6; i++) {
    add(rng.range(20, reach - 30), rng.range(1, 18), 'flower', {
      colour: rng.int(0, FLOWERS.length - 1),
    });
  }
  // the reeds in the shallows: a few clumps standing in the water past the tip of the bank, their feet a little below the water
  // line (`wet`, and `drop` is how far below it), as a cattail stands at the edge of a lake
  for (let x = reach - 36; x < reach + 80; x += rng.range(24, 44)) {
    for (let i = rng.int(1, 3); i > 0; i--) {
      add(x + rng.range(-8, 8), rng.range(4, 12), 'reed', { wet: true });
    }
  }
  return out.sort((a, b) => a.drop - b.drop);
}
