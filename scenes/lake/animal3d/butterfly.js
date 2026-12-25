// The butterflies of the lake (docs/scenes/lake-cast.md, B1 the monarch, B2 the sulphur): the shape of their body and wings, and
// how they flutter, glide, rest and feed. Units are centimetres, +x is forward, y up, z towards the viewer; the origin is the
// middle of the thorax, so `lift` is the height of the thorax above the ground and a bank or a pitch turns the insect about its
// middle. A monarch spans 9 cm with its wings open, a sulphur 5.5 cm.
//
// One mesh, one skin: the body (thorax, head, two antennae, abdomen, legs, a proboscis that is only there when it feeds) and four
// wings, each a flat plate whose outline is a table (a fore wing, a hind wing) and whose colours are painted on its vertices, a
// different pattern on the upper and the lower face (a butterfly at rest shows the lower). A butterfly beats about four times a
// second, slowly enough for a picture of 15 a second to show each beat, so a wing is drawn once, with no fan (the dragonfly's).
import { clamp01, lerp, smooth } from '../../../shared/math.js';
import { createShape, lit, mixc, speckle } from './build3.js';
import { about, chain, mul, rotX, rotY, rotZ, scaling } from './math3.js';

/** The joints: the thorax (its turn in the world), the head, two of the abdomen, the proboscis, and the four wings. */
export const J = { root: 0, head: 1, abd: [2, 3], probe: 4, wing: (w) => 5 + w, count: 9 };

/** The side of the viewer (+z) is the right side. */
const SIDE = [-1, 1];

/** How big a kind is next to the monarch, and its colours. */
const KINDS = {
  monarch: {
    k: 1,
    body: '#231a15',
    dots: '#f1ede2',
    eye: '#15110e',
    belly: '#3a2c22',
    abdomen: '#2a201a',
    wing: '#e2751c',
    root: '#d65f12',
    under: '#f4bd6c',
    border: '#1d1511',
    vein: '#241912',
    spot: '#f4efe0',
    leg: '#1d1511',
  },
  sulphur: {
    k: 0.62,
    body: '#7e7138',
    dots: '#9a8d4a',
    eye: '#3a4a2c',
    belly: '#b9b26a',
    abdomen: '#b7ad5c',
    wing: '#d8c846',
    root: '#cdb838',
    under: '#d6d472',
    border: '#3a3326',
    vein: '#b3a736',
    spot: '#e08a2a',
    leg: '#4a4426',
  },
};

/** The rest positions of the joints (cm, for a monarch; a smaller kind scales them). */
const BASE = {
  head: [0.5, 0.02, 0],
  abd: [
    [-0.42, -0.02, 0],
    [-1.2, -0.06, 0],
  ],
  probe: [0.7, -0.08, 0],
  // where each wing leaves the thorax: fore left, fore right, hind left, hind right
  root: [
    [0.22, 0.17, -0.1],
    [0.22, 0.17, 0.1],
    [-0.12, 0.15, -0.1],
    [-0.12, 0.15, 0.1],
  ],
};

/**
 * The outline of a wing along its length (`u` from 0 at the body to 1 at the tip): how far forward the leading edge is, and how
 * wide the wing is there (the chord), in cm for a monarch. The tip is rounded.
 */
const WINGS = [
  {
    // the fore wing: broad, the leading edge swept forward, the tip drawn out a little
    length: 4.2,
    lead: [
      [0, 0.32],
      [0.5, 0.78],
      [1, 1.25],
    ],
    chord: [
      [0, 0.8],
      [0.1, 1.45],
      [0.25, 2.05],
      [0.45, 2.3],
      [0.65, 2.25],
      [0.8, 2],
      [0.9, 1.65],
      [0.96, 1.15],
      [0.99, 0.55],
      [1, 0],
    ],
    plane: 0,
  },
  {
    // the hind wing: rounder, shorter, behind the fore wing
    length: 3.1,
    lead: [
      [0, -0.12],
      [0.5, 0.0],
      [1, 0.05],
    ],
    chord: [
      [0, 0.7],
      [0.12, 1.5],
      [0.3, 2.15],
      [0.5, 2.45],
      [0.7, 2.35],
      [0.85, 1.9],
      [0.94, 1.25],
      [0.985, 0.6],
      [1, 0],
    ],
    plane: -0.025,
  },
];

