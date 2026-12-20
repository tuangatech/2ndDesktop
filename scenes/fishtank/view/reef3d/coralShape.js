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
function knob(mesh, centre, radius, colour, sides = 7, flex = {}) {
  const dirs = [-1, -0.55, 0.55, 1].map((h) => [h * radius, Math.sqrt(1 - h * h) * radius + 0.05]);
  tube(
    mesh,
    dirs.map(([h]) => add(centre, [0, h, 0])),
    dirs.map(([, r]) => r),
    sides,
    colour,
    flex,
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
 * A kelp that stands on the sand: a holdfast of short roots, two stalks that part near the foot, and along each stalk
 * long pointed blades on alternate sides, every one with a small float where it leaves the stalk. The top of a stalk
 * bends over. It sways, more toward the top. Not fixed in the stone (no `takeRoot`): `reefPlan.js` draws its shadow.
 */
export function kelpStand(mesh, at, size, rng, { colour, tip, root }) {
  const up = [0, 1, 0];
  // The holdfast: roots that spread over the sand.
  for (let r = 0; r < 7; r++) {
    const a = (r / 7) * TAU + rng.range(-0.3, 0.3);
    const out = [Math.cos(a), 0, Math.sin(a) * 0.5];
    const points = [0, 1, 2].map((k) =>
      add(add(at, out, size * 0.05 * k), up, size * 0.03 * (1 - k * 0.6)),
    );
    tube(mesh, points, [size * 0.014, size * 0.01, size * 0.006], 4, () => root);
  }
  knob(mesh, add(at, up, size * 0.03), size * 0.032, () => root);
  for (const [lean, share, bend] of [
    [rng.range(0.1, 0.14), 1, rng.range(0.04, 0.08)],
    [-rng.range(0.12, 0.16), 0.8, -rng.range(0.04, 0.08)],
  ]) {
    const height = size * share;
    const phase = rng.range(0, TAU);
    const wave = rng.range(0.6, 1);
    const at01 = (u) => {
      const top = Math.max(0, (u - 0.78) / 0.22);
      return [
        at[0] + size * (lean * u + 0.025 * wave * Math.sin(u * 3.2 + phase) * u + bend * top * top),
        at[1] + height * (u - 0.08 * top * top),
        at[2] + size * 0.02 * Math.sin(u * 2.4 + phase),
      ];
    };
    const sway = (u) => u ** 1.5 * size * 0.07;
    const steps = 9;
    tube(
      mesh,
      Array.from({ length: steps + 1 }, (_, k) => at01(k / steps)),
      Array.from({ length: steps + 1 }, (_, k) => size * (0.02 - 0.012 * (k / steps))),
      5,
      (t) => mix3(root, colour, clamp(t * 3)),
      { sway, phase },
    );
    const blades = 9;
    for (let b = 0; b < blades; b++) {
      const u = 0.2 + (0.8 * b) / blades;
      const side = b % 2 ? 1 : -1;
      const from = at01(u);
      const long = size * 0.24 * (1 - 0.3 * u) * rng.range(0.85, 1.1);
      // Low blades reach out, high ones stand nearly upright.
      const tilt = 1.25 - 0.7 * u + rng.range(-0.12, 0.12);
      const out = unit([Math.sin(tilt) * side, Math.cos(tilt), rng.range(-0.3, 0.3)]);
      const shade = mix3(colour, tip, rng.range(0.1, 0.55) + u * 0.2);
      // A float where the blade leaves the stalk.
      knob(
        mesh,
        add(from, [side * size * 0.012, 0, 0]),
        size * 0.021,
        () => mix3(colour, tip, 0.8),
        5,
        {
          sway: () => sway(u),
          phase,
        },
      );
      let previous = null;
      const parts = 6;
      for (let k = 0; k <= parts; k++) {
        const v = k / parts;
        // The blade bows out and then up.
        const p = add(add(from, out, long * v), up, long * v * v * 0.45);
        const ahead = add(
          add(from, out, long * Math.min(1, v + 0.1)),
          up,
          long * Math.min(1, v + 0.1) ** 2 * 0.45,
        );
        const along = unit(add(ahead, p, -1));
        const across = unit(cross(along, [0, 0, 1]));
        const half = size * 0.08 * Math.sin(Math.PI * v ** 0.75) * 0.5 + (k === 0 ? 0.01 : 0);
        const n = unit(cross(across, along));
        const row = [-1, 1].map((e) =>
          vertex(
            mesh,
            add(p, across, half * e),
            lit(mix3(shade, tip, v * 0.4), n, 1, true),
            Math.abs(n[1]),
            sway(u) * (1 + v * 0.6),
            phase,
          ),
        );
        if (previous) quad(mesh, previous[0], previous[1], row[1], row[0]);
        previous = row;
      }
    }
  }
}
