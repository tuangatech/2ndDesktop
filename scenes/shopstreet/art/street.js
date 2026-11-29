// The street (pure): the sky and the autumn hills behind the roofs, the sidewalk, the one-way road with its markings,
// and the whole picture put together in layers from the back to the front. The concept is one afternoon in October, with
// a low warm sun from the upper left. `streetLayers()` gives the layers; the preview script draws them to a picture, and
// the scene will paint each layer once to a texture, as the farm house does with its forest.
import { makeRng } from '../../../shared/rng.js';
import { DESIGN, LANE, LAMPS_X, LINES, PLANTING, TREES_X } from '../layout.js';
import { darker, mix } from './colour.js';
import { ellipse, glow, gradient, line, path, poly, rect, scaleOps } from './draw.js';
import {
  CROWNS,
  bench,
  bikeRack,
  bin,
  bistroChair,
  bistroTable,
  car,
  groundLeaves,
  lamp,
  leaf,
  leafDrift,
  menuBoard,
  mumPot,
  pumpkins,
  tree,
} from './furniture.js';
import { walkers } from './people.js';
import { shopsPicture } from './shops.js';

const { ground: GROUND, curb: CURB, road: ROAD, bottom: BOTTOM } = LINES;
const W = DESIGN.width;
const NEAR = 1.2; // how much bigger the things at the curb are than the shop fronts
const FALL = ['#d9a43c', '#c9632c', '#a9482d', '#b87a35', '#e0b04a', '#8f8a43', '#c2692f'];

function skyOps() {
  const ops = [rect(0, 0, W, GROUND, gradient(0, 600, '#79acd8', '#e6eef0'))];
  ops.push(rect(0, 380, W, 240, gradient(380, 620, '#f6e8c6', '#f6e8c6', 0, 0.55)));
  ops.push(glow(300, 250, 820, 420, '#fff3d0', 0.5));
  const rng = makeRng(3);
  for (const [cx, cy, s] of [
    [640, 110, 1],
    [1380, 150, 1.3],
    [2000, 90, 0.9],
    [980, 205, 0.7],
  ]) {
    for (let i = 0; i < 7; i++)
      ops.push(
        ellipse(
          cx + (i - 3) * 38 * s + rng.range(-8, 8),
          cy + rng.range(-10, 10),
          rng.range(46, 74) * s,
          rng.range(16, 26) * s,
          '#fff6e6',
          { alpha: 0.5 },
        ),
      );
    ops.push(ellipse(cx, cy + 22 * s, 150 * s, 14 * s, '#e8e0cc', { alpha: 0.35 }));
  }
  return ops;
}

/** Autumn trees on the hills behind the roofs: two soft rows in haze, and a few dark pines. */
function hillOps() {
  const rng = makeRng(8);
  const haze = '#dfe2d6';
  const ops = [];
  const palette = [
    CROWNS.gold[1],
    CROWNS.orange[1],
    CROWNS.red[1],
    CROWNS.olive[1],
    CROWNS.gold[0],
    CROWNS.orange[0],
  ];
  const row = (y, rMin, rMax, alpha, mixHaze, step) => {
    for (let x = -30; x < W + 30; x += step) {
      const r = rng.range(rMin, rMax);
      const wave = Math.sin(x / 260) * 14 + Math.sin(x / 90) * 6;
      ops.push(
        ellipse(
          x + rng.range(-12, 12),
          y + wave - r * 0.4,
          r,
          r * 1.05,
          mix(rng.pick(palette), haze, mixHaze),
          { alpha },
        ),
      );
    }
  };
  ops.push(rect(0, 260, W, 90, gradient(260, 350, '#cfd8c6', '#cfd8c6', 0, 0.9)));
  row(302, 38, 62, 0.45, 0.62, 40);
  for (let x = 30; x < W; x += rng.range(110, 220)) {
    const h = rng.range(60, 96);
    ops.push(
      path(
        poly(
          [
            [x - 14, 322],
            [x, 322 - h],
            [x + 14, 322],
          ],
          true,
        ),
        mix('#4f6b52', haze, 0.45),
        { alpha: 0.8 },
      ),
    );
  }
  row(326, 44, 70, 0.6, 0.42, 46);
  return ops;
}