/** A table of `[u, value]` pairs read between its points (a straight line from one to the next). */
function table(pairs) {
  return (u) => {
    if (u <= pairs[0][0]) return pairs[0][1];
    for (let i = 1; i < pairs.length; i++) {
      if (u <= pairs[i][0]) {
        const [u0, v0] = pairs[i - 1];
        const [u1, v1] = pairs[i];
        return v0 + ((v1 - v0) * (u - u0)) / (u1 - u0 || 1);
      }
    }
    return pairs[pairs.length - 1][1];
  };
}

const cache = new Map();

/**
 * The mesh of a butterfly (built once for each kind and kept).
 * @param {'monarch'|'sulphur'} kind
 */
export function butterflyShape(kind = 'monarch') {
  if (!cache.has(kind)) cache.set(kind, build(kind));
  return cache.get(kind);
}

function pivotsOf(kind) {
  const k = KINDS[kind].k;
  const v = (p) => p.map((x) => x * k);
  return {
    k,
    head: v(BASE.head),
    abd: BASE.abd.map(v),
    probe: v(BASE.probe),
    root: BASE.root.map(v),
  };
}

function build(kind) {
  const C = KINDS[kind];
  const piv = pivotsOf(kind);
  const k = C.k;
  const shape = createShape();
  const P = (x, y, z = 0) => [x * k, y * k, z * k];
  const ring = (x, y, a, b, z = 0) => ({ p: P(x, y, z), a: a * k, b: b * k });

  // the thorax: dark, with white dots on a monarch's, fuzzy and yellow-brown on a sulphur's
  shape.ellipsoid(P(0, 0), [0.5 * k, 0.22 * k, 0.22 * k], {
    skin: [J.root, J.root, 0],
    colour: (t, p) => {
      if (p[1] < -0.06 * k) return C.belly;
      return kind === 'monarch' && speckle(p, 0.16 * k) > 0.8 ? C.dots : C.body;
    },
    count: 8,
    segments: 10,
  });
  // the head: a small round one, big dark eyes at the sides
  shape.ellipsoid(P(0.62, 0.02), [0.17 * k, 0.17 * k, 0.17 * k], {
    skin: [J.head, J.head, 0],
    colour: (t, p) => (Math.abs(p[2]) > 0.09 * k ? C.eye : C.body),
    count: 7,
    segments: 9,
  });
  // the antennae: two long thin ones with a club, swept up and out
  for (const s of SIDE) {
    shape.tube(
      [
        ring(0.7, 0.14, 0.018, 0.018, 0.07 * s),
        ring(1.05, 0.5, 0.014, 0.014, 0.2 * s),
        ring(1.4, 0.88, 0.012, 0.012, 0.36 * s),
        ring(1.6, 1.08, 0.04, 0.04, 0.46 * s),
      ],
      { skin: [J.head, J.head, 0], colour: C.leg, count: 14, segments: 5 },
    );
  }
  // the proboscis: a thin tube forward and down (it is scaled to nothing until the butterfly feeds)
  shape.tube(
    [ring(0.76, -0.04, 0.02, 0.02), ring(1.2, -0.3, 0.018, 0.018), ring(1.55, -0.62, 0.016, 0.016)],
    {
      skin: [J.probe, J.probe, 0],
      colour: '#3a2c22',
      count: 10,
      segments: 4,
    },
  );
  // the abdomen: a long thin tube, thicker at the front, hung a little low; paler stripes on a monarch's
  const stops = [-0.42, -1.2, -2.2].map((x) => x * k);
  const joints = [J.root, ...J.abd];
  shape.tube(
    [
      ring(-0.3, -0.02, 0.2, 0.2),
      ring(-0.7, -0.04, 0.19, 0.19),
      ring(-1.2, -0.07, 0.16, 0.16),
      ring(-1.7, -0.11, 0.12, 0.12),
      ring(-2.1, -0.15, 0.05, 0.05),
    ],
    {
      skin: (t, p) => {
        const x = p[0];
        if (x >= stops[0]) return [J.root, J.root, 0];
        for (let i = 0; i < stops.length - 1; i++) {
          if (x >= stops[i + 1]) {
            return [joints[i], joints[i + 1], smooth((stops[i] - x) / (stops[i] - stops[i + 1]))];
          }
        }
        return [joints[joints.length - 1], joints[joints.length - 1], 0];
      },
      colour: (t, p) => {
        if (kind === 'monarch') {
          const band = Math.sin((-p[0] / k) * 11) > 0.55 && p[1] < 0.1 * k;
          return band ? C.dots : C.abdomen;
        }
        return p[1] < -0.06 * k ? C.belly : C.abdomen;
      },
      count: 26,
      segments: 8,
    },
  );
  // the legs: six thin ones folded under the thorax, the last pair hanging
  for (const s of SIDE) {
    [0.25, 0, -0.25].forEach((x, i) => {
      shape.tube(
        [
          ring(x, -0.12, 0.03, 0.03, 0.1 * s),
          ring(x + 0.08 - i * 0.08, -0.3, 0.022, 0.022, (0.2 + i * 0.04) * s),
          ring(x + 0.2 - i * 0.18, -0.5, 0.016, 0.016, (0.26 + i * 0.06) * s),
        ],
        { skin: [J.root, J.root, 0], colour: C.leg, count: 6, segments: 4 },
      );
    });
  }
  // the wings
  for (let wing = 0; wing < 4; wing++) {
    const side = wing % 2;
    const sd = SIDE[side];
    const hind = wing >> 1;
    const spec = WINGS[hind];
    const root = piv.root[wing];
    const lead = table(spec.lead);
    const chord = table(spec.chord);
    const length = spec.length * k;
    const N = 18;
    const rings = [];
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      const c = chord(u) * k;
      // the tip is rounded: the last ring is a point
      rings.push({
        p: [lead(u) * k - c / 2, root[1] + spec.plane * k, root[2] + sd * length * u],
        a: Math.max(c / 2, 0.004),
        b: 0.012 * k,
      });
    }
    shape.tube(rings, {
      skin: [J.wing(wing), J.wing(wing), 0],
      up: [1, 0, 0],
      colour: (t, p) => {
        const u = clamp01(Math.abs(p[2] - root[2]) / length);
        const c = chord(u) * k;
        const front = lead(u) * k;
        const v = clamp01((front - p[0]) / Math.max(c, 1e-3)); // 0 at the leading edge, 1 at the trailing one
        const top = p[1] > root[1] + spec.plane * k;
        return paint(kind, C, { u, v, top, hind });
      },
      count: 44,
      segments: 20,
      caps: [false, false],
    });
  }
  return { mesh: shape.build(), piv, kind, k };
}

