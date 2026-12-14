// The shape of the crab and how it stands and steps (DEC-122). Pure: numbers in, typed arrays out; Crabs.js draws them.
// Body units: the shell is 1 wide. x is to the side (the way it walks), y up from the sand, z towards the viewer.
// Unlike the fish, the pose is worked out here and not in the shader: each leg has a hip, a knee and a foot, and a foot
// that is down stays where it is on the sand while the body walks over it.

export const PART = { shell: 0, leg: 1, claw: 2, stalk: 3, eye: 4 };

/** How far a foot reaches ahead of and behind its resting place; a whole cycle of steps covers 4 times this. */
export const STRIDE = 0.1;
const STEP_HEIGHT = 0.11;
export const UPPER = 0.36;
export const LOWER = 0.38;

// Front to back, one side; the other side is its mirror image.
const LEGS = [
  { hip: [0.36, 0.29, 0.15], foot: [0.7, 0.36] },
  { hip: [0.4, 0.29, 0.04], foot: [0.79, 0.14] },
  { hip: [0.4, 0.29, -0.08], foot: [0.79, -0.12] },
  { hip: [0.34, 0.29, -0.19], foot: [0.66, -0.38] },
];

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const unit = (a) => scale(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const fract = (v) => v - Math.floor(v);

/** The knee between a hip and a foot: the two bones keep their lengths and the joint points up. */
export function kneeOf(hip, foot) {
  const to = sub(foot, hip);
  const way = unit(to);
  const d = Math.min(Math.hypot(...to), UPPER + LOWER - 1e-4);
  const along = (UPPER * UPPER - LOWER * LOWER + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, UPPER * UPPER - along * along));
  const up = unit(sub([0, 1, 0], scale(way, way[1])));
  return add(add(hip, scale(way, along)), scale(up, out));
}

/**
 * The eight legs at `cycle` (one whole turn of the steps is 1; it runs backwards when the crab walks to the left).
 * `amp` is 0 standing still and 1 walking. Neighbouring legs step in turn, so four feet at least are on the sand.
 * @returns {{side: 1|-1, index: number, hip: number[], knee: number[], foot: number[], down: boolean}[]}
 */
export function legPose(cycle, amp, bob = 0) {
  const legs = [];
  for (const side of [-1, 1]) {
    LEGS.forEach((leg, index) => {
      const p = fract(cycle + ((index + (side > 0 ? 1 : 0)) % 2) * 0.5);
      const down = p < 0.5;
      // Down: it goes back under the body as fast as the body goes on. Up: it swings forward again.
      const reach = down ? 1 - 4 * p : 4 * p - 3;
      const lift = down ? 0 : Math.sin((p - 0.5) * 2 * Math.PI);
      const hip = [side * leg.hip[0], leg.hip[1] + bob, leg.hip[2]];
      const foot = [
        side * leg.foot[0] + reach * STRIDE * amp,
        lift * STEP_HEIGHT * amp,
        leg.foot[1],
      ];
      legs.push({ side, index, hip, knee: kneeOf(hip, foot), foot, down: down || amp === 0 });
    });
  }
  return legs;
}

/** A writer of vertices: it collects arrays the first time and overwrites them in place afterwards. */
function writer(target) {
  let vertex = 0;
  return {
    /** Adds a vertex: its place, its normal, where it is on its part and which part that is. */
    put(x, y, z, nx, ny, nz, u, v, part) {
      const at = vertex++;
      const k = at * 3;
      const { positions, normals } = target;
      positions[k] = x;
      positions[k + 1] = y;
      positions[k + 2] = z;
      normals[k] = nx;
      normals[k + 1] = ny;
      normals[k + 2] = nz;
      if (target.indices === null) return;
      target.uvs[at * 2] = u;
      target.uvs[at * 2 + 1] = v;
      target.parts[at] = part;
    },
    /** Joins a grid of `rows` x `cols` vertices that starts at `first` (only the first time). */
    grid(first, rows, cols) {
      if (!target.indices) return;
      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const a = first + r * cols + c;
          target.indices.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
        }
      }
    },
    next: () => vertex,
  };
}

// The cosines and sines of a ring of `sides`, and of the latitudes of a ball of `rings`: worked out once.
const tables = new Map();
function table(n, turn, from = 0) {
  const key = `${n}:${turn}`;
  let entry = tables.get(key);
  if (!entry) {
    entry = Array.from({ length: n + 1 }, (_, i) => {
      const a = from + (i / n) * turn;
      return [Math.cos(a), Math.sin(a)];
    });
    tables.set(key, entry);
  }
  return entry;
}

