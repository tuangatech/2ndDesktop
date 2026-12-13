// A fish as a real 3D shape, built from the side-view curves of a profile (profiles.js). Pure numbers, no Pixi.
// Model space: +x is the nose, +y is up, +z is the near side when the fish faces right. Nose to tail tip is 1.

/** Which piece of the fish a point belongs to; the shaders bend and colour by it. */
export const PART = { body: 0, tail: 1, dorsal: 2, anal: 3, pectoral: 4, pelvic: 5, eye: 6 };

/** A smooth curve through [t, value] points (Catmull-Rom), flat outside them. */
export function curve(points) {
  const slope = (a, b) => (points[b][1] - points[a][1]) / (points[b][0] - points[a][0]);
  return (t) => {
    const n = points.length;
    let i = 0;
    while (i < n - 2 && t > points[i + 1][0]) i++;
    const [t0, p0] = points[i];
    const [t1, p1] = points[i + 1];
    const m0 = slope(Math.max(0, i - 1), i + 1) * (t1 - t0);
    const m1 = slope(i, Math.min(n - 1, i + 2)) * (t1 - t0);
    const s = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    const s2 = s * s;
    const s3 = s2 * s;
    return (
      (2 * s3 - 3 * s2 + 1) * p0 + (s3 - 2 * s2 + s) * m0 + (-2 * s3 + 3 * s2) * p1 + (s3 - s2) * m1
    );
  };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return l < 1e-9 ? [1, 0, 0] : [v[0] / l, v[1] / l, v[2] / l];
};

/** The body of a profile: its half heights and half width at u (0 the nose, 1 the root of the tail). */
export function bodyOf(profile) {
  const back = curve(profile.back);
  const belly = curve(profile.belly);
  const width = curve(profile.width);
  const sizes = (u) => ({
    top: Math.max(0, back(u)),
    bottom: Math.max(0, belly(u)),
    side: Math.max(0, width(u)),
  });
  const x = (u) => 0.5 - u * profile.bodyLength;
  /** A point of the skin. theta: 0 on the back, PI/2 on the near side, PI on the belly. */
  const skin = (u, theta) => {
    const { top, bottom, side } = sizes(u);
    return [
      x(u),
      (top - bottom) / 2 + ((top + bottom) / 2) * Math.cos(theta),
      side * Math.sin(theta),
    ];
  };
  return { sizes, skin, x };
}

/**
 * @param {typeof import('./profiles.js').profiles.clownfish} profile
 * @returns {{positions: Float32Array, normals: Float32Array, uvs: Float32Array, parts: Float32Array,
 *            flex: Float32Array, indices: Uint32Array, hinges: {pectoral: number[], pelvic: number[]}}}
 *   `flex` is 0 at the root of a fin and 1 at its edge; a hinge is where a paired fin is fixed, on the near side.
 */