/** 0 below `a`, 1 above `b`, a smooth step between. */
const step = (a, b, x) => smooth(clamp01((x - a) / (b - a)));

/** The colour of a point of a wing: `u` along its length, `v` from the leading to the trailing edge, upper face or lower. */
function paint(kind, C, { u, v, top, hind }) {
  if (kind === 'monarch') {
    // the black edge (all round, and along the front of the fore wing), with white dots along it
    const edge = Math.max(
      step(0.84, 0.92, v),
      step(0.9, 0.96, u),
      hind ? 0 : 1 - step(0.03, 0.09, v),
    );
    const dot =
      step(0.7, 0.9, Math.sin(u * 30 + (hind ? 1 : 0))) * step(0.1, 0.2, u) * step(0.7, 0.8, v);
    // the veins, dark lines that fan out from the body, and a dark band just inside the edge
    const vein =
      Math.max(...[0.22, 0.45, 0.68].map((c) => 1 - step(0.02, 0.06, Math.abs(v - c)))) *
      step(0.1, 0.2, u);
    const ground = top ? (u < 0.2 ? C.root : C.wing) : mixc(C.under, C.wing, 0.2);
    const veined = mixc(ground, top ? C.border : lit(C.border, 1.3), vein * 0.75);
    return mixc(mixc(veined, C.border, edge), C.spot, dot * edge);
  }
  // the sulphur: yellow, a thin black border on the fore wing's tip and edge, an orange spot on the hind wing, a pale underside
  const edge = hind ? 0 : Math.max(step(0.86, 0.94, u), step(0.9, 0.97, v));
  const spot =
    step(0.3, 0.4, u) * (1 - step(0.46, 0.54, u)) * step(0.34, 0.44, v) * (1 - step(0.56, 0.66, v));
  if (top)
    return mixc(mixc(u < 0.18 ? C.root : C.wing, C.spot, hind ? spot : 0), C.border, edge * 0.9);
  const under = mixc(C.under, C.vein, step(0.93, 0.99, v) * 0.7);
  return mixc(under, '#eeeee6', hind ? spot : 0);
}

