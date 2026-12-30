// A rock with openings (DEC-123): thick limbs melted into one another, roughened with noise and
// pitted, turned into a surface of triangles ("surface nets"), and coloured once, point by point. Pure, no drawing.
import { clamp, mix3, smoothstep, unit } from '../../../../shared/three-d/vec3.js';
import { LIGHT, Stream, lit, noise3, quad, release, triangle, vertex } from './mesh.js';

/** Under this height (rock units) the stone keeps its back faces. */
const FOOT = 6;
const CELL = 2.0; // rock units between two points of the grid
const BLEND = 6; // how far two limbs melt into each other

/** How many numbers a limb is, in the flat list `pack` makes. */
const LIMB = 10;

/**
 * The limbs as one flat list, for the grid's inner loop: the start, the way to the end, its length squared, the radius at the
 * start and how much it grows, and how much faster than a step the distance can change (the radius changes on the way).
 */
export function pack(limbs) {
  const flat = new Float64Array(limbs.length * LIMB);
  limbs.forEach(([a, b, ra, rb], i) => {
    const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const long = bx * bx + by * by + bz * bz || 1;
    flat.set(
      [a[0], a[1], a[2], bx, by, bz, long, ra, rb - ra, Math.sqrt(1 + (rb - ra) ** 2 / long)],
      i * LIMB,
    );
  });
  return flat;
}

/** Distance to a limb: a capsule whose radius changes from one end to the other. `o` is where it starts in `flat`. */
function toLimb(flat, o, x, y, z) {
  const bx = flat[o + 3];
  const by = flat[o + 4];
  const bz = flat[o + 5];
  const px = x - flat[o];
  const py = y - flat[o + 1];
  const pz = z - flat[o + 2];
  const t = clamp((px * bx + py * by + pz * bz) / flat[o + 6]);
  const dx = px - bx * t;
  const dy = py - by * t;
  const dz = pz - bz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (flat[o + 7] + flat[o + 8] * t);
}

/** Points on one side of a block of the grid: the limbs too far to matter are left out for the whole block at once. */
const BLOCK = 6;

/**
 * Writes into `near` the limbs that can change the distance anywhere in the block round (x, y, z), and says how many. The
 * limbs are melted in order, and one that is at least `BLEND` further than what is there already changes nothing.
 */
function nearLimbs(flat, near, x, y, z) {
  const reach = (Math.sqrt(3) * (BLOCK - 1) * CELL) / 2; // from the middle of a block to its corners
  let most = 1e3; // no point of the block is further than this from what has been melted so far
  let count = 0;
  for (let o = 0; o < flat.length; o += LIMB) {
    const e = toLimb(flat, o, x, y, z);
    const slack = flat[o + 9] * reach;
    if (e - slack >= most + BLEND + 1e-6) continue;
    near[count++] = o;
    most = Math.min(most, e + slack);
  }
  return count;
}

export function distance(flat, near, count, offset, x, y, z) {
  let d = 1e3;
  for (let i = 0; i < count; i++) {
    const e = toLimb(flat, near[i], x, y, z);
    const h = clamp(0.5 + (0.5 * (e - d)) / BLEND);
    d = e + (d - e) * h - BLEND * h * (1 - h);
  }
  // The rough surface only matters near the surface.
  if (d < 14 && d > -14) {
    const o = offset;
    d -= noise3((x + o) / 19, y / 19, z / 19) * 7 + noise3(x / 8.5, (y + o) / 8.5, z / 8.5) * 4;
    // Sharp little ledges, as old reef stone has.
    d -= (0.45 - Math.abs(noise3((x + o) / 5, y / 5, z / 5))) * 3.6;
    const pit = noise3(x / 4.6, y / 4.6, (z + o) / 4.6);
    if (pit > 0.24) d += (pit - 0.24) * 10;
  }
  // It sits unevenly in the sand. Well above it, the sand cannot win and its noise is not asked for.
  if (d > 0.5001 - y) return d;
  return Math.max(d, -(y + 3 + 3.5 * noise3((x + offset) / 11, 0.5, z / 11)));
}

/**
 * The noise breaks small chips off the rock, which would hang in the water. Everything but the largest piece is taken
 * out of the grid.
 */
function dropChips(values, nx, ny) {
  const steps = [1, -1, nx, -nx, nx * ny, -nx * ny];
  const piece = new Int32Array(values.length);
  const todo = new Int32Array(values.length);
  let count = 0;
  let largest = 0;
  let most = 0;
  for (let start = 0; start < values.length; start++) {
    if (values[start] >= 0 || piece[start]) continue;
    piece[start] = ++count;
    let top = 0;
    todo[top++] = start;
    let size = 0;
    while (top > 0) {
      const at = todo[--top];
      size++;
      for (const step of steps) {
        const next = at + step;
        if (values[next] < 0 && !piece[next]) {
          piece[next] = count;
          todo[top++] = next;
        }
      }
    }
    if (size > most) {
      most = size;
      largest = count;
    }
  }
  for (let i = 0; i < values.length; i++) if (piece[i] && piece[i] !== largest) values[i] = 0.5;
  release(piece, todo);
}

