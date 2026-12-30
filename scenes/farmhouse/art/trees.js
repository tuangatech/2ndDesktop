// The trees beside the house, the field and the fence (scenes/farmhouse/DESIGN.md section 5, items 4, 7 and 9, and section 4
// for what each tree shows through the year). Pure: the day's state in, drawing operations out (draw.js). Every tree has
// its own picture so that one tree can be drawn again alone when its look has moved: `treeKey` says when.
//
// A tree is grown from the seed (treeSpecies.js says how each kind is built, treeWood.js grows the wood, treeCrown.js
// hangs what the season gives on it), so it is the same tree all year.
import { makeRng } from '../../../shared/rng.js';
import { DESIGN } from '../layout.js';
import { FOG, mix, n } from './colour.js';
import { gradient, makePicture } from './draw.js';
import { SNOW, snowy } from './palette.js';
import {
  berries,
  blossoms,
  catkins,
  clusters,
  fallen,
  foliage,
  ground,
  winterThings,
} from './treeCrown.js';
import { batch, drawWood, grow } from './treeWood.js';

const W = DESIGN.width;
const X = DESIGN.houseX - 810;

/**
 * The trees of the yard: six white birches, a cherry and a dogwood, from left to right. `species` is a key of SPECIES,
 * `layer` whether the tree stands behind the house or before it. A tree with `blossom` colours is a flowering one.
 */
export const TREES = Object.freeze([
  { id: 'birch-1', species: 'birchSilver', x: 90, base: 588, scale: 0.82, layer: 'trees-back' },
  {
    id: 'birch-2',
    species: 'birchClump',
    x: 92 + X,
    base: 590,
    scale: 0.92,
    layer: 'trees-back',
  },
  {
    id: 'birch-3',
    species: 'birchSilver',
    x: 306 + X,
    base: 600,
    scale: 1.02,
    layer: 'trees-front',
  },
  {
    id: 'cherry',
    species: 'cherry',
    x: 480 + X,
    base: 602,
    scale: 0.95,
    layer: 'trees-front',
    blossom: ['#f3c9d4', '#efb7c8', '#f8dbe2'],
  },
  {
    id: 'dogwood',
    species: 'dogwood',
    x: 1112 + X,
    base: 598,
    scale: 1.04,
    layer: 'trees-front',
    blossom: ['#f4efe4', '#ebe5d6', '#f8f4ea'],
    berry: '#c9453c',
  },
  {
    id: 'birch-4',
    species: 'birchClump',
    x: 1300 + X,
    base: 598,
    scale: 0.97,
    layer: 'trees-front',
  },
  {
    id: 'birch-5',
    species: 'birchSilver',
    x: 1388 + X,
    base: 591,
    scale: 1.02,
    layer: 'trees-back',
  },
  {
    id: 'birch-6',
    species: 'birchClump',
    x: 1532 + X,
    base: 593,
    scale: 0.88,
    layer: 'trees-back',
  },
]);

/** What a tree shows on the view's day: a flowering tree has its own dates, a birch follows the season. */
export const stateOfTree = (tree, slow) => (tree.blossom ? slow.trees[tree.species] : slow.season);

/** Where the owl can sit on a birch, as the middle of its body: on a level limb low on the tree (the one it grows). */
export function perchOn(tree) {
  const { x, base, scale } = tree;
  const [px, py] = grow(tree.species, x, base, scale, makeRng(7 + Math.round(x))).perch;
  return [px, py - 8];
}

const step = (v) => Math.round(v / 0.05);
/** The key of a tree's look: it changes when the tree needs drawing again (steps of 0.05 of each number). */
export const treeKey = (state, snowCover) =>
  [
    state.leaf,
    state.turn ?? 0,
    state.blossom ?? 0,
    state.berries ?? 0,
    state.petals ?? 0,
    snowCover,
  ]
    .map(step)
    .join('.');

/** The picture's place: as far as the kind of tree reaches, and a little under its foot for what has fallen. */
function frameOf({ x, base, scale }, { frame }) {
  return {
    x: Math.round(x - frame.half * scale),
    y: Math.round(base - frame.top * scale),
    width: Math.round(2 * frame.half * scale),
    height: Math.round((frame.top + 22) * scale),
    resolution: 1.5,
  };
}

/**
 * One tree in the state of a day.
 * @param {typeof TREES[number]} tree
 * @param {{leaf: number, turn: number, blossom?: number, berries?: number, petals?: number, grass?: number}} state
 *        what `stateOfTree` gives
 * @param {number} snowCover
 */
