// The small pictures of the lake's weather and life (DESIGN.md 4.3): the clouds, the banks of fog, the falling things, the rings
// and glints on the water, the fish, the birds and the firefly. Every one is drawn once, small, and used for many sprites (a
// streak for four hundred drops). Each is drawn around its own centre (x and y are minus half the size), so a sprite with its
// anchor in the middle can be put at a point. Pure: no Pixi, no clock; the colours are the light's (the scene tints them).
import { lerp } from '../../../shared/math.js';
import { makeRng } from '../../../shared/rng.js';
import { gradient, n } from '../../../shared/draw-ops.js';
import { darker } from '../../../shared/colour.js';
import { leafOutline, leafPath } from './leaves.js';
import { makePicture } from '../../../shared/picture/paint.js';

const centred = (width, height, resolution, ops) =>
  makePicture({ x: -width / 2, y: -height / 2, width, height, resolution }, ops);
const glow = (x, y, rx, ry, colour, alpha) => ({
  t: 'glow',
  x: n(x),
  y: n(y),
  rx: n(rx),
  ry: n(ry),
  colour,
  alpha,
});
const oval = (x, y, rx, ry, fill, alpha = 1) => ({
  t: 'ellipse',
  x: n(x),
  y: n(y),
  rx: n(rx),
  ry: n(ry),
  fill,
  alpha,
});

/** The colours of a cloud: lit on top, a body tone, a cooler shade underneath (the scene tints them: grey in rain, dark at night). */
const CLOUD = { lit: '#ffffff', body: '#e9eff3', shade: '#c7d2db', under: '#b9c6d1' };

/**
 * A cumulus: a flat, slightly wavy base under a heap of lobes of different sizes (the biggest in the middle), each lit on its
 * upper right and cooler where it is overlapped, so the top is lumpy and no two clouds are one shape. Lobes are opaque (the
 * sprite fades as a whole), so no seam shows where two overlap.
 */
function cumulus(variant, width, lobes, height) {
  const rng = makeRng(131 + variant * 7);
  const half = width / 2 - 20;
  const base = 26;
  const parts = [];
  for (let i = 0; i < lobes; i++) {
    const u = (i + 0.5) / lobes; // 0 to 1 along the cloud
    const bell = Math.sin(Math.PI * u) ** 0.8;
    const r = height * (0.2 + 0.42 * bell) * rng.range(0.8, 1.2);
    parts.push({ x: lerp(-half, half, u) + rng.range(-10, 10), r, bell });
  }
  // a few small lobes high on the heap, off the line
  for (let i = 0; i < Math.round(lobes / 2); i++) {
    const host = parts[1 + Math.floor(rng.next() * (lobes - 2))];
    parts.push({
      x: host.x + rng.range(-24, 24),
      r: host.r * rng.range(0.5, 0.7),
      bell: 1,
      up: host.r * rng.range(0.5, 0.8),
    });
  }
  parts.forEach((p) => (p.y = base - p.r * 0.92 - (p.up ?? 0)));
  parts.sort((p, q) => q.y - p.y); // the lower lobes first
  const ops = [
    oval(0, base + 2, half + 22, 12, CLOUD.shade), // the cool underside, a crescent under the base
  ];
  for (const p of parts) ops.push(oval(p.x, p.y, p.r * 1.18, p.r, CLOUD.body));
  ops.push(oval(0, base - 4, half + 22, 11, CLOUD.body)); // the flat base closes the lobes
  for (const p of parts)
    ops.push(oval(p.x + p.r * 0.14, p.y - p.r * 0.26, p.r * 0.86, p.r * 0.7, CLOUD.lit));
  const left = Math.min(...parts.map((p) => p.x - p.r * 1.18), -half - 26) - 4;
  const right = Math.max(...parts.map((p) => p.x + p.r * 1.18), half + 26) + 4;
  const top = Math.min(...parts.map((p) => p.y - p.r)) - 4;
  const bottom = Math.max(base + 16, ...parts.map((p) => p.y + p.r)) + 4;
  // the picture is centred on the middle of its own box, so a sprite put at a point sits on it
  const cx = (left + right) / 2;
  const cy = (top + bottom) / 2;
  const shift = (op) => ({ ...op, x: n(op.x - cx), y: n(op.y - cy) });
  return makePicture(
    {
      x: -(right - left) / 2,
      y: -(bottom - top) / 2,
      width: right - left,
      height: bottom - top,
      resolution: 0.7,
    },
    ops.map(shift),
  );
}