/** The grid of distances around the limbs. */
function sampleGrid(limbs, offset) {
  const low = [1e9, -6, 1e9];
  const high = [-1e9, -1e9, -1e9];
  for (const [a, b, ra, rb] of limbs) {
    const r = Math.max(ra, rb) + 10;
    for (const p of [a, b]) {
      low[0] = Math.min(low[0], p[0] - r);
      low[2] = Math.min(low[2], p[2] - r);
      high[0] = Math.max(high[0], p[0] + r);
      high[1] = Math.max(high[1], p[1] + r);
      high[2] = Math.max(high[2], p[2] + r);
    }
  }
  const size = high.map((v, i) => Math.ceil((v - low[i]) / CELL) + 1);
  const [nx, ny, nz] = size;
  const values = new Float32Array(nx * ny * nz);
  const flat = pack(limbs);
  const near = new Int32Array(limbs.length);
  const middle = (BLOCK - 1) / 2;
  for (let bk = 0; bk < nz; bk += BLOCK)
    for (let bj = 0; bj < ny; bj += BLOCK)
      for (let bi = 0; bi < nx; bi += BLOCK) {
        const count = nearLimbs(
          flat,
          near,
          low[0] + (bi + middle) * CELL,
          low[1] + (bj + middle) * CELL,
          low[2] + (bk + middle) * CELL,
        );
        for (let k = bk; k < Math.min(bk + BLOCK, nz); k++)
          for (let j = bj; j < Math.min(bj + BLOCK, ny); j++)
            for (let i = bi; i < Math.min(bi + BLOCK, nx); i++)
              values[i + nx * (j + ny * k)] = distance(
                flat,
                near,
                count,
                offset,
                low[0] + i * CELL,
                low[1] + j * CELL,
                low[2] + k * CELL,
              );
      }

  dropChips(values, nx, ny);

  /** The distance at any point, read from the grid. */
  const at = (x, y, z) => {
    const gx = clamp((x - low[0]) / CELL, 0, nx - 1.001);
    const gy = clamp((y - low[1]) / CELL, 0, ny - 1.001);
    const gz = clamp((z - low[2]) / CELL, 0, nz - 1.001);
    const i = gx | 0;
    const j = gy | 0;
    const k = gz | 0;
    const fx = gx - i;
    const fy = gy - j;
    const fz = gz - k;
    const o = i + nx * (j + ny * k);
    const s = nx * ny;
    const a = values[o] + (values[o + 1] - values[o]) * fx;
    const b = values[o + nx] + (values[o + nx + 1] - values[o + nx]) * fx;
    const c = values[o + s] + (values[o + s + 1] - values[o + s]) * fx;
    const d = values[o + s + nx] + (values[o + s + nx + 1] - values[o + s + nx]) * fx;
    const e = a + (b - a) * fy;
    return e + (c + (d - c) * fy - e) * fz;
  };
  return { low, high, size, values, at };
}

/** The colour of the rock at a point of its surface. */
function rockColour(grid, offset, p, n) {
  const [x, y, z] = p;
  const at = grid.at;
  const around = (h) =>
    at(x + h, y, z) +
    at(x - h, y, z) +
    at(x, y + h, z) +
    at(x, y - h, z) +
    at(x, y, z + h) +
    at(x, y, z - h) -
    6 * at(x, y, z);
  const ridge = clamp((around(3.4) / (3.4 * 3.4) - 0.1) * 2.2); // edges that stick out
  const open = clamp(at(x + n[0] * 8, y + n[1] * 8, z + n[2] * 8) / 8); // not down in a hole
  const near = clamp(at(x + n[0] * 3, y + n[1] * 3, z + n[2] * 3) / 3);
  const sunny = clamp(at(x + LIGHT[0] * 16, y + LIGHT[1] * 16, z + LIGHT[2] * 16) / 12);

  let c = mix3(
    [0.27, 0.19, 0.12],
    [0.55, 0.43, 0.25],
    smoothstep(-0.35, 0.45, noise3(x / 27, y / 27, (z + offset) / 27)),
  );
  const olive = smoothstep(0.0, 0.45, noise3((x + offset) / 13, y / 13, z / 13));
  c = mix3(c, [0.37, 0.35, 0.2], olive * 0.7);
  const moss = smoothstep(0.12, 0.42, noise3(x / 9, (y + offset) / 9, z / 9) + n[1] * 0.18);
  c = mix3(c, [0.22, 0.27, 0.13], moss * 0.75);
  const rust = smoothstep(0.3, 0.6, noise3((x - offset) / 19, y / 19, z / 19));
  c = mix3(c, [0.45, 0.2, 0.13], rust * 0.6);
  c = mix3(c, [0.8, 0.7, 0.47], ridge * (0.35 + 0.45 * near));
  const speck = noise3(x / 2.1, y / 2.1, z / 2.1);
  c = c.map((v) => clamp(v * (1 + speck * 0.22)));
  return lit(c, n, (0.35 + 0.65 * open) * (0.55 + 0.45 * near) * (0.72 + 0.28 * sunny));
}

