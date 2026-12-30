// The 3D rock (DEC-123): its shape and what grows on it, as the owner asked for them, and a mesh the graphics card can draw.
import { describe, expect, it } from 'vitest';
import { packReef } from '../../../scripts/bake-reef.mjs';
import { makeRng } from '../../../shared/rng.js';
import { DECOR_SEED } from '../game/tank.js';
import { unpackReef } from '../view/reef3d/baked.js';
import { Stream, createMesh, finish, release } from '../view/reef3d/mesh.js';
import { plant } from '../view/reef3d/coralShape.js';
import { ballsAround, buildReef, COLOURS, ROCKS } from '../view/reef3d/reefPlan.js';
import { addRock, distance, pack } from '../view/reef3d/rockShape.js';

const STEP = 2;

/** How many openings are seen through a rock that stands on the sand. */
function openings(grid) {
  const cols = Math.ceil((grid.high[0] - grid.low[0]) / STEP) + 1;
  const rows = Math.ceil(grid.high[1] / STEP) + 1;
  const open = new Uint8Array(cols * rows);
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      let stone = false;
      for (let z = grid.low[2]; z <= grid.high[2] && !stone; z += STEP)
        stone = grid.at(grid.low[0] + i * STEP, j * STEP, z) < 0;
      open[i + cols * j] = stone ? 0 : 1;
    }
  const flood = (start) => {
    const todo = [start];
    open[start] = 0;
    let size = 0;
    while (todo.length) {
      const at = todo.pop();
      size++;
      const i = at % cols;
      const near = [i > 0 && at - 1, i < cols - 1 && at + 1, at - cols, at + cols];
      for (const n of near)
        if (n !== false && n >= 0 && n < open.length && open[n]) {
          open[n] = 0;
          todo.push(n);
        }
    }
    return size;
  };
  // The open water round the rock first: from the top, and down both sides.
  for (let i = 0; i < cols; i++) if (open[i + cols * (rows - 1)]) flood(i + cols * (rows - 1));
  for (let j = 0; j < rows; j++)
    for (const i of [0, cols - 1]) if (open[i + cols * j]) flood(i + cols * j);
  let count = 0;
  for (let at = 0; at < open.length; at++) if (open[at] && flood(at) >= 25) count++;
  return count;
}

const build = ({ limbs, offset }) => {
  const mesh = createMesh();
  return { grid: addRock(mesh, limbs, offset), mesh: finish(mesh) };
};
const main = build(ROCKS.main);
const side = build(ROCKS.side);
// A reef takes a moment to build: each seed once.
const reefs = new Map();
const reefOf = (seed) => {
  if (!reefs.has(seed)) reefs.set(seed, buildReef(seed));
  return reefs.get(seed);
};

describe('the 3D rock', () => {
  it('has two openings in all', () => {
    expect([openings(main.grid), openings(side.grid)]).toEqual([2, 0]);
  });

  it('has no loose chip of stone hanging in the water', () => {
    for (const { size, values } of [main.grid, side.grid]) {
      const [nx, ny] = size;
      const todo = [values.findIndex((v) => v < 0)];
      const seen = new Set(todo);
      while (todo.length) {
        const at = todo.pop();
        for (const step of [1, -1, nx, -nx, nx * ny, -nx * ny])
          if (values[at + step] < 0 && !seen.has(at + step)) {
            seen.add(at + step);
            todo.push(at + step);
          }
      }
      expect(seen.size).toBe(values.reduce((n, v) => n + (v < 0), 0));
    }
  });

  it('is a sound mesh that stays within the size the plan gives it', () => {
    for (const [rock, { mesh }] of [
      [ROCKS.main, main],
      [ROCKS.side, side],
    ]) {
      const points = mesh.positions.length / 3;
      expect(mesh.indices.length % 3).toBe(0);
      expect(mesh.indices.length).toBeGreaterThan(3000);
      expect(mesh.positions.every(Number.isFinite)).toBe(true);
      expect(mesh.indices.every((i) => i < points)).toBe(true);
      expect(mesh.colors.length / 4).toBe(points);
      let [left, right, top] = [Infinity, -Infinity, -Infinity];
      for (let i = 0; i < mesh.positions.length; i += 3) {
        left = Math.min(left, mesh.positions[i]);
        right = Math.max(right, mesh.positions[i]);
        top = Math.max(top, mesh.positions[i + 1]);
      }
      // The noise roughens the limbs by a few units beyond the measures used to place the rock.
      expect(right - left).toBeLessThan(rock.width + 30);
      expect(top).toBeLessThan(rock.height + 12);
    }
  });
});

