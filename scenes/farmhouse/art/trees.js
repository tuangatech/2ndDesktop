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

// The fence is old wood under old paint. Its age is in the shape and the material, never in spots of dirt: posts that
// lean a little, boards that sag, paint worn along the grain down to silver wood. Nothing is broken.
const PAINT = ['#f0ebde', '#d8d0bd'];
const SIDE = '#bdb5a1';
const WOOD = ['#c8c2b3', '#b0a898'];
const GRAIN = '#8a8170';
const RAILS = [613, 639];
const BOARD = 10;

/** A sliver that is pointed at both ends: along x for a board, along y for a post. */
const sliver = (x, y, length, thick, fill, alpha, upright = false) => ({
  t: 'path',
  d: upright
    ? `M ${n(x)} ${n(y)} Q ${n(x - thick)} ${n(y + length / 2)} ${n(x)} ${n(y + length)} Q ${n(x + thick)} ${n(y + length / 2)} ${n(x)} ${n(y)} Z`
    : `M ${n(x)} ${n(y)} Q ${n(x + length / 2)} ${n(y - thick)} ${n(x + length)} ${n(y)} Q ${n(x + length / 2)} ${n(y + thick)} ${n(x)} ${n(y)} Z`,
  fill,
  alpha: n(alpha),
});

