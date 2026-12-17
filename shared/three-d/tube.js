// The tube builder of the 3D animals (DEC-127, shared in DEC-146): tubes whose rings are ellipses, collected into one mesh
// whose vertices each follow two joints (`skin.js` moves them). Pure: numbers in, typed arrays out. The farm house builds
// its horse, cow, sheep and hay with it; a scene's people or animals are a list of tubes.
//
// Space of a shape: +x is forward (the nose), y is UP, z is towards the viewer.
import { add, cross, dot, scale, sub, unit } from './vec3.js';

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
        let u = sub(up, scale(way, dot(up, way)));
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
          const off = add(scale(u, ring.a * Math.cos(phi)), scale(v, ring.b * Math.sin(phi)));
          const p = add(ring.p, off);
          // A bump fades out where the tube is thin (at its ends), so it never turns a ring inside out.
          const fade = Math.min(1, Math.hypot(...off) / 7);
          row.push(bump && fade > 0 ? add(p, scale(unit(off), bump(p) * fade)) : p);
        }
        return row;
      });
      // The normals: across the grid, from the neighbours along the ring and along the path. A pole has no ring, so its
      // normal is the way of the path.
      const normals = rings.map((ring, i) => {
        const pole = ring.a < 1e-6 || ring.b < 1e-6;
        return grid[i].map((p, j) => {
          if (pole) return scale(frames[i].way, i === 0 ? -1 : 1);
          const along = sub(grid[Math.min(n - 1, i + 1)][j], grid[Math.max(0, i - 1)][j]);
          const round = sub(grid[i][(j + 1) % segments], grid[i][(j + segments - 1) % segments]);
          const nrm = unit(cross(round, along));
          // The side that points away from the axis of the tube.
          const out = sub(p, ring.p);
          return dot(nrm, out) < 0 ? scale(nrm, -1) : nrm;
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
