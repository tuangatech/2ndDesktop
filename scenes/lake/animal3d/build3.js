// What a shape of the lake's animals is made of: smooth tubes, each vertex with its own colour and the two joints it follows
// (the tube builder of `shared/three-d/tube.js`, with a colour for every vertex and rounded ends). A shape is built once,
// at rest, and `skin3.js` poses it. Pure: numbers in, typed arrays out.
import { rgb01 } from '../../../shared/colour.js';
import { ellipsoidRings, resample } from '../../../shared/three-d/curve.js';
import { createBuilder } from '../../../shared/three-d/tube.js';
import { smoothstep } from '../../../shared/three-d/vec3.js';
import { norm, sub } from './math3.js';

/** A colour given as '#rrggbb' or as [r, g, b] (0 to 1). */
const colourOf = (c) => (typeof c === 'string' ? rgb01(c) : c);

/** The weights of a tube that changes from joint `a` to joint `b` between `from` and `to` along its length. */
export const between = (a, b, from, to) => (t) => [a, b, smoothstep(from, to, t)];

/** A colour that changes from `c0` to `c1` between `from` and `to` along the tube (`t`). */
export const ramp = (c0, c1, from = 0, to = 1) => {
  const a = colourOf(c0);
  const b = colourOf(c1);
  return (t) => {
    const k = smoothstep(from, to, t);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  };
};

export function createShape() {
  const b = createBuilder();
  const colours = [];
  const add = (spec, t, p) => {
    const c = typeof spec === 'function' ? spec(t, p) : spec;
    colours.push(colourOf(c));
    return colours.length - 1;
  };
  const skinOf = (spec) => (typeof spec === 'function' ? spec : () => spec);

  const shape = {
    /**
     * A tube through control rings `{p: [x, y, z], a, b}` (a centre and two radii), smooth between them, with rounded ends.
     * @param {{p: number[], a: number, b?: number}[]} controls
     * @param {object} options
     * @param {number[]|((t: number, p: number[]) => number[])} options.skin  [joint, joint, weight of the second]
     * @param {string|number[]|((t: number, p: number[]) => string|number[])} options.colour
     * @param {number} [options.count]  rings along it
     * @param {number} [options.segments]  vertices round each ring
     * @param {number[]} [options.up]  the axis of the `a` radius
     * @param {boolean|[boolean, boolean]} [options.caps]  round the start and the end (the default)
     * @param {(t: number, p: number[]) => number} [options.shade]  1, or less where a part is in the shadow of another
     */
    tube(
      controls,
      { skin, colour, count, segments = 10, up = [0, 1, 0], caps = true, shade = () => 1 },
    ) {
      const rings = controls.map((c) => ({ p: c.p, a: c.a, b: c.b ?? c.a }));
      const [capStart, capEnd] = Array.isArray(caps) ? caps : [caps, caps];
      if (capStart && rings[0].a > 0) {
        const first = rings[0];
        const way = norm(sub(first.p, rings[1].p));
        const r = Math.max(first.a, first.b);
        rings.unshift(
          { p: first.p.map((v, i) => v + way[i] * r * 0.38), a: first.a * 0.62, b: first.b * 0.62 },
          { p: first.p.map((v, i) => v + way[i] * r * 0.62), a: 0, b: 0 },
        );
        // the order is pole, shoulder of the cap, ring: swap the two just added
        [rings[0], rings[1]] = [rings[1], rings[0]];
      }
      if (capEnd && rings[rings.length - 1].a > 0) {
        const last = rings[rings.length - 1];
        const way = norm(sub(last.p, rings[rings.length - 2].p));
        const r = Math.max(last.a, last.b);
        rings.push(
          { p: last.p.map((v, i) => v + way[i] * r * 0.38), a: last.a * 0.62, b: last.b * 0.62 },
          { p: last.p.map((v, i) => v + way[i] * r * 0.62), a: 0, b: 0 },
        );
      }
      const n = count ?? Math.max(6, rings.length * 3);
      b.tube(resample(rings, n), {
        segments,
        up,
        skin: skinOf(skin),
        part: (t, p) => add(colour, t, p),
        shade,
      });
    },
    /**
     * An egg: an ellipsoid with the radii `r` ([x, y, z]) about `centre`, along x.
     */
    ellipsoid(centre, r, { skin, colour, count = 9, segments = 10, shade = () => 1 }) {
      b.tube(ellipsoidRings(centre, r, count), {
        segments,
        skin: skinOf(skin),
        part: (t, p) => add(colour, t, p),
        shade,
      });
    },
    /** The finished mesh, with `colour` (three numbers for every vertex). */
    build() {
      const mesh = b.build();
      const colour = new Float32Array(mesh.count * 3);
      for (let i = 0; i < mesh.count; i++) {
        const c = colours[mesh.part[i]];
        colour[i * 3] = c[0];
        colour[i * 3 + 1] = c[1];
        colour[i * 3 + 2] = c[2];
      }
      return { ...mesh, colour };
    },
  };
  return shape;
}

/** Two colours mixed: `k` 0 gives `a`, 1 gives `b` (hex strings or [r, g, b]). */
export function mixc(a, b, k) {
  const A = colourOf(a);
  const B = colourOf(b);
  const t = Math.min(1, Math.max(0, k));
  return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
}

/** A colour a little lighter or darker (`k` 1 is the same). */
export function lit(c, k) {
  const A = colourOf(c);
  return [A[0] * k, A[1] * k, A[2] * k];
}

/** A number from 0 to 1 that is the same for the same place (the speckles of a feather coat are not random). */
export function speckle(p, size = 1.6) {
  const x = Math.floor(p[0] / size);
  const y = Math.floor(p[1] / size);
  const z = Math.floor(p[2] / size);
  const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * The weights of a tube that runs through several joints: joint `joints[k]` holds fully at `t = k / (n - 1)` and the
 * weights change smoothly between neighbours.
 * @param {number[]} joints
 */
export function through(joints) {
  const n = joints.length;
  return (t) => {
    const s = Math.min(n - 1 - 1e-9, Math.max(0, t * (n - 1)));
    const k = Math.floor(s);
    return [joints[k], joints[k + 1], smoothstep(0, 1, s - k)];
  };
}
