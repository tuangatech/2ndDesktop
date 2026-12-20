// The corals, sponges and weeds of the rock (DEC-123), built from tubes, ruffled cups and leaves. Pure.
// Every builder takes the mesh, a place ([x, y, z] in rock units), a size and a random generator.
import { add, clamp, cross, mix3, unit } from '../../../../shared/three-d/vec3.js';
import { lit, noise3, quad, takeRoot, triangle, vertex } from './mesh.js';

const TAU = Math.PI * 2;

/**
 * A tube along points. `colour(t, p)` with t from 0 at the foot to 1 at the tip.
 * @returns {void}
 */
function tube(mesh, points, radii, sides, colour, { bumps = 0, sway = () => 0, phase = 0 } = {}) {
  const rings = [];
  for (let i = 0; i < points.length; i++) {
    const t = i / (points.length - 1);
    const along = unit(
      add(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)], -1),
    );
    const side = unit(cross(along, Math.abs(along[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
    const other = cross(along, side);
    const ring = [];
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * TAU;
      const n = add([0, 0, 0], side, Math.cos(a)).map((v, c) => v + other[c] * Math.sin(a));
      const base = add(points[i], n, radii[i]);
      const r = radii[i] * (1 + bumps * noise3(base[0] / 1.7, base[1] / 1.7, base[2] / 1.7));
      const p = add(points[i], n, r);
      ring.push(vertex(mesh, p, lit(colour(t, p), n), n[1], sway(t), phase));
    }
    rings.push(ring);
  }
  for (let i = 0; i < rings.length - 1; i++)
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides;
      quad(mesh, rings[i][k], rings[i][next], rings[i + 1][next], rings[i + 1][k]);
    }
}

/** A rounded end on a tube. */
function knob(mesh, centre, radius, colour, sides = 7) {
  const dirs = [-1, -0.55, 0.55, 1].map((h) => [h * radius, Math.sqrt(1 - h * h) * radius + 0.05]);
  tube(
    mesh,
    dirs.map(([h]) => add(centre, [0, h, 0])),
    dirs.map(([, r]) => r),
    sides,
    colour,
  );
}

/** Branches that fork, knobbly, lighter at the tips. */
export function branching(mesh, at, size, rng, { base, tip, fork = 3, levels = 3, thick = 0.14 }) {
  const grow = (from, direction, length, radius, level) => {
    const bent = unit([
      direction[0] + rng.range(-0.25, 0.25),
      direction[1] + 0.15,
      direction[2] + rng.range(-0.2, 0.2),
    ]);
    const middle = add(from, direction, length * 0.5);
    const end = add(middle, bent, length * 0.5);
    const shade = (t, p) => {
      const far = clamp((levels - level + t) / levels);
      const speck = noise3(p[0] / 1.3, p[1] / 1.3, p[2] / 1.3);
      return mix3(base, tip, clamp((far - 0.45) * 1.7 + speck * 0.55));
    };
    tube(mesh, [from, middle, end], [radius, radius * 0.85, radius * 0.7], 6, shade, {
      bumps: 0.6,
    });
    // Bumps all over, as stony corals have.
    for (let i = 0; i < 3; i++) {
      const t = rng.range(0.15, 1);
      const out = unit([rng.range(-1, 1), rng.range(-0.4, 1), rng.range(-0.2, 1)]);
      const on = add(add(from, add(end, from, -1), t), out, radius * 0.75);
      const far = clamp((levels - level + t) / levels);
      knob(
        mesh,
        on,
        radius * 0.4,
        () => mix3(base, tip, clamp(far * 0.9 + rng.range(-0.2, 0.3))),
        5,
      );
    }
    if (level <= 1) {
      knob(mesh, end, radius * 0.75, () => tip);
      return;
    }
    for (let i = 0; i < fork; i++) {
      const spread = [rng.range(-1, 1), rng.range(0.1, 1), rng.range(-0.5, 0.8)];
      grow(
        end,
        unit(add(bent, spread, 0.9)),
        length * rng.range(0.66, 0.9),
        radius * 0.74,
        level - 1,
      );
    }
  };
  if (!takeRoot(mesh, at)) return;
  for (let i = 0; i < fork + 1; i++) {
    const direction = unit([
      (i / fork - 0.5) * 1.8 + rng.range(-0.2, 0.2),
      rng.range(0.5, 1),
      rng.range(-0.1, 0.8),
    ]);
    grow(at, direction, size * rng.range(0.34, 0.45), size * thick, levels);
  }
}

