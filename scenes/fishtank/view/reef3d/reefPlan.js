// What the two rocks of the tank look like (DEC-123). A rock is thick limbs, each from one point to another with a
// radius at both ends, that rockShape.js melts together, and what grows on them. Pure. An original composition;
// lengths are rock units. The ids of the pieces are in scenes/fishtank/CAST.md.
import { makeRng } from '../../../../shared/rng.js';
import { brain, branching, kelpStand, plant, ruffle, tubes } from './coralShape.js';
import { clamp, unit } from '../../../../shared/three-d/vec3.js';
import { createMesh, finish, release } from './mesh.js';
import { addRock } from './rockShape.js';

const limb = (a, b, ra, rb = ra) => [a, b, ra, rb];
const chain = (points) =>
  points.slice(1).map((p, i) => limb(points[i].slice(0, 3), p.slice(0, 3), points[i][3], p[3]));

// R1, the big rock: a thick mass with two openings, an arch at the sand and a window in the tower.
const MAIN_LIMBS = [
  limb([14, 8, 0], [62, 12, 6], 20, 17),
  limb([30, 16, 2], [46, 46, -6], 21, 15),
  limb([40, 38, -2], [76, 32, 2], 20, 17),
  limb([46, 46, -6], [80, 60, -8], 15, 17),
  // The arch: two legs and what they carry.
  limb([76, 10, 8], [84, 52, -4], 15, 16),
  limb([168, 8, 4], [168, 56, -4], 17, 18),
  ...chain([
    [80, 62, -8, 17],
    [112, 69, -8, 17],
    [140, 69, -8, 17],
    [168, 72, -10, 18],
    [192, 80, -10, 17],
  ]),
  // The right half, solid.
  limb([174, 12, 2], [258, 14, 4], 20, 18),
  limb([192, 18, -4], [196, 80, -10], 22, 18),
  limb([246, 18, 0], [240, 76, -8], 18, 15),
  limb([218, 16, -2], [218, 64, -8], 27, 23),
  limb([180, 46, -4], [236, 46, -4], 20),
  limb([192, 84, -10], [240, 80, -8], 16, 15),
  // The window.
  ...chain([
    [190, 92, -10, 16],
    [180, 120, -10, 12],
    [192, 147, -10, 13],
    [220, 158, -12, 17],
    [248, 144, -10, 17],
    [254, 114, -8, 17],
    [240, 80, -8, 15],
  ]),
];

// R2, a small one for a wide tank: a solid pile.
const SIDE_LIMBS = [
  limb([0, 8, 0], [62, 8, 4], 18, 15),
  limb([14, 14, -2], [32, 50, -6], 18, 13),
  limb([32, 46, -6], [58, 26, -2], 13, 15),
  limb([36, 14, 2], [40, 32, -2], 18, 14),
];

export const COLOURS = {
  blue: { base: [0.04, 0.3, 0.62], tip: [0.48, 0.72, 0.66], fork: 3, levels: 3, thick: 0.1 },
  cream: { base: [0.66, 0.74, 0.46], tip: [0.98, 0.99, 0.86], fork: 3, levels: 3, thick: 0.12 },
  green: { base: [0.17, 0.26, 0.21], tip: [0.52, 0.6, 0.4], fork: 2, levels: 3, thick: 0.13 },
  violet: { base: [0.3, 0.26, 0.48], tip: [0.82, 0.8, 0.94], fork: 3, levels: 2, thick: 0.22 },
  pink: { colour: [0.93, 0.19, 0.36], rim: [1, 0.86, 0.86] },
  brain: { colour: [0.72, 0.6, 0.38], groove: [0.32, 0.23, 0.16] },
  sky: { colour: [0.2, 0.62, 0.84], rim: [0.98, 0.52, 0.74], lobes: 3 },
  orange: { colour: [0.82, 0.3, 0.05], inside: [0.22, 0.05, 0.03] },
  // Weeds are few and dull: olive and pale.
  grass: { colour: [0.25, 0.31, 0.19], tip: [0.5, 0.54, 0.35], stems: 8 },
  amber: { colour: [0.42, 0.27, 0.16], tip: [0.72, 0.56, 0.34], stems: 8 },
  rose: { colour: [0.53, 0.42, 0.42], tip: [0.86, 0.77, 0.76], stems: 8 },
  frost: { colour: [0.5, 0.57, 0.55], tip: [0.83, 0.87, 0.84], stems: 10 },
  red: { colour: [0.33, 0.17, 0.14], tip: [0.62, 0.34, 0.25], stems: 8 },
  // The kelp of the sand: dull olive, with a brown holdfast.
  giant: { colour: [0.3, 0.3, 0.15], tip: [0.58, 0.55, 0.3], root: [0.28, 0.2, 0.13] },
};