function sidewalkOps() {
  const rng = makeRng(13);
  const ops = [rect(0, GROUND, W, CURB - GROUND, gradient(GROUND, CURB, '#d7cebd', '#c3b9a6'))];
  for (let x = 40; x < W; x += 118)
    ops.push(rect(x, GROUND, 1.8, CURB - GROUND, '#6f6455', { alpha: 0.13 }));
  ops.push(rect(0, GROUND + 76, W, 1.6, '#6f6455', { alpha: 0.1 }));
  for (let i = 0; i < 220; i++)
    ops.push(
      ellipse(
        rng.range(0, W),
        rng.range(GROUND + 4, CURB - 4),
        rng.range(4, 14),
        rng.range(1.2, 3),
        rng.pick(['#fff6e6', '#8a7d6a']),
        { alpha: 0.1 },
      ),
    );
  ops.push(rect(0, GROUND, W, 56, gradient(GROUND, GROUND + 56, '#2e2a26', '#2e2a26', 0.26, 0)));
  // The curb: a lit top edge, a darker face, and the gutter.
  ops.push(rect(0, CURB - 4, W, 8, '#ebe4d4'));
  ops.push(rect(0, CURB + 4, W, ROAD - CURB - 4, gradient(CURB + 4, ROAD, '#b2a999', '#8f8678')));
  ops.push(rect(0, ROAD, W, 16, gradient(ROAD, ROAD + 16, '#4f5357', '#62676b')));
  return ops;
}

function roadOps() {
  const rng = makeRng(17);
  const top = ROAD + 16;
  const ops = [rect(0, top, W, BOTTOM - top, gradient(top, BOTTOM, '#6e7378', '#595e63'))];
  for (let i = 0; i < 40; i++)
    ops.push(
      ellipse(
        rng.range(0, W),
        rng.range(top + 10, BOTTOM - 10),
        rng.range(30, 120),
        rng.range(6, 16),
        rng.pick(['#4a4f54', '#7d8286']),
        { alpha: 0.12 },
      ),
    );
  for (let i = 0; i < 6; i++)
    ops.push(
      line(
        [
          [rng.range(0, W), rng.range(top + 20, BOTTOM - 20)],
          [rng.range(0, W), rng.range(top + 20, BOTTOM - 20)],
        ].map(([x, y], k, a) => (k ? [x * 0.1 + a[0][0] * 0.9, y] : [x, y])),
        '#3f4347',
        1.4,
        { alpha: 0.28 },
      ),
    );
  // The arrows of the one-way street, in the middle of its single lane: they point right.
  const arrow = (x, y) => {
    ops.push(
      path(
        poly(
          [
            [x, y - 8],
            [x + 96, y - 8],
            [x + 96, y - 24],
            [x + 150, y],
            [x + 96, y + 24],
            [x + 96, y + 8],
            [x, y + 8],
          ],
          true,
        ),
        '#efe6d2',
        { alpha: 0.8 },
      ),
    );
  };
  arrow(110, 1196);
  arrow(1330, 1196);
  arrow(2030, 1196);
  // A manhole and a grating.
  ops.push(
    ellipse(1180, 1262, 42, 9, '#3f4347'),
    ellipse(1180, 1260, 38, 7.4, '#555a5e'),
    ellipse(1180, 1260, 28, 5, null, { stroke: '#3f4347', width: 1.6 }),
  );
  for (let x = 330; x < 420; x += 12) ops.push(rect(x, ROAD + 18, 3, 9, '#2e3235', { alpha: 0.7 }));
  return ops;
}

/**
 * The picture, back to front. The people are drawn before the lamps and the trunks: they walk behind the planting line.
 * @returns {{id: string, ops: object[]}[]}
 */
