// The tools that build an animal from curves (DEC-127): a smooth curve through a few points, a tube whose rings are ellipses,
// and a builder that collects the vertices of every tube into one mesh. Pure: numbers in, typed arrays out. The same
// tools make the horse, the cow and the sheep; each of them is a list of tubes in `animal3d/<kind>Shape.js`.
//
// Space of a shape (the animal's own, in units like the sprites): +x is the nose, y is UP (the gait of the legs is y down;
// `skeleton.js` turns one into the other), z is towards the viewer, and the origin is on the ground at the middle of the hooves.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a) => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
export const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * A smooth function through points [x, y] (cubic, with the slopes of a Catmull-Rom spline): `f(x)` for x between the first
 * and last point. Used for the outline of the body: the top and the bottom line and the width, each as a function of x.
 * @param {number[][]} points  sorted by x
 */
export function curve(points) {
  const n = points.length;
  const slope = points.map((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(n - 1, i + 1)];
    return b[0] === a[0] ? 0 : (b[1] - a[1]) / (b[0] - a[0]);
  });
  return (x) => {
    let i = 0;
    while (i < n - 2 && x > points[i + 1][0]) i++;
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const h = x1 - x0;
    const t = h === 0 ? 0 : Math.max(0, Math.min(1, (x - x0) / h));
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * y0 +
      (t3 - 2 * t2 + t) * h * slope[i] +
      (-2 * t3 + 3 * t2) * y1 +
      (t3 - t2) * h * slope[i + 1]
    );
  };
}

/**
 * Rings along a smooth path: the control rings `{p: [x, y, z], a, b}` (a centre and the two radii) are joined by a
 * Catmull-Rom spline, and `count` rings are taken at equal steps along it. Radii are interpolated the same way.
 * @returns {{p: number[], a: number, b: number}[]}
 */
export function resample(controls, count) {
  const n = controls.length;
  const at = (i) => controls[Math.max(0, Math.min(n - 1, i))];
  const out = [];
  for (let k = 0; k < count; k++) {
    const s = (k / (count - 1)) * (n - 1);
    const i = Math.min(n - 2, Math.floor(s));
    const t = s - i;
    const t2 = t * t;
    const t3 = t2 * t;
    const w0 = -0.5 * t3 + t2 - 0.5 * t;
    const w1 = 1.5 * t3 - 2.5 * t2 + 1;
    const w2 = -1.5 * t3 + 2 * t2 + 0.5 * t;
    const w3 = 0.5 * t3 - 0.5 * t2;
    const f = (get) => {
      const v = w0 * get(at(i - 1)) + w1 * get(at(i)) + w2 * get(at(i + 1)) + w3 * get(at(i + 2));
      return v;
    };
    out.push({
      p: [f((c) => c.p[0]), f((c) => c.p[1]), f((c) => c.p[2])],
      a: Math.max(
        0,
        f((c) => c.a),
      ),
      b: Math.max(
        0,
        f((c) => c.b),
      ),
    });
  }
  return out;
}

/** The rings of an ellipsoid with the radii `r`, about `centre`: pole, rings, pole, along x. */
export function ellipsoidRings(centre, r, count = 7) {
  const rings = [];
  for (let k = 0; k < count; k++) {
    const th = (k / (count - 1)) * Math.PI;
    rings.push({
      p: [centre[0] - r[0] * Math.cos(th), centre[1], centre[2]],
      a: k === 0 || k === count - 1 ? 0 : r[1] * Math.sin(th),
      b: k === 0 || k === count - 1 ? 0 : r[2] * Math.sin(th),
    });
  }
  return rings;
}

/**
 * A mesh being built. Every vertex has a place and a normal (at rest), a part (which colour the shader gives it), a shade
 * (1, or less where a part sits in the shadow of another) and the two joints it follows: `ja` and `jb` with the weight `wb`
 * of the second (`skeleton.js` moves the vertices with them).
 */