export function treePicture(tree, state, snowCover = 0, seed = tree.blossom ? 8 : 7) {
  const { x, base, scale: sc, species } = tree;
  const at = Math.round(x);
  const grown = grow(species, x, base, sc, makeRng(seed + at));
  const list = clusters(grown, sc, makeRng(seed + 57 + at));
  const rng = makeRng(seed + 101 + at);
  const out = batch();
  const shadow = ground(x, base, sc, state, snowCover, out, rng);
  // the snow has its own numbers, so that it does not move what is drawn after the wood
  drawWood(grown, sc, snowCover, out, rng, makeRng(seed + 631 + at));

  const { sp } = grown;
  const birch = sp.texture === 'birch';
  // one birch lags behind the next in autumn, and has let more of its leaves go
  const mood = birch ? makeRng(seed + 7 + Math.round(x * 13)).next() : 0.5;
  const lag = (mood - 0.5) * 0.7;
  // the differences between clusters and between birches come in with the first colour, not all on its first day
  const spread = Math.min(1, state.turn / 0.3);
  const colourOf = (c) => {
    const green = sp.green[Math.floor(c.pick * 997) % sp.green.length];
    const autumn = sp.autumn[Math.floor(c.pick * 7919) % sp.autumn.length];
    const turned =
      state.turn <= 0 ? 0 : Math.max(0, Math.min(1, state.turn + (c.turnBy + lag) * spread));
    const fresh = state.turn <= 0 && state.leaf < 0.95 ? 1 - state.leaf : 0;
    return snowy(
      mix(mix(green, sp.young, fresh), autumn, Math.min(1, turned * 1.15)),
      snowCover * 0.6,
    );
  };
  const thinned = birch ? 1 - mood * 0.22 * Math.max(0, Math.min(1, (state.turn - 0.5) / 0.3)) : 1;
  const amount = Math.pow(state.leaf, state.turn ? 1 : 0.6) * thinned;
  // leaf-out fills the crown early with small leaves
  const size = state.leaf < 0.6 && !state.turn ? 0.55 + state.leaf * 0.75 : 1;
  foliage(grown, list, sc, amount, size, colourOf, out, makeRng(seed + 211 + at));

  const blossom = state.blossom ?? 0;
  if (blossom > 0)
    blossoms(
      species,
      grown,
      list,
      sc,
      blossom,
      tree.blossom,
      snowCover,
      out,
      makeRng(seed + 331 + at),
    );
  if (state.leaf < 0.05 && blossom < 0.05)
    winterThings(species, grown, sc, out, makeRng(seed + 419 + at));
  if (tree.berry) berries(grown, sc, state.berries, tree.berry, out, rng);
  if (birch && !state.turn && state.leaf > 0.05 && state.leaf < 0.97)
    catkins(grown, sc, out, makeRng(seed + 523 + at));

  const down = (110 * Math.max(0, state.turn - 0.25)) / 0.75;
  if (down > 0) fallen(x, base, sc, down, sp.autumn, 6.5 * sc, out, rng);
  // petals lie under the tree while it flowers and more as they fall
  const petals = 45 * blossom + 110 * (state.petals ?? 0);
  if (tree.blossom && petals > 0) fallen(x, base, sc, petals, tree.blossom, 4.2 * sc, out, rng);

  return makePicture(frameOf(tree, sp), [...shadow, ...out.ops()]);
}

const ellipse = (x, y, rx, ry, fill, extra = {}) => ({
  t: 'ellipse',
  x: n(x),
  y: n(y),
  rx: n(rx),
  ry: n(ry),
  fill,
  ...extra,
});

/**
 * The grass colours of a day: green in the growing season, straw in winter, with snow on top.
 * @param {{grass: number}} season
 * @param {number} snowCover
 */
export function grassColours(season, snowCover = 0) {
  // Snow lies thicker on the ground than on a tree: up to nine tenths white.
  const thickSnow = (c, k) => mix(c, SNOW, Math.max(0, Math.min(1, k)) * 0.9);
  const g = Math.max(0, Math.min(1, season.grass));
  const top = mix('#b3a877', '#93a95f', g);
  const bottom = mix('#948c5c', '#5a893d', g);
  return {
    top: thickSnow(top, snowCover),
    bottom: thickSnow(bottom, snowCover),
    stripes: [
      thickSnow(mix('#b9b080', '#a4b568', g), snowCover),
      thickSnow(mix('#7d7a4c', '#4f7f37', g), snowCover),
      thickSnow(mix('#a09660', '#79974c', g), snowCover),
      thickSnow(mix('#c4bd8c', '#b9b876', g), snowCover),
    ],
    tufts: [
      thickSnow(mix('#9a9060', '#79974c', g), snowCover * 0.7),
      thickSnow(mix('#847b52', '#6a8d44', g), snowCover * 0.7),
      thickSnow(mix('#a89f6c', '#8da85a', g), snowCover * 0.7),
    ],
  };
}

export const FIELD_TOP = 664;