/** A ball or an egg shape; `below` is the radius downwards, for a shell that is flat underneath. */
function ellipsoid(out, centre, [rx, ry, rz], part, { rings = 6, sides = 10, below = ry } = {}) {
  const first = out.next();
  const lats = table(rings, Math.PI, -Math.PI / 2);
  const lons = table(sides, Math.PI * 2);
  for (let r = 0; r <= rings; r++) {
    const [cosLat, y] = lats[r];
    const down = y < 0 ? below : ry;
    for (let s = 0; s <= sides; s++) {
      const x = cosLat * lons[s][1];
      const z = cosLat * lons[s][0];
      const nx = x / rx;
      const ny = y / down;
      const nz = z / rz;
      const k = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      out.put(
        centre[0] + x * rx,
        centre[1] + y * down,
        centre[2] + z * rz,
        nx * k,
        ny * k,
        nz * k,
        s / sides,
        r / rings,
        part,
      );
    }
  }
  out.grid(first, rings + 1, sides + 1);
}

/** A tapered tube from `a` to `b`; `from` and `to` are its share of the whole limb, for the colours. */
function tube(out, a, b, radiusA, radiusB, part, from = 0, to = 1, sides = 8) {
  const way = unit(sub(b, a));
  const ref = Math.abs(way[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
  const u = unit(cross(way, ref));
  const v = cross(way, u);
  const circle = table(sides, Math.PI * 2);
  const first = out.next();
  const rings = 2;
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const cx = a[0] + (b[0] - a[0]) * t;
    const cy = a[1] + (b[1] - a[1]) * t;
    const cz = a[2] + (b[2] - a[2]) * t;
    const radius = radiusA + (radiusB - radiusA) * t;
    for (let s = 0; s <= sides; s++) {
      const [c, sn] = circle[s];
      const nx = u[0] * c + v[0] * sn;
      const ny = u[1] * c + v[1] * sn;
      const nz = u[2] * c + v[2] * sn;
      const along = from + (to - from) * t;
      out.put(
        cx + nx * radius,
        cy + ny * radius,
        cz + nz * radius,
        nx,
        ny,
        nz,
        along,
        s / sides,
        part,
      );
    }
  }
  out.grid(first, rings + 1, sides + 1);
}

/** One claw: an arm from under the shell, a hand, and two fingers; `pinch` 0 is closed, 1 open. */
function claw(out, side, bob, pinch) {
  const at = (x, y, z) => [side * x, y + bob, z];
  const elbow = at(0.57, 0.25, 0.34);
  const wrist = at(0.45, 0.18, 0.5);
  tube(out, at(0.3, 0.27, 0.22), elbow, 0.055, 0.05, PART.claw, 0, 0.3);
  ellipsoid(out, elbow, [0.054, 0.054, 0.054], PART.claw, { rings: 4, sides: 8 });
  tube(out, elbow, wrist, 0.05, 0.058, PART.claw, 0.3, 0.55);
  ellipsoid(out, at(0.33, 0.17, 0.54), [0.14, 0.092, 0.08], PART.claw, { rings: 6, sides: 10 });
  tube(out, at(0.23, 0.13, 0.55), at(0.06, 0.12, 0.56), 0.045, 0.008, PART.claw, 0.75, 1);
  tube(
    out,
    at(0.23, 0.21, 0.55),
    at(0.07, 0.15 + 0.1 * pinch, 0.56),
    0.042,
    0.008,
    PART.claw,
    0.75,
    1,
  );
}

function emit(out, cycle, amp, pinch) {
  // The body rises a little twice in a cycle of steps.
  const bob = 0.022 * amp * Math.abs(Math.sin(cycle * Math.PI * 4));
  ellipsoid(out, [0, 0.33 + bob, 0], [0.5, 0.21, 0.34], PART.shell, {
    rings: 10,
    sides: 22,
    below: 0.12,
  });
  for (const leg of legPose(cycle, amp, bob)) {
    tube(out, leg.hip, leg.knee, 0.058, 0.045, PART.leg, 0, 0.5);
    ellipsoid(out, leg.knee, [0.046, 0.046, 0.046], PART.leg, { rings: 4, sides: 8 });
    tube(out, leg.knee, leg.foot, 0.044, 0.008, PART.leg, 0.5, 1);
  }
  for (const side of [-1, 1]) {
    claw(out, side, bob, pinch);
    const root = [side * 0.12, 0.47 + bob, 0.25];
    const top = [side * 0.17, 0.62 + bob, 0.28];
    tube(out, root, top, 0.03, 0.024, PART.stalk);
    ellipsoid(out, top, [0.042, 0.046, 0.042], PART.eye, { rings: 6, sides: 8 });
  }
}

/**
 * The mesh of one crab. `pose` moves its vertices (`positions` and `normals` change in place; the rest never does).
 */
export function createCrabShape() {
  const first = { positions: [], normals: [], uvs: [], parts: [], indices: [] };
  emit(writer(first), 0, 0, 0);
  const shape = {
    positions: new Float32Array(first.positions),
    normals: new Float32Array(first.normals),
    uvs: new Float32Array(first.uvs),
    parts: new Float32Array(first.parts),
    indices: new Uint32Array(first.indices),
    pose(cycle, amp, pinch) {
      emit(
        writer({ positions: shape.positions, normals: shape.normals, indices: null }),
        cycle,
        amp,
        pinch,
      );
    },
  };
  return shape;
}