export function createBuilder() {
  const position = [];
  const normal = [];
  const part = [];
  const shade = [];
  const ja = [];
  const jb = [];
  const wb = [];
  const leg = [];
  const index = [];
  return {
    /**
     * A tube through rings. The rings are ellipses in the plane across the path: `a` is the radius along `up` (the
     * direction that is made perpendicular to the path) and `b` the radius across, along the third axis.
     * @param {{p: number[], a: number, b: number}[]} rings
     * @param {object} options
     * @param {number} options.segments  vertices round each ring
     * @param {number[]} [options.up]  the axis of the `a` radius; the default is y (up)
     * @param {(t: number, p: number[]) => [number, number, number]} options.skin  `t` is 0 to 1 along the tube; returns
     *   the first joint, the second and the weight of the second
     * @param {(t: number, p: number[]) => number} [options.part]  the part of a vertex (`t` and its place)
     * @param {(t: number, p: number[]) => number} [options.shade]
     * @param {[number, number]} [options.leg]  for the tube of a leg: where its middle is (x and z), so that the shader can tell
     *   which leg is nearer to the viewer whichever way the animal turns; the other tubes leave it out
     * @param {(p: number[]) => number} [options.bump]  how far a vertex is pushed out from the axis (or in, below 0), by
     *   its place: a lumpy surface such as the wool of the sheep (DEC-142); the normals follow the lumps
     */
    tube(
      rings,
      {
        segments,
        up = [0, 1, 0],
        skin,
        part: partAt = () => 0,
        shade: shadeAt = () => 1,
        leg: legAt = null,
        bump = null,
      },
    ) {
      const first = position.length / 3;
      const n = rings.length;
      const frames = rings.map((ring, i) => {
        const next = rings[Math.min(n - 1, i + 1)].p;
        const prev = rings[Math.max(0, i - 1)].p;
        const way = unit(sub(next, prev));
        let u = sub(up, mul(way, dot(up, way)));
        if (Math.hypot(...u) < 1e-6) u = [0, 0, 1];
        u = unit(u);
        return { way, u, v: cross(way, u) };
      });
      // Where every vertex is.
      const grid = rings.map((ring, i) => {
        const { u, v } = frames[i];
        const row = [];
        for (let j = 0; j < segments; j++) {
          const phi = (j / segments) * Math.PI * 2;
          const off = add(mul(u, ring.a * Math.cos(phi)), mul(v, ring.b * Math.sin(phi)));
          const p = add(ring.p, off);
          // A bump fades out where the tube is thin (at its ends), so it never turns a ring inside out.
          const fade = Math.min(1, Math.hypot(...off) / 7);
          row.push(bump && fade > 0 ? add(p, mul(unit(off), bump(p) * fade)) : p);
        }
        return row;
      });
      // The normals: across the grid, from the neighbours along the ring and along the path. A pole has no ring, so its
      // normal is the way of the path.
      const normals = rings.map((ring, i) => {
        const pole = ring.a < 1e-6 || ring.b < 1e-6;
        return grid[i].map((p, j) => {
          if (pole) return mul(frames[i].way, i === 0 ? -1 : 1);
          const along = sub(grid[Math.min(n - 1, i + 1)][j], grid[Math.max(0, i - 1)][j]);
          const round = sub(grid[i][(j + 1) % segments], grid[i][(j + segments - 1) % segments]);
          const nrm = unit(cross(round, along));
          // The side that points away from the axis of the tube.
          const out = sub(p, ring.p);
          return dot(nrm, out) < 0 ? mul(nrm, -1) : nrm;
        });
      });
      rings.forEach((ring, i) => {
        const t = n === 1 ? 0 : i / (n - 1);
        for (let j = 0; j < segments; j++) {
          const p = grid[i][j];
          const [a, b, w] = skin(t, p);
          position.push(p[0], p[1], p[2]);
          normal.push(...normals[i][j]);
          part.push(partAt(t, p));
          shade.push(shadeAt(t, p));
          leg.push(legAt ? legAt[0] : 0, legAt ? legAt[1] : 0, legAt ? 1 : 0);
          ja.push(a);
          jb.push(b);
          wb.push(w);
        }
      });
      for (let i = 0; i < n - 1; i++) {
        for (let j = 0; j < segments; j++) {
          const j2 = (j + 1) % segments;
          const a = first + i * segments + j;
          const b = first + i * segments + j2;
          const c = first + (i + 1) * segments + j;
          const d = first + (i + 1) * segments + j2;
          index.push(a, b, c, b, d, c);
        }
      }
    },
    /** The finished mesh. */
    build() {
      return {
        count: position.length / 3,
        position: new Float32Array(position),
        normal: new Float32Array(normal),
        part: new Float32Array(part),
        shade: new Float32Array(shade),
        ja: new Float32Array(ja),
        jb: new Float32Array(jb),
        wb: new Float32Array(wb),
        leg: new Float32Array(leg),
        index: new Uint16Array(index),
      };
    },
  };
}
