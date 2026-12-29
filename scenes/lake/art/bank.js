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
  reed: { count: [8, 8], height: [26, 52], spread: 7, lean: 12, width: 1.9 },
});

/**
 * A tuft of blades around x = 0 on the ground (y = 0, up is negative). A reed is the leaves and stalks of a clump of cattails;
 * their heads are a picture of their own (`reedHeadPicture`), since the season tints this one.
 * @param {keyof typeof KINDS} kind
 * @param {number} variant
 */
export function tuftPicture(kind, variant) {
  if (kind === 'reed') return reedPicture(variant);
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
  }
  const reach = k.spread + k.lean + 6;
  return makePicture(
    { x: -reach, y: -top - 4, width: 2 * reach, height: top + 6, resolution: RESOLUTION },
    ops,
  );
}

// ---- The bank's cattails (DEC-238): the shape of the corner's, small and plain, as they are far off -------------------------

/** How many heads each variant of a clump holds. */
const HEADS = [3, 2, 1];
/** A head is this long, and its spike rises this far above it, in the picture's units. */
const HEAD = 10;
const SPIKE = 8;
const SHADES = [BLADE, '#cfccb4', '#aeac97'];
const REED_BOX = { x: -30, y: -72, width: 60, height: 74, resolution: RESOLUTION };

/** Where the stalks of a variant go: the tallest first, each with its foot's `x`, the height under its head and its lean. */
export function reedStems(variant) {
  const rng = makeRng(3100 + variant * 29);
  const heads = HEADS[variant];
  return Array.from({ length: heads }, (_, k) => ({
    x: (heads === 1 ? 0 : [-5, 6, 0][k]) + rng.range(-2, 2),
    h: rng.range(40, 48) * [1, 0.72, 0.56][k],
    lean: rng.range(-6, 5),
  }));
}

/** The tip of the tallest head's spike, where a dragonfly perches, in the picture's units from the clump's foot. */
export function reedTip(variant) {
  const [{ x, h, lean }] = reedStems(variant);
  return { x: x + lean + (lean / h) * HEAD + lean * 0.12, y: -h - HEAD - SPIKE };
}

function reedPicture(variant) {
  const k = KINDS.reed;
  const rng = makeRng(950 + variant * 17);
  const ops = [];
  for (let i = rng.int(...k.count); i > 0; i--) {
    const x = rng.range(-k.spread, k.spread);
    const h = rng.range(...k.height);
    const lean = x * 1.7 + rng.range(-k.lean, k.lean - 2);
    const w = rng.range(1.2, k.width);
    const fill = SHADES[rng.int(0, 2)];
    const mx = x + lean * 0.12;
    const my = -h * 0.68;
    ops.push({
      t: 'path',
      d: `M${n(x - w)} 0Q${n(mx - w)} ${n(my)} ${n(x + lean)} ${n(-h)}Q${n(mx + w)} ${n(my + 3)} ${n(x + w)} 0Z`,
      fill,
    });
    // now and then the tip is broken and hangs
    if (rng.next() < 0.25) {
      const side = Math.sign(lean) || 1;
      const tx = x + lean;
      ops.push({
        t: 'path',
        d: `M${n(tx - side * 0.6)} ${n(-h + 1)}Q${n(tx + side * 6)} ${n(-h - 2)} ${n(tx + side * 10)} ${n(-h + rng.range(7, 13))}Q${n(tx + side * 5)} ${n(-h + 1)} ${n(tx)} ${n(-h + 3)}Z`,
        fill,
      });
    }
  }
  for (const s of reedStems(variant))
    ops.push({
      t: 'path',
      d: `M${n(s.x)} 0Q${n(s.x + s.lean * 0.15)} ${n(-s.h * 0.6)} ${n(s.x + s.lean)} ${n(-s.h)}`,
      stroke: '#cfccb4',
      width: 1.3,
      cap: 'round',
    });
  return makePicture(REED_BOX, ops);
}

/** The velvet brown heads and their spikes, in their own colours (not tinted by the season). */
export function reedHeadPicture(variant) {
  const ops = [];
  for (const { x, h, lean } of reedStems(variant)) {
    const r = 2.3;
    const tx = x + lean;
    const topX = tx + (lean / h) * HEAD;
    const capsule = (dx, wide) =>
      `M${n(tx + dx - wide)} ${n(-h)}C${n(tx + dx - wide)} ${n(-h + r)} ${n(tx + dx + wide)} ${n(-h + r)} ${n(tx + dx + wide)} ${n(-h)}` +
      `L${n(topX + dx + wide)} ${n(-h - HEAD)}C${n(topX + dx + wide)} ${n(-h - HEAD - r)} ${n(topX + dx - wide)} ${n(-h - HEAD - r)} ${n(topX + dx - wide)} ${n(-h - HEAD)}Z`;
    ops.push(
      { t: 'path', d: capsule(0, r), fill: '#56361f' },
      { t: 'path', d: capsule(-r * 0.3, r * 0.45), fill: '#85603f' },
      {
        t: 'path',
        d: `M${n(topX)} ${n(-h - HEAD - 1)}L${n(topX + lean * 0.12)} ${n(-h - HEAD - SPIKE)}`,
        stroke: '#b7a066',
        width: 1,
        cap: 'round',
      },
    );
  }
  return makePicture(REED_BOX, ops);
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
 * tip of the bank (from `tipFrom` to `reach`), at the water, has the reeds.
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
  for (let x = reach - 36; x < reach + 80; x += rng.range(40, 64)) {
    for (let i = rng.int(1, 2); i > 0; i--) {
      add(x + rng.range(-8, 8), rng.range(4, 12), 'reed', { wet: true });
    }
  }
  return out.sort((a, b) => a.drop - b.drop);
}
