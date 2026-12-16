// What the 3D rock is made with (DEC-123): value noise, the light that is baked into the vertex colours, and a mesh
// that grows as pieces are added. Pure, no drawing. Lengths are "rock units": x to the right, y up from the sand,
// z toward the viewer.

export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const smooth = (lo, hi, v) => {
  const t = clamp((v - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
};
export const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

function lattice(x, y, z) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
}

/** Smooth noise in [-1, 1]. */
export function noise3(x, y, z) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  let fx = x - xi;
  let fy = y - yi;
  let fz = z - zi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  fz = fz * fz * (3 - 2 * fz);
  const a = mix(lattice(xi, yi, zi), lattice(xi + 1, yi, zi), fx);
  const b = mix(lattice(xi, yi + 1, zi), lattice(xi + 1, yi + 1, zi), fx);
  const c = mix(lattice(xi, yi, zi + 1), lattice(xi + 1, yi, zi + 1), fx);
  const d = mix(lattice(xi, yi + 1, zi + 1), lattice(xi + 1, yi + 1, zi + 1), fx);
  return mix(mix(a, b, fy), mix(c, d, fy), fz);
}

/** Where the light comes from: above, a little left and in front (the same side as for the fish). */
export const LIGHT = norm([-0.35, 0.8, 0.5]);

/** The colour a surface shows: the sun on one side, blue-grey light from the water everywhere. */
export function lit(albedo, n, shade = 1, twoSided = false) {
  let facing = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
  if (twoSided) facing = Math.abs(facing);
  const sun = clamp((facing + 0.35) / 1.35);
  return [
    clamp(albedo[0] * (sun * 0.88 + 0.46) * shade),
    clamp(albedo[1] * (sun * 0.84 + 0.53) * shade),
    clamp(albedo[2] * (sun * 0.74 + 0.58) * shade),
  ];
}

/** An array of numbers of one type that grows by doubling: plain arrays of a million numbers leave a lot of garbage. */
export class Stream {
  constructor(Type, size = 1 << 15) {
    this.Type = Type;
    this.data = new Type(size);
    this.length = 0;
  }

  /** Room for `n` more numbers. */
  room(n) {
    if (this.length + n <= this.data.length) return;
    const bigger = new this.Type(Math.max(this.data.length * 2, this.length + n));
    bigger.set(this.data.subarray(0, this.length));
    this.data = bigger;
  }

  /** The numbers so far, as an array of their own. */
  done() {
    return this.data.slice(0, this.length);
  }
}

export function createMesh() {
  return {
    positions: new Stream(Float32Array),
    colors: new Stream(Uint8Array),
    flex: new Stream(Float32Array),
    indices: new Stream(Uint32Array),
    roots: [],
    // `ground` gives the point in the rock nearest to where something wants to grow (reefPlan.js), or null.
    ground: (p) => p,
  };
}

/** Where a plant or a coral is fixed: in the rock, or null when there is no rock there. */
export function takeRoot(mesh, p) {
  const at = mesh.ground(p);
  if (at) mesh.roots.push(at);
  return at;
}

/**
 * Adds one point and gives its number. `up` is how much it faces the surface of the water, `sway` how far it moves
 * (-1 marks stone, which does not move).
 */
export function vertex(mesh, p, colour, up = 0, sway = 0, phase = 0) {
  const { positions, colors, flex } = mesh;
  positions.room(3);
  positions.data.set(p, positions.length);
  positions.length += 3;
  colors.room(4);
  const c = colors.data;
  const at = colors.length;
  c[at] = Math.round(colour[0] * 255);
  c[at + 1] = Math.round(colour[1] * 255);
  c[at + 2] = Math.round(colour[2] * 255);
  c[at + 3] = Math.round(clamp(up * 0.5 + 0.5) * 255);
  colors.length += 4;
  flex.room(2);
  flex.data[flex.length++] = sway;
  flex.data[flex.length++] = phase;
  return positions.length / 3 - 1;
}

export function triangle(mesh, a, b, c) {
  const { indices } = mesh;
  indices.room(3);
  const d = indices.data;
  d[indices.length++] = a;
  d[indices.length++] = b;
  d[indices.length++] = c;
}

export function quad(mesh, a, b, c, d) {
  triangle(mesh, a, b, c);
  triangle(mesh, a, c, d);
}

/** The arrays in the form a geometry takes. */
export function finish(mesh) {
  return {
    positions: mesh.positions.done(),
    colors: mesh.colors.done(),
    flex: mesh.flex.done(),
    indices: mesh.indices.done(),
  };
}