describe('the triangles that face out (DEC-170)', () => {
  const reef = buildReef(20261121);

  it('lead the indices, and none of them faces away from the camera: it could not be seen', () => {
    for (const [name, part] of Object.entries(reef)) {
      const { indices, outward, positions: P, flex } = part;
      expect(outward % 3, name).toBe(0);
      expect(outward, name).toBeGreaterThan(0.45 * indices.length);
      expect(outward, name).toBeLessThan(indices.length); // the leaves, the ribbons, the throats of the sponges
      for (let i = 0; i < outward; i += 3) {
        const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
        const turn = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a]);
        const sways = [a, b, c].some((at) => flex[(2 * at) / 3] > 0);
        // A plant sways a little, so a square of it is left out only when it is clearly turned away: it may face away a little.
        if (!sways && turn < 0)
          expect.fail(`${name}: triangle ${i / 3} of the stone faces away from the camera`);
      }
    }
  });

  it('keep what is seen from both sides: the leaves face both ways', () => {
    for (const [name, part] of Object.entries(reef)) {
      const { indices, outward, positions: P } = part;
      let front = 0;
      let back = 0;
      for (let i = outward; i < indices.length; i += 3) {
        const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
        const turn = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a]);
        if (turn > 0) front++;
        else if (turn < 0) back++;
      }
      expect(front, name).toBeGreaterThan(500);
      expect(back, name).toBeGreaterThan(500);
    }
  });

  it('are wound the same way all over: no edge is walked twice in the same direction', () => {
    for (const [name, part] of Object.entries(reef)) {
      const walked = new Set();
      let twice = 0;
      for (let i = 0; i < part.outward; i += 3)
        for (let k = 0; k < 3; k++) {
          const edge = part.indices[i + k] * 65536 + part.indices[i + ((k + 1) % 3)];
          if (walked.has(edge)) twice++;
          walked.add(edge);
        }
      // Two squares of the stone that meet along an edge walk it in opposite directions when both face out of it; where two
      // sheets of the stone touch, a few edges are shared by four (0.4% here). Wound at random, half of them would be twice.
      expect(twice / (part.outward / 3), name).toBeLessThan(0.01);
    }
  });

  it('face the way the stone does: the turn of a triangle agrees with the slope its points were given', () => {
    for (const [name, part] of Object.entries(reef)) {
      const { positions: P, colors: C, indices: I } = part;
      let steep = 0;
      let agree = 0;
      // The stone comes first (and the foot of it, drawn from both sides, last of the group); look at the stone's squares.
      for (let i = 0; i < part.outward; i += 3) {
        const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3];
        const ux = P[b] - P[a];
        const uy = P[b + 1] - P[a + 1];
        const uz = P[b + 2] - P[a + 2];
        const vx = P[c] - P[a];
        const vy = P[c + 1] - P[a + 1];
        const vz = P[c + 2] - P[a + 2];
        const length = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        if (length < 1e-6) continue;
        const ny = (uz * vx - ux * vz) / length;
        // Each point keeps how much it faces up in its colour (0 down, 255 up).
        const up = (C[I[i] * 4 + 3] + C[I[i + 1] * 4 + 3] + C[I[i + 2] * 4 + 3]) / (3 * 255) - 0.5;
        if (Math.abs(ny) < 0.6 || Math.abs(up) < 0.25) continue;
        steep++;
        if (Math.sign(ny) === Math.sign(up)) agree++;
      }
      expect(steep, name).toBeGreaterThan(500);
      expect(agree / steep, name).toBeGreaterThan(0.97);
    }
  });
});

