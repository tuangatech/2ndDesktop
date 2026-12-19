// What the 3D rock is made with (DEC-123): value noise, the light that is baked into the vertex colours, and a mesh
// that grows as pieces are added. Pure, no drawing. Lengths are "rock units": x to the right, y up from the sand,
// z toward the viewer.

import { clamp, mix, unit } from '../../../../shared/three-d/vec3.js';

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
export const LIGHT = unit([-0.35, 0.8, 0.5]);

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

/**
 * Gives the memory of typed arrays back at once. `ArrayBuffer.transfer` detaches a buffer and frees it, where a buffer
 * left to the garbage collector stays until the next collection, which can be long after the start: the reef's build
 * makes about 20 MB of such arrays and the page held 20 to 30 MB of it for minutes (DEC-164).
 */
export function release(...arrays) {
  for (const array of arrays) if (array?.buffer?.byteLength > 0) array.buffer.transfer?.(0);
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
    release(this.data);
    this.data = bigger;
  }

  /** The numbers so far, as an array of their own. */
  done() {
    return this.data.slice(0, this.length);
  }

  /** Gives the memory back; the stream is empty after it. */
  release() {
    release(this.data);
    this.data = new this.Type(0);
    this.length = 0;
  }
}

export function createMesh() {
  return {
    positions: new Stream(Float32Array),
    colors: new Stream(Uint8Array),
    flex: new Stream(Float32Array),
    // The triangles that are seen from one side only, wound so that they face outward (DEC-170): the stone, the outside of
    // a tube, a dome. `indices` has the rest, which is drawn from both sides: leaves, ribbons, the inside of a tube.
    outward: new Stream(Uint32Array),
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

export function triangle(mesh, a, b, c, indices = mesh.indices) {
  indices.room(3);
  const d = indices.data;
  d[indices.length++] = a;
  d[indices.length++] = b;
  d[indices.length++] = c;
}

/** Two triangles with the diagonal a to c; `into` is `mesh.outward` for a square that faces out of its solid. */
export function quad(mesh, a, b, c, d, into = mesh.indices) {
  triangle(mesh, a, b, c, into);
  triangle(mesh, a, c, d, into);
}

/** The arrays in the form a geometry takes. */
export function finish(mesh) {
  // 16 bits are enough for a mesh of under 65536 points, and half the size on the card (DEC-164).
  const small = mesh.positions.length / 3 <= 65536;
  // The camera never moves and looks straight on, so what faces away from it in a solid (the stone, the outside of a tube,
  // a dome) is hidden by the front of it and is left out (DEC-170: the graphics process of the Mac keeps every triangle it
  // draws, hidden ones too). A square of a plant sways a little, so one of those is left out only when it is clearly turned
  // away. The leaves, the ribbons and the throats of the sponges are seen from both sides and are all kept.
  const facing = (id) => {
    const [a, b, c] = [mesh.outward.data[id], mesh.outward.data[id + 1], mesh.outward.data[id + 2]];
    const p = mesh.positions.data;
    const ux = p[3 * b] - p[3 * a];
    const uy = p[3 * b + 1] - p[3 * a + 1];
    const uz = p[3 * b + 2] - p[3 * a + 2];
    const vx = p[3 * c] - p[3 * a];
    const vy = p[3 * c + 1] - p[3 * a + 1];
    const vz = p[3 * c + 2] - p[3 * a + 2];
    const length = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    const sways = [a, b, c].some((i) => mesh.flex.data[2 * i] > 0);
    return ux * vy - uy * vx > -(sways ? 0.2 : 0) * length;
  };
  const kept = [];
  for (let i = 0; i < mesh.outward.length; i += 3) if (facing(i)) kept.push(i);
  const outward = kept.length * 3;
  const both = mesh.indices.length;
  const all = new Uint32Array(outward + both);
  kept.forEach((i, n) => all.set(mesh.outward.data.subarray(i, i + 3), 3 * n));
  all.set(mesh.indices.data.subarray(0, both), outward);
  const done = {
    outward,
    positions: mesh.positions.done(),
    colors: mesh.colors.done(),
    flex: mesh.flex.done(),
    indices: small ? Uint16Array.from(all) : all,
  };
  for (const stream of [mesh.positions, mesh.colors, mesh.flex, mesh.indices, mesh.outward])
    stream.release();
  return done;
}