/** A small fair-weather puff of three or four lobes. */
const puff = (variant) => cumulus(40 + variant, 230, 4, 70);

/** A stratus: a long low bank of two or three flat layers, lit on its upper edge. */
function stratus(variant) {
  const rng = makeRng(231 + variant);
  const ops = [];
  for (let i = 0; i < 3; i++) {
    const w = 330 - i * 50 + rng.range(-20, 20);
    const x = rng.range(-50, 50);
    const y = 4 + i * 11;
    ops.push(
      oval(x, y + 3, w, 11, CLOUD.shade),
      oval(x, y, w, 11, CLOUD.body),
      oval(x + 12, y - 4, w * 0.9, 5, CLOUD.lit),
    );
  }
  return centred(760, 70, 0.6, ops);
}

/** A cirrus: a few thin tapered wisps, high and pale, drawn as fine curved shapes. */
function cirrus(variant) {
  const rng = makeRng(331 + variant);
  const ops = [];
  for (let i = 0; i < 6; i++) {
    const x0 = -250 + rng.range(-30, 60) + i * 14;
    const len = rng.range(220, 420);
    const y0 = -30 + i * 11 + rng.range(-6, 6);
    const x1 = x0 + len;
    const y1 = y0 - rng.range(8, 26);
    const bend = rng.range(-14, 14);
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2 + bend;
    const t = rng.range(2.5, 5);
    ops.push({
      t: 'path',
      d: `M${n(x0)} ${n(y0)} Q${n(mx)} ${n(my - t)} ${n(x1)} ${n(y1)} Q${n(mx)} ${n(my + t)} ${n(x0)} ${n(y0)}Z`,
      fill: CLOUD.lit,
      alpha: rng.range(0.55, 0.85),
    });
  }
  return centred(760, 130, 0.6, ops);
}

/** The kinds of cloud, by number: two cumulus, a puff, a stratus, a cirrus, a great cumulus. */
export function cloudPicture(kind = 0) {
  switch (kind % 6) {
    case 0:
      return cumulus(0, 420, 7, 120);
    case 1:
      return cumulus(1, 480, 8, 128);
    case 2:
      return puff(0);
    case 3:
      return stratus(0);
    case 4:
      return cirrus(0);
    default:
      return cumulus(5, 560, 9, 150);
  }
}

/** A long bank of fog, wider than the design so it can drift sideways without showing an end. */
export function fogPicture(seed = 132) {
  const rng = makeRng(seed);
  const ops = [];
  for (let i = 0; i < 20; i++) {
    ops.push(
      glow(
        -1300 + i * 136 + rng.range(-40, 40),
        rng.range(-18, 18),
        rng.range(200, 320),
        rng.range(40, 70),
        '#e3eaed',
        rng.range(0.5, 0.78),
      ),
    );
  }
  return centred(2900, 180, 0.3, ops);
}

/** A raindrop as a thin streak, falling straight down (the scene turns it with the wind). */
export const rainPicture = () =>
  centred(6, 24, 1, [
    { t: 'path', d: 'M 0 -10 L 0 10', stroke: '#dce6ee', width: 1.4, cap: 'round' },
  ]);

/** A snowflake: a small soft white dot. */
export const flakePicture = () =>
  centred(8, 8, 2, [glow(0, 0, 4, 4, '#fbfbf7', 1), oval(0, 0, 1.8, 1.8, '#fbfbf7')]);

/** The colours of the leaves that fall: the four of the autumn (as the leaves lying on the banks). */
export const LEAF_COLOURS = ['#d9a23c', '#c2692f', '#b4552e', '#e0b44a'];
/** The three leaves that fall: the maple's five lobes, a pointed oval leaf and the ginkgo's fan, the trees' own outlines. */
export const FALLING_LEAVES = ['sugar', 'oval', 'fan'];
/**
 * The length of a falling leaf's blade in the units of its picture. A sprite takes the picture at its raster size (2 a unit) and
 * the scene scales it between 0.8 and 1.5, so a blade is 18 to 33 units long on the screen.
 */
const LEAF_SIZE = 11;