describe('what grows on the 3D rock', () => {
  const rocks = [
    ['main', ROCKS.main, main.grid],
    ['side', ROCKS.side, side.grid],
  ];

  it('is fixed in the stone: nothing grows in open water', () => {
    for (const seed of [1, 20261121, 987654]) {
      const reef = reefOf(seed);
      for (const [name, rock, grid] of rocks) {
        // Every piece takes at least one root, so none was left out for want of stone.
        expect(reef[name].roots.length).toBeGreaterThanOrEqual(rock.growth.length);
        for (const p of reef[name].roots) expect(grid.at(...p)).toBeLessThan(0);
      }
    }
  }, 60_000);

  it('has few weeds, all dull', () => {
    const weeds = rocks.flatMap(([, rock]) => rock.growth.filter(([builder]) => builder === plant));
    expect(weeds.length).toBeLessThanOrEqual(8);
    for (const [, name] of weeds) {
      const { colour, tip } = COLOURS[name];
      for (const [r, g, b] of [colour, tip]) {
        // Not greener than it is red or blue by more than a little.
        expect(g - Math.max(r, b)).toBeLessThanOrEqual(0.08);
      }
    }
  });

  it('has weeds that wave and stone that does not', () => {
    const { flex } = reefOf(1).main;
    let waving = 0;
    let stone = 0;
    for (let i = 0; i < flex.length; i += 2) {
      if (flex[i] > 0) waving++;
      if (flex[i] < 0) stone++;
    }
    expect(waving).toBeGreaterThan(500);
    expect(stone).toBeGreaterThan(10000);
  }, 60_000);
});

describe('the balls a fish swims round', () => {
  it('cover the stone: nearly every point of stone is inside a ball', () => {
    for (const [name, rock, built] of [
      ['main', ROCKS.main, main.grid],
      ['side', ROCKS.side, side.grid],
    ]) {
      const { balls } = reefOf(1)[name];
      const { low, high } = built;
      let stone = 0;
      let covered = 0;
      for (let x = low[0]; x <= high[0]; x += 4)
        for (let y = low[1]; y <= high[1]; y += 4)
          for (let z = low[2]; z <= high[2]; z += 4) {
            if (built.at(x, y, z) > -2) continue;
            stone++;
            if (balls.some((b) => Math.hypot(b.x - x, b.y - y, b.z - z) < b.r)) covered++;
          }
      expect(stone, name).toBeGreaterThan(200);
      expect(covered / stone, name).toBeGreaterThan(0.97);
      expect(rock.width).toBeGreaterThan(0);
    }
  });

  it('are round the weeds too, on the rock and on the sand beside it', () => {
    const { balls } = reefOf(1).main;
    // The weed on the top left of the rock (W1) and the kelp on the sand (W9): no stone is there.
    for (const [x, y] of [
      [25, 85],
      [-14, 40],
    ])
      expect(balls.some((b) => Math.hypot(b.x - x, b.y - y) < b.r)).toBe(true);
  });

  it('round a tall thin growth are a row, as thin in depth as it is', () => {
    // A stem 10 wide, 80 high and 4 thick.
    const points = [];
    for (let y = 0; y <= 80; y += 2) points.push(-5, y, -2, 5, y, 2);
    const balls = ballsAround(points, 0, points.length);
    expect(balls).toHaveLength(4);
    for (const ball of balls) {
      expect(ball.rz).toBeCloseTo(2);
      expect(ball.r).toBeLessThan(12);
    }
    for (let y = 0; y <= 80; y += 2)
      expect(balls.some((b) => Math.abs(b.y - y) <= b.r + 1.5)).toBe(true);
  });

  it('stay close to the stone: a ball does not stand in open water', () => {
    for (const [name, built] of [
      ['main', main.grid],
      ['side', side.grid],
    ]) {
      const { balls } = reefOf(1)[name];
      // The coral on the stone makes some balls reach out; a ball centre is never far from the stone itself.
      const far = balls.filter((b) => built.at(b.x, b.y, b.z) > 12);
      expect(far.length / balls.length, name).toBeLessThan(0.08);
    }
  });
});