export function streetLayers() {
  const people = walkers(LANE);
  const crowns = [];
  const trunks = [];
  const fall = [];
  const trees = [
    { x: TREES_X[0], tones: CROWNS.gold, density: 1, size: 1.1 },
    { x: TREES_X[1], tones: CROWNS.red, density: 0.95, size: 1.14 },
    { x: TREES_X[2], tones: CROWNS.orange, density: 1, size: 1.08 },
  ];
  trees.forEach((t, i) => {
    const made = tree({ ...t, base: PLANTING.tree, seed: 100 + i });
    trunks.push(...made.trunk);
    crowns.push(...made.crown);
    fall.push(
      ...leafDrift({ seed: 200 + i, x: t.x, y: PLANTING.tree, rx: 100, count: 30, palette: FALL }),
    );
    const rng = makeRng(300 + i);
    for (let k = 0; k < 10; k++)
      fall.push(
        leaf(
          t.x + rng.range(-160, 160),
          rng.range(660, 1040),
          rng.range(6, 9),
          rng.range(0, Math.PI),
          rng.pick(FALL),
          { alpha: 0.9 },
        ),
      );
  });

  // Near the viewer: the lamps and the street furniture at the curb are drawn bigger than the shop fronts.
  const lamps = LAMPS_X.flatMap((x) =>
    scaleOps(lamp(x, PLANTING.lamp, { oneWay: x === 1970 }), NEAR, x, PLANTING.lamp),
  );
  const outside = [
    ...menuBoard(940, 896),
    ...bistroChair(535, 918, 1),
    ...bistroTable(590, 914),
    ...bistroChair(645, 918, -1),
    ...bistroChair(735, 920, 1),
    ...bistroTable(790, 916),
    ...bistroChair(845, 920, -1),
    ...mumPot(394, 884),
    ...mumPot(1160, 884, 46, ['#8a6fb0', '#b9a6d4', '#d9902f'], '#c9a05c'),
    ...mumPot(1280, 884, 46, ['#8a6fb0', '#b9a6d4', '#d9902f'], '#c9a05c'),
    // Small, left of the door, so the door and the people in front of it stay clear.
    ...scaleOps(pumpkins(1538, 890), 0.85, 1538, 890),
    ...menuBoard(2110, 898, '#232825'),
  ];
  // At the curb, in front of the walking lanes, between the lamps and the trees.
  const curbside = [
    ...scaleOps(bench(760, 1064), NEAR, 760, 1064),
    ...scaleOps(bin(1570, 1060), NEAR, 1570, 1060),
    ...scaleOps(bikeRack(2170, 1062), NEAR, 2170, 1062),
  ];

  return [
    { id: 'sky', ops: skyOps() },
    { id: 'hills', ops: hillOps() },
    { id: 'shops', ops: shopsPicture() },
    { id: 'sidewalk', ops: sidewalkOps() },
    { id: 'road', ops: roadOps() },
    {
      id: 'ground-leaves',
      ops: [
        ...groundLeaves({
          seed: 41,
          x0: 0,
          x1: W,
          y0: GROUND + 14,
          y1: CURB - 6,
          count: 190,
          palette: FALL,
        }),
        ...groundLeaves({
          seed: 42,
          x0: 0,
          x1: W,
          y0: ROAD + 20,
          y1: ROAD + 110,
          count: 36,
          palette: FALL.map((c) => darker(c, 0.15)),
        }),
        ...groundLeaves({
          seed: 43,
          x0: 0,
          x1: W,
          y0: ROAD + 110,
          y1: BOTTOM - 20,
          count: 30,
          palette: FALL.map((c) => darker(c, 0.2)),
        }),
      ],
    },
    { id: 'outside', ops: outside },
    { id: 'people', ops: people.flatMap((g) => g.ops) },
    { id: 'curbside', ops: curbside },
    { id: 'lamps', ops: lamps },
    { id: 'trunks', ops: trunks },
    { id: 'cars', ops: car({ x: 780, y: 1272, dir: 1, s: 1.7, body: '#2d4057' }) },
    { id: 'crowns', ops: crowns },
    { id: 'falling-leaves', ops: fall },
  ];
}