/** A ruffled coral: a few shallow cups with wavy edges, streaked from the middle, with a pale rim. */
export function ruffle(mesh, at, size, rng, { colour, rim, lobes = 8 }) {
  for (let lobe = 0; lobe < lobes; lobe++) {
    const radius = size * rng.range(0.4, 0.56) * (lobe === 0 ? 1.2 : 1);
    const centre = takeRoot(
      mesh,
      add(at, [
        lobe === 0 ? 0 : rng.range(-0.8, 0.8) * size,
        lobe === 0 ? size * 0.12 : rng.range(-0.3, 0.45) * size,
        lobe === 0 ? size * 0.25 : rng.range(-0.25, 0.3) * size,
      ]),
    );
    if (!centre) continue;
    // The cup opens up and toward the viewer.
    const axis = unit([rng.range(-0.55, 0.55), rng.range(0.35, 0.8), rng.range(0.6, 0.9)]);
    // A cup stands a little out of the stone, or the stone cuts it into loose leaves.
    const heart = add(centre, axis, radius * 0.28);
    const side = unit(cross(axis, [0, 1, 0]));
    const other = cross(axis, side);
    const waves = rng.int(5, 7);
    const turn = rng.range(0, TAU);
    const [across, around] = [7, 64];
    const point = (i, k) => {
      const u = i / across;
      const a = (k / around) * TAU;
      const high = radius * (0.55 * u ** 1.7 + 0.27 * u * u * Math.sin(waves * a + turn) - 0.2);
      const out = radius * u * (1 + 0.07 * u * Math.cos(waves * a * 0.5 + turn));
      return add(heart, axis, high).map(
        (v, c) => v + (side[c] * Math.cos(a) + other[c] * Math.sin(a)) * out,
      );
    };
    const rows = [];
    for (let i = 0; i <= across; i++) {
      const row = [];
      for (let k = 0; k < around; k++) {
        const u = i / across;
        const p = point(i, k);
        const du = add(point(Math.min(i + 1, across), k), point(Math.max(i - 1, 0), k), -1);
        const dv = add(point(Math.max(i, 1), k + 1), point(Math.max(i, 1), k - 1), -1);
        const n = unit(cross(du, dv));
        const streak = 0.82 + 0.3 * Math.sin((k / around) * TAU * 23 + u * 3) * u;
        let c = colour.map((v) => clamp(v * streak * (0.6 + 0.4 * u)));
        c = mix3(c, rim, clamp((u - 0.74) * 4));
        row.push(vertex(mesh, p, lit(c, n, 1, true), Math.abs(n[1])));
      }
      rows.push(row);
    }
    for (let i = 0; i < across; i++)
      for (let k = 0; k < around; k++) {
        const next = (k + 1) % around;
        quad(mesh, rows[i][k], rows[i][next], rows[i + 1][next], rows[i + 1][k]);
      }
  }
}

/** A domed brain coral with winding grooves: a solid cushion that sits half in the stone. */
export function brain(mesh, at, size, rng, { colour, groove }) {
  if (!takeRoot(mesh, at)) return;
  const [rows, around] = [22, 44];
  const offset = rng.range(0, 90);
  const front = unit([rng.range(-0.3, 0.3), rng.range(0.25, 0.55), 1]);
  const side = unit(cross(front, [0, 1, 0]));
  const up = cross(side, front);
  const rings = [];
  for (let i = 0; i <= rows; i++) {
    const tilt = (i / rows) * Math.PI * 0.5;
    const ring = [];
    for (let k = 0; k < around; k++) {
      const a = (k / around) * TAU;
      const n = add([0, 0, 0], front, Math.cos(tilt)).map(
        (v, c) => v + (side[c] * Math.cos(a) * 1.2 + up[c] * Math.sin(a)) * Math.sin(tilt),
      );
      const on = add(at, n, size);
      const wind = noise3((on[0] + offset) / 7, on[1] / 7, on[2] / 7);
      const line = Math.abs(Math.sin(wind * 11 + on[1] * 0.45));
      const p = add(at, n, size * (0.93 + 0.11 * Math.min(1, line * 1.6)));
      const c = mix3(groove, colour, clamp(line * 1.7));
      ring.push(vertex(mesh, p, lit(c, unit(n), 0.75 + 0.25 * clamp(line * 2)), n[1]));
    }
    rings.push(ring);
  }
  for (let i = 0; i < rows; i++)
    for (let k = 0; k < around; k++) {
      const next = (k + 1) % around;
      quad(mesh, rings[i][k], rings[i][next], rings[i + 1][next], rings[i + 1][k]);
    }
}