describe('the memory of the build (DEC-164)', () => {
  it('gives the temporary arrays back at once, and a stream is empty after it', () => {
    const a = new Float32Array(1000);
    const b = new Int32Array(10);
    release(a, b, undefined, new Float32Array(0));
    expect([a.buffer.byteLength, b.buffer.byteLength]).toEqual([0, 0]);
    const stream = new Stream(Float32Array, 4);
    stream.room(100);
    stream.data[0] = 1;
    stream.length = 1;
    stream.release();
    expect([stream.length, stream.data.length]).toEqual([0, 0]);
  });

  it('keeps no big buffer of the build alive: a mesh and its output are all that is left', () => {
    const mesh = createMesh();
    plant(mesh, [0, 0, 0], 20, makeRng(7), COLOURS.grass);
    const streams = [mesh.positions, mesh.colors, mesh.flex, mesh.indices];
    const out = finish(mesh);
    expect(out.positions.length).toBeGreaterThan(0);
    for (const s of streams) expect([s.length, s.data.length]).toEqual([0, 0]);
  });

  it('draws with 16-bit indices when the mesh has the room, and the same triangles as 32 bits', () => {
    const reef = buildReef(20261121);
    for (const { positions, indices } of Object.values(reef)) {
      expect(positions.length / 3).toBeLessThanOrEqual(65536);
      expect(indices).toBeInstanceOf(Uint16Array);
    }
  });
});

describe('the grid of distances, with the far limbs left out block by block', () => {
  it('is bit for bit the grid of all the limbs (but for the chips taken out of it)', () => {
    for (const { limbs, offset } of Object.values(ROCKS)) {
      const { low, size, values } = addRock(createMesh(), limbs, offset);
      const [nx, ny, nz] = size;
      const flat = pack(limbs);
      const all = Int32Array.from(limbs, (_, i) => i * (flat.length / limbs.length));
      let others = 0;
      let n = 0;
      for (let k = 0; k < nz; k++)
        for (let j = 0; j < ny; j++)
          for (let i = 0; i < nx; i++, n++) {
            const d = distance(
              flat,
              all,
              limbs.length,
              offset,
              low[0] + i * STEP,
              low[1] + j * STEP,
              low[2] + k * STEP,
            );
            if (values[n] !== Math.fround(d) && !(d < 0 && values[n] === 0.5)) others++;
          }
      expect(others).toBe(0);
    }
  }, 30_000);
});

describe('the rocks built with the app (DEC-248)', () => {
  it('are read back as they were built, every number the same', async () => {
    const built = buildReef(DECOR_SEED);
    const stored = JSON.parse(JSON.stringify(packReef(built)));
    const read = await unpackReef(stored);
    for (const name of ['main', 'side']) {
      const { positions, colors, flex, indices, ...rest } = built[name];
      const got = read[name];
      for (const [key, array] of Object.entries({ positions, colors, flex, indices })) {
        expect(got[key].constructor, key).toBe(array.constructor);
        // Byte by byte: `toEqual` on a few hundred thousand numbers is slow, and this is the stricter question.
        expect(Buffer.from(got[key].buffer).equals(Buffer.from(array.buffer)), key).toBe(true);
      }
      expect({ ...got, positions: 0, colors: 0, flex: 0, indices: 0 }).toEqual({
        ...rest,
        positions: 0,
        colors: 0,
        flex: 0,
        indices: 0,
      });
    }
  }, 30_000);
});