export function buildShape(profile) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const parts = [];
  const flex = [];
  const indices = [];
  const { sizes, skin, x } = bodyOf(profile);

  const vertex = (p, n, uv, part, f = 0) => {
    positions.push(...p);
    normals.push(...n);
    uvs.push(...uv);
    parts.push(part);
    flex.push(f);
  };

  /** A sheet of (na+1) x (nb+1) points, made by point(a, b) with a and b from 0 to 1. */
  const sheet = (na, nb, part, point, normal) => {
    const base = parts.length;
    for (let ia = 0; ia <= na; ia++) {
      for (let ib = 0; ib <= nb; ib++) {
        vertex(point(ia / na, ib / nb), normal, [ia / na, ib / nb], part, ib / nb);
      }
    }
    for (let ia = 0; ia < na; ia++) {
      for (let ib = 0; ib < nb; ib++) {
        const i = base + ia * (nb + 1) + ib;
        indices.push(i, i + nb + 1, i + 1, i + 1, i + nb + 1, i + nb + 2);
      }
    }
  };

  /** Triangles between `bands` + 1 rings of `around` points that start at `base`. */
  const rings = (base, bands, around) => {
    for (let i = 0; i < bands; i++) {
      for (let j = 0; j < around; j++) {
        const a = base + i * around + j;
        const b = base + i * around + ((j + 1) % around);
        indices.push(a, b, a + around, b, b + around, a + around);
      }
    }
  };

  // Body: rings from the nose to the tail root, closer together at both ends.
  const bands = 34;
  const around = 24;
  for (let i = 0; i <= bands; i++) {
    const t = i / bands;
    const u = 0.45 * t + 0.55 * t * t * (3 - 2 * t);
    for (let j = 0; j < around; j++) {
      const theta = (j / around) * Math.PI * 2;
      const alongU = sub(skin(Math.min(1, u + 0.002), theta), skin(Math.max(0, u - 0.002), theta));
      const alongTheta = sub(skin(u, theta + 0.01), skin(u, theta - 0.01));
      const n = i === 0 ? [1, 0, 0] : unit(cross(alongU, alongTheta));
      vertex(skin(u, theta), n, [u, theta / (Math.PI * 2)], PART.body);
    }
  }
  rings(0, bands, around);

  // Eyes: a small dome on each side. uv is the place on the eye's disc (length 1 at its rim).
  const eye = profile.eye;
  const at = sizes(eye.u);
  const eyeTheta = Math.acos((eye.y - (at.top - at.bottom) / 2) / ((at.top + at.bottom) / 2));
  for (const side of [1, -1]) {
    const on = skin(eye.u, eyeTheta);
    const centre = [on[0], on[1], on[2] * side];
    const base = parts.length;
    const steps = 6;
    const slices = 18;
    for (let i = 0; i <= steps; i++) {
      const r = i / steps;
      for (let j = 0; j < slices; j++) {
        const angle = (j / slices) * Math.PI * 2;
        const dx = Math.cos(angle) * r;
        const dy = Math.sin(angle) * r;
        const out = Math.sqrt(1 - r * r * 0.85);
        vertex(
          [centre[0] + dx * eye.r, centre[1] + dy * eye.r, centre[2] + side * (out - 0.45) * eye.r],
          unit([dx * 0.8, dy * 0.8, side * out]),
          [dx, dy],
          PART.eye,
        );
      }
    }
    rings(base, steps, slices);
  }

  // Back and belly fins: rays that start a little inside the body and lean toward the tail.
  const midFin = (part, fin, down) => {
    const height = curve(fin.height);
    const sign = down ? -1 : 1;
    sheet(
      26,
      6,
      part,
      (a, b) => {
        const u = fin.from + (fin.to - fin.from) * a;
        const size = sizes(u);
        const edge = down ? -size.bottom : size.top;
        const lean = fin.lean[0] + (fin.lean[1] - fin.lean[0]) * a + 0.25 * b * b;
        const length = (height(a) + 0.016) * b;
        return [x(u) - Math.sin(lean) * length, edge + sign * (Math.cos(lean) * length - 0.016), 0];
      },
      [0, 0, 1],
    );
  };
  midFin(PART.dorsal, profile.dorsal, false);
  midFin(PART.anal, profile.anal, true);

  // Tail fin: from the root to the edge the profile draws. a goes from the top ray to the bottom ray.
  const root = sizes(0.97);
  const edgeX = curve(profile.tail.map(([a, px]) => [a, px]));
  const edgeY = curve(profile.tail.map(([a, , py]) => [a, py]));
  sheet(
    22,
    8,
    PART.tail,
    (a, b) => {
      const from = [x(0.96), root.top * 0.85 - (root.top + root.bottom) * 0.85 * a];
      return [from[0] + (edgeX(a) - from[0]) * b, from[1] + (edgeY(a) - from[1]) * b, 0];
    },
    [0, 0, 1],
  );

  // Paired fins: a fan around a direction that points back, out and down.
  const pairedFin = (part, fin) => {
    const on = skin(fin.u, fin.theta);
    for (const side of [1, -1]) {
      const hinge = [on[0], on[1], on[2] * side * 0.96];
      const mid = unit([
        -Math.cos(fin.sweep) * Math.cos(fin.drop),
        -Math.sin(fin.drop),
        side * Math.sin(fin.sweep) * Math.cos(fin.drop),
      ]);
      const up = unit([-mid[0] * mid[1], 1 - mid[1] * mid[1], -mid[2] * mid[1]]);
      let normal = unit(cross(mid, up));
      if (normal[2] * side < 0) normal = [-normal[0], -normal[1], -normal[2]];
      sheet(
        10,
        6,
        part,
        (a, b) => {
          const phi = -fin.spread + 2 * fin.spread * a;
          const reach = fin.length * (1 - 0.3 * (phi / fin.spread) ** 2) * b;
          return [0, 1, 2].map(
            (k) => hinge[k] + (mid[k] * Math.cos(phi) + up[k] * Math.sin(phi)) * reach,
          );
        },
        normal,
      );
    }
    return [on[0], on[1], on[2] * 0.96];
  };
  const pelvic = pairedFin(PART.pelvic, profile.pelvic);
  const pectoral = pairedFin(PART.pectoral, profile.pectoral);

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    parts: new Float32Array(parts),
    flex: new Float32Array(flex),
    indices: new Uint32Array(indices),
    hinges: { pectoral, pelvic },
  };
}