/** How a butterfly beats, in radians: a wing is lifted up by `mean` about, and moves by `amp` up and down; the hind ones are late. */
export const BEAT = {
  amp: 0.85,
  mean: 0.3,
  lag: 0.07,
  sweep: 0.3,
  twist: 0.3,
  shut: Math.PI / 2 - 0.08,
};

/**
 * The turn of the body in the world, the same for every joint.
 * @param {object} f  the frame: `heading`, `lift` (cm of the thorax above the ground), `bank`, `pitch`
 */
function rootOf(f) {
  return chain(
    mul([1, 0, 0, 0, 0, 1, 0, f.lift ?? 0, 0, 0, 1, 0], rotY(f.heading ?? 0)),
    rotX(f.bank ?? 0),
    rotZ(f.pitch ?? 0),
  );
}

/**
 * The pose of a butterfly.
 * @param {ReturnType<typeof butterflyShape>} shape
 * @param {object} f  the frame:
 *   - `heading`, `lift`, `bank` (radians, positive rolls the top towards the viewer), `pitch` (positive lifts the nose);
 *   - `seconds`, `salt`: the antennae and the abdomen sway a little;
 *   - `beat`: the phase of the beat (any number; 0 to 1 is one beat), `stroke` (0 to 1: how deep, 1 by default; 0 holds the wings
 *     still in a V, which is a glide), `mean` (how far up the wings are held about which they beat, 0.3 by default; about 0.05
 *     spreads them flat to bask);
 *   - `fold` (0 to 1): the wings shut up over the back, as a butterfly rests on a flower;
 *   - `curl` (-1 to 1): the abdomen bends down (positive) or up; `look` (-1 to 1): the head turns to a side;
 *   - `feed` (0 to 1): the proboscis uncoils, the head goes down.
 */
export function butterflyPose(shape, f) {
  const t = f.seconds ?? 0;
  const salt = f.salt ?? 0;
  const piv = shape.piv;
  const m = new Array(J.count);
  const root = rootOf(f);
  const feed = clamp01(f.feed ?? 0);
  const fold = clamp01(f.fold ?? 0);
  const stroke = clamp01(f.stroke ?? 1) * (1 - fold);
  const phase0 = (f.beat ?? 0) * Math.PI * 2;
  m[J.root] = root;
  m[J.head] = mul(
    root,
    about(
      piv.head,
      chain(rotY(-0.4 * (f.look ?? 0)), rotZ(-0.35 * feed + 0.04 * Math.sin(t * 0.8 + salt))),
    ),
  );
  m[J.probe] = mul(m[J.head], about(piv.probe, scaling(Math.max(feed, 1e-4))));
  let chainM = root;
  J.abd.forEach((joint, i) => {
    const bob = 0.1 * stroke * Math.sin(phase0 + 1.6);
    const sway = 0.05 * Math.sin(t * (1.3 + i * 0.4) + salt + i);
    chainM = mul(
      chainM,
      about(piv.abd[i], chain(rotY(sway), rotZ(0.5 * (f.curl ?? 0) * (i + 1) * 0.5 + bob))),
    );
    m[joint] = chainM;
  });
  for (let wing = 0; wing < 4; wing++) {
    const sd = SIDE[wing % 2];
    const hind = wing >> 1;
    const phase = phase0 + hind * BEAT.lag * Math.PI * 2;
    const open = (f.mean ?? BEAT.mean) + BEAT.amp * stroke * Math.sin(phase);
    // shut: the wings stand up over the back, the fore one a little lower and behind the hind one
    const flap = lerp(open, BEAT.shut - 0.05 * (1 - hind), fold);
    const twist = BEAT.twist * stroke * Math.cos(phase) - 0.1 * fold;
    const sweep =
      BEAT.sweep * stroke * Math.cos(phase) * (hind ? 0.6 : 1) - 0.18 * fold * (1 - hind);
    m[J.wing(wing)] = mul(
      root,
      about(piv.root[wing], chain(rotY(sd * -sweep), rotX(-sd * flap), rotZ(twist))),
    );
  }
  return m;
}