/** The ends of a leaf's veins: the tips of the maple's lobes, side veins and the tip of the oval leaf, spokes of the fan. */
function veins(kind, points, base) {
  const toward = ([x, y], k) => [base[0] + (x - base[0]) * k, base[1] + (y - base[1]) * k];
  if (kind === 'sugar') return [0, 1, 2, 3, 4].map((i) => [base, toward(points[2 + 4 * i], 0.82)]);
  if (kind === 'fan') return [2, 4, 6, 8, 10].map((i) => [base, toward(points[i], 0.82)]);
  const tip = points.reduce((a, b) => (b[1] < a[1] ? b : a));
  const rib = (k) => [base[0], base[1] + (tip[1] - base[1]) * k];
  const half = Math.max(...points.map((p) => p[0]));
  const sides = [0.25, 0.45, 0.65].flatMap((k) =>
    [-1, 1].map((side) => [rib(k), [side * half * (0.85 - k / 2), rib(k + 0.18)[1]]]),
  );
  return [[base, rib(0.88)], ...sides];
}

/**
 * A falling leaf (the owner, 2026-12-28: "do not look like leaves"): the blade in an autumn colour with its stalk and its veins,
 * turned by the scene as it falls.
 * @param {string} colour
 * @param {'sugar'|'oval'|'fan'} kind  one of `FALLING_LEAVES`
 */
export function leafPicture(colour, kind = 'sugar') {
  const outline = leafOutline(kind);
  const points = outline.map(([x, y]) => [x * LEAF_SIZE, y * LEAF_SIZE]);
  const base = [0, Math.max(...points.map((p) => p[1]))];
  const dark = darker(colour, 0.45);
  const line = ([a, b], width) => ({
    t: 'path',
    d: `M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}`,
    stroke: dark,
    width,
    cap: 'round',
  });
  return centred(15, 19, 2, [
    line([base, [0.8, base[1] + 2.8]], 0.8),
    { t: 'path', d: leafPath(outline, 0, 0, LEAF_SIZE, 0), fill: colour },
    ...veins(kind, points, base).map((v) => line(v, 0.45)),
  ]);
}

/** The colours of the petals that fall: the dogwood's, white and pink. */
export const PETAL_COLOURS = ['#f7f3ea', '#f0b3c3', '#f6dde4'];
/** A petal: a small pale oval. */
export const petalPicture = (colour) => centred(7, 5, 2, [oval(0, 0, 3.2, 1.9, colour)]);

/**
 * A ring on the water: a thin ellipse, scaled as it spreads (its alpha fades with its age). `width` is its line: a thrown
 * stone's rings are made small, so theirs is heavier.
 */
export const ringPicture = (width = 1.5) =>
  centred(64, 16, 2, [{ t: 'ellipse', x: 0, y: 0, rx: 30, ry: 6.4, stroke: '#eef5f6', width }]);

/** How many pictures the thrown stone has, one for each step of a turn. */
export const STONE_FRAMES = 8;

/** How far the stone's edge is from its middle, going round it: no river stone is a true oval. */
const STONE_EDGE = [15.5, 14, 13, 14.5, 16, 14, 11.5, 13, 14.5, 12.5];

/** Its speckles: the angle round the stone, the distance from the middle, the size and the colour. */
const SPECKLES = [
  [0.6, 8, 1.5, '#d6d0c0'],
  [1.5, 4, 1.2, '#45413a'],
  [2.3, 10, 1, '#45413a'],
  [3.4, 6, 2, '#c4beae'],
  [4.3, 10, 1.2, '#38352f'],
  [5.4, 7, 0.9, '#e2ddce'],
];

/**
 * The flat stone that is skipped (`game/pebble.js`), `frame` steps into a turn: seen at a slant, with a thick dark edge and a
 * mottled face. The stone turns under a light that stays at the upper left.
 */