// [builder, colours, x, height or 'top', size, solid] and the id of scenes/fishtank/CAST.md. A `solid` one is a
// body of its own, with one round shape (the corals with thick branches or a heavy head); the weeds and the thin
// tubes get shapes fitted to them (`ballsAround`). A fish goes round both, like the stone (DEC-199).
const MAIN_GROWTH = [
  [plant, 'rose', 28, 'top', 28], // W1
  [tubes, 'orange', 58, 58, 12], // S1
  [branching, 'cream', 30, 24, 40, true], // C1
  [ruffle, 'sky', 80, 'top', 17, true], // C2
  [plant, 'amber', 70, 30, 17], // W2
  [brain, 'brain', 66, 14, 15, true], // C3
  [branching, 'green', 136, 'top', 36, true], // C4
  [plant, 'frost', 162, 70, 18], // W3
  [branching, 'violet', 170, 16, 18], // C5
  [tubes, 'orange', 180, 62, 11], // S2
  [branching, 'blue', 210, 60, 48, true], // C6
  [tubes, 'orange', 184, 134, 14], // S3
  [plant, 'grass', 238, 74, 30], // W4
  [plant, 'red', 262, 46, 24], // W5
  [brain, 'brain', 216, 15, 14, true], // C7
  [ruffle, 'pink', 256, 30, 23, true], // C8
];
const SIDE_GROWTH = [
  [plant, 'grass', 34, 'top', 18], // W8
  [ruffle, 'pink', 8, 18, 10, true], // C9
  [tubes, 'orange', 26, 44, 8], // S4
  [branching, 'blue', 56, 24, 20, true], // C10
  [brain, 'brain', 36, 10, 9, true], // C11
];

// [builder, colour, x, z, size]: weeds that stand on the sand beside a rock, not in it. The foot is on the sand line
// (y 0); z is toward the viewer. A fish goes round them too (`ballsAround`).
const MAIN_SAND = [
  [kelpStand, 'giant', -14, 12, 62], // W9, at the left foot of R1
  [kelpStand, 'giant', 290, 6, 48], // W10, at the right foot of R1
];
const SIDE_SAND = [];

/** `offset` moves the noise, so the two rocks are not alike; `width` and `height` are how far a rock reaches. */
export const ROCKS = {
  main: {
    limbs: MAIN_LIMBS,
    growth: MAIN_GROWTH,
    sand: MAIN_SAND,
    offset: 1193,
    width: 282,
    height: 182,
  },
  side: {
    limbs: SIDE_LIMBS,
    growth: SIDE_GROWTH,
    sand: SIDE_SAND,
    offset: 5471,
    width: 90,
    height: 66,
  },
};

/**
 * The point in the rock where something can take root near `p`: `p` itself when it is in the stone, otherwise the
 * stone nearest to it. Null when there is none close by, so nothing ever grows in open water.
 */
export function rootAt(grid, p) {
  const q = [...p];
  for (let i = 0; i < 12; i++) {
    const d = grid.at(q[0], q[1], q[2]);
    if (d < -0.6) return q;
    const slope = unit([
      grid.at(q[0] + 2, q[1], q[2]) - grid.at(q[0] - 2, q[1], q[2]),
      grid.at(q[0], q[1] + 2, q[2]) - grid.at(q[0], q[1] - 2, q[2]),
      grid.at(q[0], q[1], q[2] + 2) - grid.at(q[0], q[1], q[2] - 2),
    ]);
    if (i === 0 && d > 14) return null;
    for (let c = 0; c < 3; c++) q[c] -= slope[c] * (d + 1.2);
  }
  return null;
}

