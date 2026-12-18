// Smooth curves and paths for the 3D meshes of every scene (DEC-146). Pure.

/**
 * A smooth function through points [x, y] (cubic, with the slopes of a Catmull-Rom spline): `f(x)` for x between the first
 * and last point, and flat outside them. Used for outlines: a fish's back and belly, an animal's top and bottom line and
 * its width, each as a function of x. Two points with the same x give a slope of 0 there.
 * @param {number[][]} points  sorted by x
 */
export function curve(points) {
  const n = points.length;
  const slope = (a, b) =>
    points[b][0] === points[a][0]
      ? 0
      : (points[b][1] - points[a][1]) / (points[b][0] - points[a][0]);
  return (x) => {
    let i = 0;
    while (i < n - 2 && x > points[i + 1][0]) i++;
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const h = x1 - x0;
    const m0 = slope(Math.max(0, i - 1), i + 1) * h;
    const m1 = slope(i, Math.min(n - 1, i + 2)) * h;
    const s = h === 0 ? 0 : Math.min(1, Math.max(0, (x - x0) / h));
    const s2 = s * s;
    const s3 = s2 * s;
    return (
      (2 * s3 - 3 * s2 + 1) * y0 + (s3 - 2 * s2 + s) * m0 + (-2 * s3 + 3 * s2) * y1 + (s3 - s2) * m1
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