/**
 * Adds the rock of these limbs to the mesh.
 * @param {ReturnType<typeof import('./mesh.js').createMesh>} mesh
 * @param {Array<[number[], number[], number, number]>} limbs
 * @param {number} offset  moves the noise, so two rocks are not alike
 * @returns {ReturnType<typeof sampleGrid>}  the grid of distances, to place things on the rock
 */
export function addRock(mesh, limbs, offset) {
  const grid = sampleGrid(limbs, offset);
  const { low, size, values } = grid;
  const [nx, ny, nz] = size;
  const step = [1, nx, nx * ny];
  const corner = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  const edges = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  // One point for every cell the surface goes through: where it is (3 numbers), which way it faces (3) and the number
  // it has in the mesh once a triangle uses it.
  const where = new Stream(Float32Array);
  const facing = new Stream(Float32Array);
  const cell = new Int32Array(values.length).fill(-1);
  let points = 0;
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const o = i + nx * (j + ny * k);
        let inside = 0;
        for (let c = 0; c < 8; c++) if (values[o + corner[c]] < 0) inside++;
        if (inside === 0 || inside === 8) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let crossings = 0;
        for (const [a, b] of edges) {
          const va = values[o + corner[a]];
          const vb = values[o + corner[b]];
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          sx += (a & 1) + ((b & 1) - (a & 1)) * t;
          sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
          crossings++;
        }
        const p = [
          low[0] + (i + sx / crossings) * CELL,
          low[1] + (j + sy / crossings) * CELL,
          low[2] + (k + sz / crossings) * CELL,
        ];
        const v = (dx, dy, dz) => values[o + dx + nx * dy + nx * ny * dz];
        const n = unit([
          v(1, 0, 0) +
            v(1, 1, 0) +
            v(1, 0, 1) +
            v(1, 1, 1) -
            v(0, 0, 0) -
            v(0, 1, 0) -
            v(0, 0, 1) -
            v(0, 1, 1),
          v(0, 1, 0) +
            v(1, 1, 0) +
            v(0, 1, 1) +
            v(1, 1, 1) -
            v(0, 0, 0) -
            v(1, 0, 0) -
            v(0, 0, 1) -
            v(1, 0, 1),
          v(0, 0, 1) +
            v(1, 0, 1) +
            v(0, 1, 1) +
            v(1, 1, 1) -
            v(0, 0, 0) -
            v(1, 0, 0) -
            v(0, 1, 0) -
            v(1, 1, 0),
        ]);
        cell[o] = points++;
        where.room(3);
        where.data.set(p, where.length);
        where.length += 3;
        facing.room(3);
        facing.data.set(n, facing.length);
        facing.length += 3;
      }

  // The point is added to the mesh the first time a triangle uses it.
  const made = new Int32Array(points).fill(-1);
  const use = (id) => {
    if (made[id] < 0) {
      const p = [where.data[3 * id], where.data[3 * id + 1], where.data[3 * id + 2]];
      const n = [facing.data[3 * id], facing.data[3 * id + 1], facing.data[3 * id + 2]];
      made[id] = vertex(mesh, p, rockColour(grid, offset, p, n), n[1], -1);
    }
    return made[id];
  };
  // A square of triangles for every edge of the grid that goes through the surface.
  for (let axis = 0; axis < 3; axis++) {
    const u = step[(axis + 1) % 3];
    const w = step[(axis + 2) % 3];
    for (let k = 1; k < nz - 1; k++)
      for (let j = 1; j < ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const o = i + nx * (j + ny * k);
          if (values[o] < 0 === values[o + step[axis]] < 0) continue;
          const ids = [cell[o - u - w], cell[o - w], cell[o], cell[o - u]];
          if (ids.some((id) => id < 0)) continue;
          // The camera never moves, so what faces away is never seen and is left out.
          const toward = ids.reduce((sum, id) => sum + facing.data[3 * id + 2], 0);
          if (toward < -1.6) continue;
          // Every square faces out of the stone, so the back of it can be left out (DEC-170, mesh.js `finish`): the order of its corners
          // gives a normal along the axis, which is outward when the point `o` is inside the stone and inward when it is not.
          // The points are made in the same order and the square is cut along the same diagonal as before: only the turn of the triangles changes.
          const [a, b, c, d] = ids.map(use);
          // The foot is cut off by the sand and open underneath: the dark inside of it has always been the line where the stone
          // meets the sand, so the squares there are all kept.
          const into =
            Math.max(...[a, b, c, d].map((id) => mesh.positions.data[3 * id + 1])) < FOOT
              ? mesh.indices
              : mesh.outward;
          if (values[o] < 0) quad(mesh, a, b, c, d, into);
          else {
            triangle(mesh, a, c, b, into); // turned over, with the same diagonal
            triangle(mesh, a, d, c, into);
          }
        }
  }
  release(cell, made);
  where.release();
  facing.release();
  return grid;
}
