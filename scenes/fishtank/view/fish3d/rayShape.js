// The stingray as a shape (DEC-121): a flat oval disc with a low hump, two eyes and a long tapering tail. Pure
// numbers, no Pixi. +x is the snout, +y up, +z its left wing; the disc is 1 long.

export const RAY_PART = { disc: 0, tail: 1, eye: 2 };

const HALF_WIDTH = 0.44;
const HUMP = 0.13;
export const TAIL_LENGTH = 0.85;

/** The edge of the disc at an angle from the snout: a little pointed in front, round behind. */
function rim(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const snout = c > 0 ? 0.04 * c ** 8 : 0;
  return [(c > 0 ? 0.5 : 0.45) * c + snout, HALF_WIDTH * s];
}

/** The height of the back at a share `r` of the way from the middle to the edge. */
const hump = (r, x) => HUMP * (1 - r * r) ** 1.4 * (1 + 0.35 * Math.max(0, x));

/** @returns {{positions: Float32Array, normals: Float32Array, uvs: Float32Array, parts: Float32Array, indices: Uint32Array}} */
export function buildRayShape() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const parts = [];
  const indices = [];
  const vertex = (p, n, uv, part) => {
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    positions.push(...p);
    normals.push(n[0] / l, n[1] / l, n[2] / l);
    uvs.push(...uv);
    parts.push(part);
  };
  const grid = (base, rows, columns) => {
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < columns; j++) {
        const a = base + i * columns + j;
        const b = base + i * columns + ((j + 1) % columns);
        indices.push(a, a + columns, b, b, a + columns, b + columns);
      }
    }
  };

  // The disc: rings from the middle of the back to the edge. uv is (share of the way out, angle).
  const rings = 16;
  const around = 48;
  const middle = -0.02;
  const point = (r, angle) => {
    const [ex, ez] = rim(angle);
    const x = middle + (ex - middle) * r;
    return [x, hump(r, x), ez * r];
  };
  for (let i = 0; i <= rings; i++) {
    const r = i / rings;
    for (let j = 0; j < around; j++) {
      const angle = (j / around) * Math.PI * 2;
      const p = point(r, angle);
      const e = 0.01;
      const out = point(Math.min(1, r + e), angle);
      const back = point(Math.max(0, r - e), angle);
      const side = point(Math.max(r, 0.05), angle + e);
      const other = point(Math.max(r, 0.05), angle - e);
      const du = [out[0] - back[0], out[1] - back[1], out[2] - back[2]];
      const dv = [side[0] - other[0], side[1] - other[1], side[2] - other[2]];
      let n = [
        dv[1] * du[2] - dv[2] * du[1],
        dv[2] * du[0] - dv[0] * du[2],
        dv[0] * du[1] - dv[1] * du[0],
      ];
      if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
      vertex(p, i === 0 ? [0, 1, 0] : n, [r, j / around], RAY_PART.disc);
    }
  }
  grid(0, rings, around);

  // The tail: a tube that thins to a thread. uv is (share of the way to the tip, angle).
  const sections = 24;
  const sides = 10;
  const tailBase = parts.length;
  for (let i = 0; i <= sections; i++) {
    const t = i / sections;
    const radius = 0.038 * (1 - t) ** 1.3 + 0.006;
    const x = -0.38 - TAIL_LENGTH * t;
    const y = 0.012 * t; // it starts inside the disc, so its open end does not show
    for (let j = 0; j < sides; j++) {
      const angle = (j / sides) * Math.PI * 2;
      const dy = Math.cos(angle);
      const dz = Math.sin(angle);
      vertex([x, y + dy * radius * 0.8, dz * radius], [0, dy, dz], [t, j / sides], RAY_PART.tail);
    }
  }
  grid(tailBase, sections, sides);

  // Two eyes on small mounds behind the snout.
  for (const side of [1, -1]) {
    const base = parts.length;
    const centre = [0.24, hump(0.45, 0.24) + 0.005, side * 0.11];
    const bands = 5;
    const slices = 12;
    for (let i = 0; i <= bands; i++) {
      const lat = (i / bands) * (Math.PI / 2);
      for (let j = 0; j < slices; j++) {
        const angle = (j / slices) * Math.PI * 2;
        const n = [Math.sin(lat) * Math.cos(angle), Math.cos(lat), Math.sin(lat) * Math.sin(angle)];
        const p = [centre[0] + n[0] * 0.05, centre[1] + n[1] * 0.04, centre[2] + n[2] * 0.045];
        vertex(p, n, [i / bands, j / slices], RAY_PART.eye);
      }
    }
    grid(base, bands, slices);
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    parts: new Float32Array(parts),
    indices: new Uint32Array(indices),
  };
}