/** The nearest point of the rock along a line, from the front or from above. */
function surfaceAt(grid, x, height) {
  if (height === 'top') {
    for (let y = grid.high[1]; y > 0; y -= 1)
      for (const z of [4, -2, -8, -12]) if (grid.at(x, y, z) < 0) return [x, y - 1, z];
    return null;
  }
  for (let z = grid.high[2]; z > grid.low[2]; z -= 1)
    if (grid.at(x, height, z) < 0) return [x, height, z - 1];
  return null;
}

/**
 * Balls round a growth that is not a body of its own (a weed, a bunch of thin tubes), fitted to the points it was built
 * with, so a fish goes round it too and does not pass through it (DEC-199). A tall or wide one gets a row of them, and
 * each is only as thick in depth (`rz`) as what is in it. Rock units.
 */
export function ballsAround(points, from, to) {
  const box = (keep) => {
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (let i = from; i < to; i += 3) {
      if (!keep(i)) continue;
      for (let c = 0; c < 3; c++) {
        low[c] = Math.min(low[c], points[i + c]);
        high[c] = Math.max(high[c], points[i + c]);
      }
    }
    return { low, high, size: high.map((v, c) => v - low[c]) };
  };
  const all = box(() => true);
  const [wide, tall] = all.size;
  const axis = tall > wide ? 1 : 0;
  const long = Math.max(wide, tall);
  const count = clamp(Math.round(long / Math.max(1, Math.min(wide, tall))), 1, 4);
  const balls = [];
  for (let k = 0; k < count; k++) {
    const start = all.low[axis] + (long * k) / count;
    const end = k === count - 1 ? Infinity : start + long / count;
    const { low, high, size } = box((i) => points[i + axis] >= start && points[i + axis] < end);
    if (low[0] === Infinity) continue;
    const [x, y, z] = low.map((v, c) => (v + high[c]) / 2);
    balls.push({ x, y, z, r: Math.max(size[0], size[1]) * 0.45, rz: size[2] / 2 });
  }
  return balls;
}

/** Balls along the limbs: what a fish has to swim round (avoid.js). Rock units, the same space as the mesh. */
function ballsOf(limbs) {
  const balls = [];
  for (const [a, b, ra, rb] of limbs) {
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.min(ra, rb)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      balls.push({
        x: a[0] + (b[0] - a[0]) * t,
        y: a[1] + (b[1] - a[1]) * t,
        z: a[2] + (b[2] - a[2]) * t,
        r: ra + (rb - ra) * t + 2,
      });
    }
  }
  return balls;
}

function build({ limbs, growth, sand, offset, width, height }, seed) {
  const rng = makeRng((seed ^ offset) >>> 0);
  const mesh = createMesh();
  const grid = addRock(mesh, limbs, offset);
  mesh.ground = (p) => rootAt(grid, p);
  const balls = ballsOf(limbs);
  for (const [builder, name, x, high, size, solid] of growth) {
    const at = surfaceAt(grid, x, high);
    if (!at) continue;
    const from = mesh.positions.length;
    builder(mesh, at, size, rng, COLOURS[name]);
    if (solid) balls.push({ x, y: at[1] + size * 0.3, z: at[2] + size * 0.2, r: size * 0.8 });
    else balls.push(...ballsAround(mesh.positions.data, from, mesh.positions.length));
  }
  // After the rest, so what grows on the stone keeps its shape.
  const shadows = [];
  for (const [builder, name, x, z, size] of sand) {
    const from = mesh.positions.length;
    builder(mesh, [x, -1, z], size, rng, COLOURS[name]);
    balls.push(...ballsAround(mesh.positions.data, from, mesh.positions.length));
    shadows.push({ x, z, r: size * 0.3 });
  }
  release(grid.values); // the grid of distances is only for placing the growth
  return { ...finish(mesh), balls, roots: mesh.roots, shadows, width, height };
}

/** The two rocks, with everything that grows on them. */
export function buildReef(seed) {
  return { main: build(ROCKS.main, seed), side: build(ROCKS.side, seed) };
}