export function pebblePicture(frame = 0) {
  const turn = (frame / STONE_FRAMES) * Math.PI * 2;
  const at = (angle, r) => [n(Math.cos(angle + turn) * r), n(Math.sin(angle + turn) * r * 0.52)];
  const edge = STONE_EDGE.map((r, i) => at((i / STONE_EDGE.length) * Math.PI * 2, r));
  // a smooth closed line round the edge, `down` units lower
  const round = (down) => {
    const mid = (a, b) => [n((a[0] + b[0]) / 2), n((a[1] + b[1]) / 2 + down)];
    const from = mid(edge.at(-1), edge[0]);
    const curves = edge.map((p, i) => {
      const to = mid(p, edge[(i + 1) % edge.length]);
      return `Q ${p[0]} ${n(p[1] + down)} ${to[0]} ${to[1]}`;
    });
    return `M ${from[0]} ${from[1]} ${curves.join(' ')} Z`;
  };
  const vein = [at(2.7, 11), at(0.9, 3), at(5.8, 12)];
  return centred(40, 28, 3, [
    { t: 'path', d: round(3.2), fill: '#2b2925' },
    { t: 'path', d: round(1.6), fill: '#46423b' },
    { t: 'path', d: round(0), fill: gradient(-8, 8, '#aaa494', '#5d584e') },
    ...SPECKLES.map(([a, r, size, colour]) => {
      const [x, y] = at(a, r);
      return oval(x, y, size, size * 0.55, colour, 0.85);
    }),
    {
      t: 'path',
      d: `M ${vein[0]} Q ${vein[1]} ${vein[2]}`,
      stroke: '#e6e1d2',
      width: 0.8,
      alpha: 0.6,
    },
    glow(-3, -1.8, 7.5, 2.8, '#ffffff', 0.7),
    { t: 'path', d: round(0), stroke: '#35322c', width: 0.7, alpha: 0.8 },
  ]);
}

/** A drop of the splash it makes. */
export const dropPicture = () => centred(10, 10, 3, [oval(0, 0, 3.4, 3.4, '#f4fafc')]);

/** A glint of the sun (or the moon) on the water: a short bright dash with a soft end. */
export const glintPicture = () =>
  centred(40, 8, 2, [glow(0, 0, 19, 3.6, '#fff1c8', 0.9), oval(0, 0, 8, 0.9, '#fffaee')]);

/**
 * The road of light under a low sun (the owner, 2026-12-27: a sun path on the water): a soft column from the far shore to the
 * viewer, narrow at the top and wider toward the bottom, drawn once in a warm white and tinted by the scene. 480 by 380 units,
 * its middle line at x 0; the scene stretches it over the water.
 */
export const roadPicture = () => {
  const ops = [];
  for (let i = 0; i < 9; i++) {
    const d = i / 8;
    ops.push(glow(0, -160 + d * 320, 22 + 150 * d, 54, '#fff0d0', 0.85));
  }
  return centred(480, 380, 1, ops);
};

/** A bird seen from far, in three poses of its wings: raised (0), level (1) and lowered (2). */
export function birdPicture(pose) {
  const d = [
    'M -9 -6 Q -4 -7.5 0 0 Q 4 -7.5 9 -6',
    'M -9 -1 Q -4 -4 0 0 Q 4 -4 9 -1',
    'M -9 4 Q -4 0 0 0 Q 4 0 9 4',
  ][pose];
  return centred(22, 16, 2, [{ t: 'path', d, stroke: '#4d5864', width: 1.7, cap: 'round' }]);
}

/** A firefly: a small warm glow with a bright point. */
export const fireflyPicture = () =>
  centred(6.5, 6.5, 4, [glow(0, 0, 3, 3, '#d8f080', 0.7), oval(0, 0, 0.45, 0.45, '#f8fbc4')]);

/**
 * The tail of a shooting star: a wedge standing on its head (at the foot of the picture), 100 units long and 3.4 wide there, that
 * grows fainter and thinner toward its end. The scene turns it along the path and stretches it to the length of the tail.
 */
export const meteorTailPicture = () =>
  makePicture({ x: -3, y: 0, width: 6, height: 100, resolution: 2 }, [
    {
      t: 'path',
      d: 'M -0.25 0 L 0.25 0 L 1.7 100 L -1.7 100 Z',
      fill: {
        y0: 0,
        y1: 100,
        stops: [
          [0, '#b9cff5', 0],
          [0.55, '#c9daf8', 0.35],
          [0.9, '#eef4ff', 0.85],
          [1, '#ffffff', 1],
        ],
      },
    },
  ]);

/** The head of a shooting star: a point of white light in a faint blue glow. */
export const meteorHeadPicture = () =>
  centred(16, 16, 3, [glow(0, 0, 8, 8, '#cfe0ff', 0.3), glow(0, 0, 2.6, 2.6, '#ffffff', 1)]);