/** A cluster of short open tubes (sponges). */
export function tubes(mesh, at, size, rng, { colour, inside, count = 7 }) {
  for (let i = 0; i < count; i++) {
    const foot = takeRoot(
      mesh,
      add(at, [
        rng.range(-0.8, 0.8) * size,
        rng.range(-0.45, 0.45) * size,
        rng.range(-0.2, 0.2) * size,
      ]),
    );
    if (!foot) continue;
    const direction = unit([rng.range(-0.45, 0.45), rng.range(0.2, 0.9), rng.range(0.45, 1)]);
    const length = size * rng.range(0.45, 0.85);
    const radius = size * rng.range(0.2, 0.3);
    const mouth = add(foot, direction, length);
    tube(
      mesh,
      [foot, add(foot, direction, length * 0.6), mouth],
      [radius, radius * 1.15, radius * 0.95],
      10,
      (t, p) =>
        mix3(colour, [0.98, 0.72, 0.3], clamp((t - 0.6) * 1.2 + noise3(p[0], p[1], p[2]) * 0.35)),
      { bumps: 0.3 },
    );
    tube(
      mesh,
      [mouth, add(mouth, direction, -radius * 0.25), add(mouth, direction, -length * 0.45)],
      [radius * 0.95, radius * 0.55, radius * 0.3],
      10,
      (t) => mix3(colour, inside, clamp(t * 2)),
    );
  }
}

/** A flat leaf from `from` to `to`, `wide` across. */
function leaf(mesh, from, to, wide, colour, sway, phase) {
  const along = unit(add(to, from, -1));
  const side = unit(cross(along, [0, 0, 1]));
  const n = unit(cross(side, along));
  const middle = add(from, add(to, from, -1), 0.55);
  const shade = lit(colour, n, 1, true);
  const a = vertex(mesh, from, shade, Math.abs(n[1]), sway, phase);
  const b = vertex(mesh, add(middle, side, wide / 2), shade, Math.abs(n[1]), sway * 1.3, phase);
  const c = vertex(
    mesh,
    to,
    lit(
      colour.map((v) => clamp(v * 1.25)),
      n,
      1,
      true,
    ),
    Math.abs(n[1]),
    sway * 1.6,
    phase,
  );
  const d = vertex(mesh, add(middle, side, -wide / 2), shade, Math.abs(n[1]), sway * 1.3, phase);
  triangle(mesh, a, b, c);
  triangle(mesh, a, c, d);
}

/** A tuft of stems with leaves; it sways. */
export function plant(
  mesh,
  at,
  size,
  rng,
  { colour, tip, stems = 11, leafLength = 0.34, leafWidth = 0.1 },
) {
  if (!takeRoot(mesh, at)) return;
  // A thick foot, so the tuft is seen to sit on the stone.
  knob(mesh, at, size * 0.11, () => colour);
  for (let s = 0; s < stems; s++) {
    const direction = unit([rng.range(-1, 1), rng.range(0.25, 1.2), rng.range(-0.35, 0.8)]);
    const length = size * rng.range(0.6, 1.1);
    const phase = rng.range(0, TAU);
    const points = [0, 0.33, 0.66, 1].map((t) =>
      add(add(at, direction, length * t), [0, 1, 0], length * t * t * 0.2),
    );
    tube(mesh, points, [size * 0.06, size * 0.048, size * 0.034, size * 0.02], 5, () => colour, {
      sway: (t) => t * t * 2.2,
      phase,
    });
    for (let i = 1; i <= 7; i++) {
      const t = i / 7;
      const k = Math.min(2, Math.floor(t * 3));
      const from = add(points[k], add(points[k + 1], points[k], -1), t * 3 - k);
      const out = unit(
        add(direction, [rng.range(-1, 1), rng.range(-0.6, 0.9), rng.range(-0.6, 0.9)], 1),
      );
      const to = add(from, out, size * leafLength * rng.range(0.7, 1.2));
      leaf(mesh, from, to, size * leafWidth, mix3(colour, tip, rng.next() * t), t * t * 2.2, phase);
    }
  }
}