/** The lawn behind the house, drawn with the grass of the day. */
export function lawnGroundPicture(season, snowCover = 0, seed = 4) {
  const rng = makeRng(seed);
  const gr = grassColours(season, snowCover);
  const light = snowy(mix('#c8c58d', '#b0b46f', Math.min(1, season.grass)), snowCover);
  const ops = [
    {
      t: 'rect',
      x: 0,
      y: 540,
      w: W,
      h: 130,
      fill: gradient(540, 670, mix(gr.top, '#a3ad68', 0.5), mix(gr.bottom, '#8ea05a', 0.6)),
    },
  ];
  for (let i = 0; i < Math.round(40 * (W / 1600)); i++) {
    ops.push(
      ellipse(
        rng.range(0, W),
        rng.range(556, 650),
        rng.range(60, 240),
        rng.range(5, 14),
        [light, gr.stripes[1], gr.stripes[0]][rng.int(0, 2)],
        {
          alpha: 0.4,
        },
      ),
    );
  }
  for (let x = -40; x < W + 60; x += 46) {
    ops.push(
      ellipse(
        x + rng.range(-10, 10),
        rng.range(538, 548),
        rng.range(46, 80),
        rng.range(9, 16),
        mix(gr.top, '#a3ad68', 0.5),
      ),
    );
  }
  ops.push({
    t: 'rect',
    x: 0,
    y: 520,
    w: W,
    h: 50,
    fill: {
      y0: 520,
      y1: 570,
      stops: [
        [0, FOG, 0],
        [0.35, FOG, 0.28],
        [1, FOG, 0],
      ],
    },
  });
  return makePicture({ y: 500, height: 170, resolution: 1 }, ops);
}

/** The field in front of the fence: a gradient, long soft stripes, tufts of grass. */
export function fieldPicture(season, snowCover = 0, seed = 9) {
  const rng = makeRng(seed);
  const gr = grassColours(season, snowCover);
  const height = DESIGN.height - FIELD_TOP;
  const ops = [
    {
      t: 'rect',
      x: 0,
      y: FIELD_TOP,
      w: W,
      h: height,
      fill: gradient(FIELD_TOP, DESIGN.height, gr.top, gr.bottom),
    },
  ];
  for (let i = 0; i < Math.round(46 * (W / 1600)); i++) {
    const d = rng.next();
    ops.push(
      ellipse(
        rng.range(0, W),
        FIELD_TOP + 6 + d * 220,
        rng.range(120, 420) * (0.6 + d),
        rng.range(4, 12) * (0.5 + d),
        gr.stripes[rng.int(0, 3)],
        {
          alpha: n(rng.range(0.2, 0.42)),
        },
      ),
    );
  }
  for (let i = 0; i < Math.round(260 * (W / 1600)); i++) {
    const d = rng.next();
    const y = FIELD_TOP + 14 + d * 220;
    const x = rng.range(0, W);
    const h = rng.range(6, 12) * (0.6 + d * 1.2);
    const w = 0.6 + d;
    ops.push({
      t: 'path',
      d: `M ${n(x)} ${n(y)} Q ${n(x + 1)} ${n(y - h)} ${n(x + 5 * w)} ${n(y)} M ${n(x + 3)} ${n(y)} Q ${n(x + 6)} ${n(y - h * 0.8)} ${n(x + 9 * w)} ${n(y)} Z`,
      fill: gr.tufts[rng.int(0, 2)],
    });
  }
  return makePicture({ y: FIELD_TOP, height, resolution: 1 }, ops);
}

/** The white fence in front of the drive: two rails, a post every 96 units, tufts at its foot. */
export function fencePicture(season, snowCover = 0, seed = 10) {
  const rng = makeRng(seed);
  const gr = grassColours(season, snowCover);
  const white =
    snowCover > 0
      ? [mix('#f4f0e5', SNOW, snowCover * 0.5), mix('#d6cfbd', SNOW, snowCover * 0.4)]
      : ['#f4f0e5', '#d6cfbd'];
  const ops = [
    {
      t: 'rect',
      x: -10,
      y: 614,
      w: W + 20,
      h: 9,
      rx: 4.5,
      fill: gradient(614, 623, white[0], mix(white[1], '#d9d2c0', 0.5)),
    },
    {
      t: 'rect',
      x: -10,
      y: 640,
      w: W + 20,
      h: 9,
      rx: 4.5,
      fill: gradient(640, 649, white[0], mix(white[1], '#d9d2c0', 0.5)),
    },
  ];
  for (let x = 20; x < W + 40; x += 96) {
    const px = x + rng.range(-3, 3);
    ops.push({
      t: 'rect',
      x: n(px - 6),
      y: 598,
      w: 12,
      h: 72,
      rx: 5,
      fill: gradient(598, 670, white[0], white[1]),
    });
  }
  for (let x = 0; x < W; x += 14) {
    const h = rng.range(8, 16);
    ops.push({
      t: 'path',
      d: `M ${n(x)} 672 Q ${n(x + 2)} ${n(672 - h)} ${n(x + 5)} 672 Z`,
      fill: gr.tufts[rng.int(0, 2)],
    });
  }
  return makePicture({ y: 590, height: 90, resolution: 1 }, ops);
}