/** The white fence in front of the drive: two rails of boards nailed to a post every 96 units, grass at its foot. */
export function fencePicture(season, snowCover = 0, seed = 10) {
  const rng = makeRng(seed);
  // the wear has its own numbers, so that it does not move the posts or the grass
  const age = makeRng(seed + 1000);
  const gr = grassColours(season, snowCover);
  const snowed = (c, k) => mix(c, SNOW, snowCover * k);
  const paint = [snowed(PAINT[0], 0.5), snowed(PAINT[1], 0.4)];
  const wood = [snowed(WOOD[0], 0.3), snowed(WOOD[1], 0.25)];
  const clear = 1 - snowCover * 0.5; // snow lies over the wear
  const ops = [];

  const posts = [];
  for (let x = 20; x < W + 40; x += 96)
    posts.push({
      x: x + rng.range(-3, 3),
      lean: age.range(-1.8, 1.8),
      top: 599 + age.range(-3, 3),
    });

  for (const { x, lean, top } of posts) {
    const tx = x + lean;
    // the side away from the light, then the face with its sawn, chamfered top
    ops.push({
      t: 'path',
      d: `M ${n(tx + 6)} ${n(top + 3)} L ${n(tx + 9.5)} ${n(top + 5)} L ${n(x + 9.5)} 670 L ${n(x + 6)} 670 Z`,
      fill: snowed(SIDE, 0.3),
    });
    ops.push({
      t: 'path',
      d: `M ${n(tx - 6.5)} ${n(top + 3.5)} L ${n(tx - 1)} ${n(top)} L ${n(tx + 6.5)} ${n(top + 3)} L ${n(x + 6.5)} 670 L ${n(x - 6.5)} 670 Z`,
      fill: gradient(598, 670, paint[0], paint[1]),
    });
    // the end grain has lost its paint first
    ops.push({
      t: 'path',
      d: `M ${n(tx - 6.5)} ${n(top + 3.5)} L ${n(tx - 1)} ${n(top)} L ${n(tx + 6.5)} ${n(top + 3)} L ${n(tx + 6.5)} ${n(top + 5)} L ${n(tx - 6.5)} ${n(top + 5.5)} Z`,
      fill: wood[0],
      alpha: n(0.9 * clear),
    });
    if (age.next() < 0.55)
      ops.push(
        sliver(tx + age.range(-2.5, 2.5), top + 3, age.range(10, 20), 1, GRAIN, 0.5 * clear, true),
      );
    // near the ground the paint has worn thin, in long streaks up the grain
    ops.push({
      t: 'rect',
      x: n(x - 6.5),
      y: 646,
      w: 13,
      h: 24,
      fill: {
        y0: 646,
        y1: 668,
        stops: [
          [0, wood[1], 0],
          [1, wood[1], n(0.8 * clear)],
        ],
      },
    });
    for (const dx of [-3.8, 0.4, 4]) {
      const length = age.range(12, 30);
      ops.push(
        sliver(
          x + dx + age.range(-0.8, 0.8),
          669 - length,
          length,
          1.3,
          wood[1],
          0.7 * clear,
          true,
        ),
      );
    }
    if (age.next() < 0.5)
      ops.push(
        sliver(
          x + age.range(-4, 4),
          age.range(626, 634),
          age.range(8, 18),
          1,
          wood[1],
          0.6 * clear,
          true,
        ),
      );
    // each board throws a thin shadow on the post
    for (const y of RAILS)
      ops.push({
        t: 'rect',
        x: n(x - 6.5),
        y: y + BOARD,
        w: 16,
        h: 3.5,
        fill: '#5d5749',
        alpha: 0.18,
      });
  }

  // the boards, from post to post, nailed to the field side
  // the last post stands past the right end of the design, so the last board ends further out still
  const ends = [-12, ...posts.map((p) => p.x + p.lean * 0.5), W + 48];
  for (const y of RAILS) {
    for (let i = 0; i + 1 < ends.length; i++) {
      const x0 = ends[i] + 0.6;
      const x1 = ends[i + 1] - 0.6;
      const slipped = age.next() < 0.09;
      const y0 = y + age.range(-1.2, 1.2);
      const y1 = y + age.range(-1.2, 1.2) + (slipped ? 3.2 : 0);
      const sag = age.range(0.2, 2);
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2 + sag * 2;
      const topAt = (t) => (1 - t) ** 2 * y0 + 2 * t * (1 - t) * cy + t ** 2 * y1;
      const along = (dy) =>
        `M ${n(x0)} ${n(y0 + dy)} Q ${n(cx)} ${n(cy + dy)} ${n(x1)} ${n(y1 + dy)}`;
      const shape = `${along(0)} L ${n(x1)} ${n(y1 + BOARD)} Q ${n(cx)} ${n(cy + BOARD)} ${n(x0)} ${n(y0 + BOARD)} Z`;

      const look = age.next();
      const bare = look < 0.08; // hardly any paint left
      const dull = !bare && look < 0.3; // paint gone thin and grey
      const tone = dull ? paint.map((c, k) => mix(c, wood[k], 0.45)) : bare ? wood : paint;
      ops.push({ t: 'path', d: shape, fill: gradient(y, y + BOARD + 2, tone[0], tone[1]) });
      ops.push({
        t: 'path',
        d: along(0.6),
        stroke: snowed('#fbf8ee', 0.5),
        width: 1,
        alpha: bare ? 0.35 : 0.9,
      });
      ops.push({
        t: 'path',
        d: along(BOARD - 0.7),
        stroke: GRAIN,
        width: 1.3,
        alpha: n(0.45 * clear),
      });

      const place = (dy, length) => {
        const t = age.range(0.06, 0.94 - length / (x1 - x0));
        return [x0 + (x1 - x0) * t, topAt(t + length / (x1 - x0) / 2) + dy];
      };
      if (bare) {
        for (const dy of [2.8, 5.2, 7.4]) {
          const length = age.range(30, 70);
          ops.push(sliver(...place(dy, length), length, 0.8, GRAIN, 0.6 * clear));
        }
        // what is left of the old paint
        for (let k = 0; k < 3; k++) {
          const length = age.range(16, 36);
          ops.push(
            sliver(...place(age.range(2, 8), length), length, age.range(1, 1.8), paint[0], 0.7),
          );
        }
      } else {
        // the grain comes through where the weather hits: most along the two edges
        for (let k = age.int(1, dull ? 4 : 3); k > 0; k--) {
          const length = age.range(12, 40);
          const dy = [2, 7.6, 5][age.int(0, 2)];
          ops.push(
            sliver(
              ...place(dy, length),
              length,
              age.range(0.9, 2),
              wood[1],
              age.range(0.55, 0.85) * clear,
            ),
          );
        }
      }
      if (i + 2 < ends.length)
        for (const dy of [3, 7])
          ops.push(ellipse(x1 - 3.5, y1 + dy, 0.9, 0.9, GRAIN, { alpha: n(0.75 * clear) }));
      // snow lies along the top of the board
      if (snowCover > 0.15)
        ops.push({ t: 'path', d: along(0), stroke: SNOW, width: n(3.5 * snowCover), cap: 'round' });
    }
  }
  if (snowCover > 0.15)
    for (const { x, lean, top } of posts)
      ops.push({
        t: 'path',
        d: `M ${n(x + lean - 7)} ${n(top + 4.5)} Q ${n(x + lean - 2)} ${n(top - 5 * snowCover)} ${n(x + lean + 9.5)} ${n(top + 4.5)} Q ${n(x + lean + 1)} ${n(top + 3)} ${n(x + lean - 7)} ${n(top + 4.5)} Z`,
        fill: SNOW,
      });

  const tuft = (x, h) => ({
    t: 'path',
    d: `M ${n(x)} 672 Q ${n(x + 2)} ${n(672 - h)} ${n(x + 5)} 672 Z`,
    fill: gr.tufts[rng.int(0, 2)],
  });
  for (let x = 0; x < W; x += 14) ops.push(tuft(x, rng.range(8, 16)));
  // nobody mows right up to a post
  for (const { x } of posts)
    for (const dx of [-11, -7, -3, 5, 9])
      ops.push(tuft(x + dx + age.range(-1.5, 1.5), age.range(8, 20) * (1 - snowCover * 0.4)));
  return makePicture({ y: 590, height: 90, resolution: 1.5 }, ops);
}