/** Long flat blades that stand up from one foot and wave: the higher up, the farther they move. */
export function ribbon(mesh, at, size, rng, { colour, tip, blades = 6 }) {
  if (!takeRoot(mesh, at)) return;
  knob(mesh, at, size * 0.09, () => colour);
  const parts = 14;
  for (let b = 0; b < blades; b++) {
    const lean = (b / (blades - 1) - 0.5) * 0.7 + rng.range(-0.1, 0.1);
    const forward = rng.range(-0.15, 0.35);
    const length = size * rng.range(0.65, 1.1);
    const wide = size * rng.range(0.05, 0.075);
    const phase = rng.range(0, 1.6);
    const curl = rng.range(0, TAU);
    let previous = null;
    for (let i = 0; i <= parts; i++) {
      const t = i / parts;
      const p = add(at, [
        lean * length * t * t + Math.sin(t * 5 + curl) * size * 0.04 * t,
        length * t,
        forward * length * t * t,
      ]);
      // The blade turns a little on its way up, never edge on: a blade seen edge on breaks into loose dashes.
      const turn = curl + t * 2.4;
      const swing = Math.sin(turn) * 0.7;
      const side = [Math.cos(swing), 0, Math.sin(swing)];
      const n = [-side[2], 0.25, side[0]];
      const half = wide * (1 - t ** 3 * 0.65);
      const shade = lit(mix3(colour, tip, t), unit(n), 1, true);
      const sway = t ** 1.5 * size * 0.13;
      const row = [-1, 1].map((e) => vertex(mesh, add(p, side, half * e), shade, 0.3, sway, phase));
      if (previous) quad(mesh, previous[0], previous[1], row[1], row[0]);
      previous = row;
    }
  }
}

/**
 * A weed that stands on the sand: a few straight stalks with a pair of feathery arms at every node, the pairs turning
 * a little from one node to the next, the arms shorter toward the top. It sways. Not fixed in the stone (no `takeRoot`):
 * its foot is on the sand, and `reefPlan.js` draws a shadow under it.
 */
export function tiers(mesh, at, size, rng, { colour, tip, stalks = 3 }) {
  const wide = size * 0.062;
  const up = [0, 1, 0];
  for (let s = 0; s < stalks; s++) {
    const middle = s === (stalks - 1) / 2;
    const spread = s - (stalks - 1) / 2;
    const foot = [
      at[0] + spread * size * 0.17 + rng.range(-0.5, 0.5) * size * 0.04,
      at[1],
      at[2] + (middle ? -1 : 1) * size * 0.07 * rng.range(0.5, 1.2),
    ];
    const height = size * (middle ? rng.range(0.95, 1.05) : rng.range(0.6, 0.82));
    const lean = rng.range(-0.07, 0.07) * size;
    const phase = rng.range(0, TAU);
    const at01 = (t) => [foot[0] + lean * t * t, foot[1] + height * t, foot[2]];
    tube(
      mesh,
      [0, 0.33, 0.66, 1].map(at01),
      [size * 0.024, size * 0.02, size * 0.015, size * 0.01],
      5,
      (t) => mix3(colour, tip, t * 0.35),
      { sway: (t) => t * t * 1.4, phase },
    );
    const nodes = Math.round(height / (size * 0.095));
    for (let i = 1; i <= nodes; i++) {
      const t = 0.1 + (0.9 * (i - 1)) / (nodes - 1);
      const node = at01(t);
      const arm = size * 0.4 * (1 - 0.6 * t);
      const turn = i * 1.4 + s * 0.7;
      const sway = t * t * 1.4;
      for (const sign of [1, -1]) {
        const dir = [Math.cos(turn) * sign, 0, Math.sin(turn) * sign];
        const side = [-dir[2], 0, dir[0]];
        const mid = add(add(node, dir, arm * 0.55), up, arm * 0.12);
        const end = add(add(mid, dir, arm * 0.3), up, arm * 0.62);
        const shade = mix3(colour, tip, t * 0.5 + rng.range(0, 0.15));
        leaf(mesh, node, mid, wide, shade, sway, phase);
        leaf(mesh, mid, end, wide * 0.9, mix3(shade, tip, 0.5), sway * 1.15, phase);
        for (const e of [1, -1]) {
          const out = unit(add(add(dir, side, e * 0.7), up, 0.7));
          leaf(mesh, mid, add(mid, out, arm * 0.26), wide * 0.6, shade, sway * 1.1, phase);
        }
      }
    }
    // The bud at the top: three short leaves standing up.
    const top = at01(1);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + rng.range(0, 1);
      const out = unit([Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35]);
      leaf(mesh, top, add(top, out, size * 0.1), wide * 0.8, tip, 1.5, phase);
    }
  }
}
