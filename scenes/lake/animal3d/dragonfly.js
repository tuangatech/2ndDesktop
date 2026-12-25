// The dragonfly of the lake (docs/scenes/lake-cast.md, F1 the blue darner, F2 the red skimmer): the shape of its body and its
// wings, and how it hovers, darts and perches. Units are centimetres, +x is forward, y up, z towards the viewer; the origin is
// the middle of the thorax, so `lift` is the height of the thorax above the ground and a bank or a pitch turns the insect about
// its middle. A darner is 8.6 cm long with its tail, a skimmer 6.5 cm.
//
// It is made of two meshes that are posed together: the body, which is solid, and the four wings, which are see-through
// (`dragonflyParts`): the wings are drawn with a little alpha, and each wing has three copies, a little apart in the beat, that
// show as a fan when the insect flies fast (the eye sees a blur at thirty beats a second, and a picture of 15 a second would
// otherwise show a wing that jumps).
import { clamp01, smooth } from '../../../shared/math.js';
import { createShape, lit, mixc } from './build3.js';
import { about, chain, mul, rotX, rotY, rotZ, scaling } from './math3.js';

/** The joints of the body: its turn in the world (the thorax), the head and three joints of the tail. */
export const J = { root: 0, head: 1, tail: [2, 3, 4], count: 5 };

/** The joints of the wings: four wings (fore left, fore right, hind left, hind right) with three copies each. */
export const COPIES = 3;
export const WJ = { count: 4 * COPIES, of: (wing, copy) => wing * COPIES + copy };

/** The side of the viewer (+z) is the right side. */
const SIDE = [-1, 1];

/** How big a kind is next to the darner, and its colours. */
const KINDS = {
  blue: {
    k: 1,
    eye: '#2f93a6',
    face: '#a6cf84',
    thorax: '#69a64e',
    stripe: '#1f3a28',
    belly: '#c7d9a1',
    tail: '#2f72b8',
    band: '#15233d',
    wing: '#d9e8ec',
    base: '#d9e8ec',
    edge: '#4a4a3a',
    mark: '#3a3028',
    leg: '#26231f',
  },
  red: {
    k: 0.76,
    eye: '#7c3b2b',
    face: '#c4784c',
    thorax: '#a2442d',
    stripe: '#4a1d14',
    belly: '#b8765a',
    tail: '#c9321f',
    band: '#6c1a12',
    wing: '#e4ebe8',
    base: '#cf8734',
    edge: '#5b3a22',
    mark: '#7a2418',
    leg: '#2a201b',
  },
};

/** The rest pose of the joints (the numbers of the pose use these), for a darner; a smaller kind scales them. */
const BASE = {
  head: [1.1, 0, 0],
  tail: [
    [-1.7, -0.12, 0],
    [-3.7, -0.26, 0],
    [-5.7, -0.3, 0],
  ],
  // where each wing leaves the thorax: fore left, fore right, hind left, hind right
  root: [
    [0.45, 0.58, -0.38],
    [0.45, 0.58, 0.38],
    [-0.3, 0.58, -0.38],
    [-0.3, 0.58, 0.38],
  ],
};

/** A wing: how long it is, how far its leading edge is forward, how wide it is along its length (half the chord). */
const WINGS = [
  { length: 4.6, lead: 0.78, sweep: -0.1, half: [0.3, 0.42, 0.5, 0.48, 0.42, 0.3, 0.14, 0.03] },
  { length: 4.4, lead: 0.1, sweep: -0.22, half: [0.46, 0.72, 0.76, 0.66, 0.52, 0.32, 0.14, 0.03] },
];

const cache = new Map();

/**
 * The mesh of the body (built once for each kind and kept).
 * @param {'blue'|'red'} kind
 */
export function dragonflyShape(kind = 'blue') {
  if (!cache.has(`b:${kind}`)) cache.set(`b:${kind}`, buildBody(kind));
  return cache.get(`b:${kind}`);
}

/** The mesh of the four wings (and the copies of each). */
export function dragonflyWingShape(kind = 'blue') {
  if (!cache.has(`w:${kind}`)) cache.set(`w:${kind}`, buildWings(kind));
  return cache.get(`w:${kind}`);
}

/**
 * The two meshes of a dragonfly with how each is posed and drawn.
 * @param {'blue'|'red'} kind
 */
export function dragonflyParts(kind = 'blue') {
  return [
    { shape: dragonflyShape(kind), pose: dragonflyPose, alpha: 1, glass: false },
    { shape: dragonflyWingShape(kind), pose: dragonflyWingPose, alpha: 0.5, glass: true },
  ];
}

function pivotsOf(kind) {
  const k = KINDS[kind].k;
  const v = (p) => p.map((x) => x * k);
  return { k, head: v(BASE.head), tail: BASE.tail.map(v), root: BASE.root.map(v) };
}

function buildBody(kind) {
  const C = KINDS[kind];
  const piv = pivotsOf(kind);
  const k = C.k;
  const shape = createShape();
  const P = (x, y, z = 0) => [x * k, y * k, z * k];
  const ring = (x, y, a, b) => ({ p: P(x, y), a: a * k, b: b * k });

  // the thorax: green in front with dark stripes slanting back, paler below
  shape.ellipsoid(P(0, 0), [1.2 * k, 0.72 * k, 0.64 * k], {
    skin: [J.root, J.root, 0],
    colour: (t, p) => {
      const x = p[0] / k;
      const y = p[1] / k;
      if (y < -0.28) return C.belly;
      const slant = Math.sin((x + y * 0.8) * 5.2);
      return slant > 0.55 && y < 0.5 ? C.stripe : C.thorax;
    },
    count: 9,
    segments: 12,
  });

  // the head: two big eyes, and the face between and in front of them
  for (const s of SIDE) {
    shape.ellipsoid(P(1.6, 0.22, 0.34 * s), [0.46 * k, 0.44 * k, 0.46 * k], {
      skin: [J.head, J.head, 0],
      colour: (t, p) => mixc(C.eye, lit(C.eye, 0.7), clamp01(-p[1] / k + 0.1)),
      count: 7,
      segments: 10,
    });
  }
  shape.ellipsoid(P(1.8, -0.1), [0.4 * k, 0.36 * k, 0.46 * k], {
    skin: [J.head, J.head, 0],
    colour: C.face,
    count: 6,
    segments: 8,
  });

  // the tail: thick near the thorax, thin after, ten rings of a darker band; the back has a dark line
  const bands = (t, p) => {
    const x = -p[0] / k - 0.9;
    const seg = x / 0.68;
    const frac = seg - Math.floor(seg);
    const top = p[1] / k > -0.2 - 0.05;
    if (frac > 0.84 || x < 0) return top ? C.band : lit(C.band, 1.15);
    return top ? mixc(C.tail, C.band, 0.35) : C.tail;
  };
  const stops = [-0.5, -1.7, -3.7, -5.7].map((x) => x * k);
  const joints = [J.root, ...J.tail];
  shape.tube(
    [
      ring(-0.9, -0.02, 0.46, 0.46),
      ring(-1.7, -0.12, 0.38, 0.4),
      ring(-2.5, -0.2, 0.25, 0.28),
      ring(-3.6, -0.26, 0.2, 0.23),
      ring(-4.8, -0.3, 0.19, 0.21),
      ring(-6, -0.3, 0.18, 0.2),
      ring(-7.2, -0.28, 0.17, 0.19),
      ring(-7.7, -0.28, 0.11, 0.12),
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
      colour: bands,
      count: 70,
      segments: 9,
    },
  );

  // the legs: three on each side, held forward under the head like a basket
  for (const s of SIDE) {
    [0.55, 0.1, -0.4].forEach((x, i) => {
      shape.tube(
        [
          { p: P(x, -0.5, 0.25 * s), a: 0.07 * k, b: 0.07 * k },
          { p: P(x + 0.35, -0.95, 0.5 * s), a: 0.06 * k, b: 0.06 * k },
          { p: P(x + 0.95 - i * 0.1, -0.7, 0.38 * s), a: 0.04 * k, b: 0.04 * k },
        ],
        { skin: [J.root, J.root, 0], colour: C.leg, count: 6, segments: 5 },
      );
    });
  }
  return { mesh: shape.build(), piv, kind, k };
}

function buildWings(kind) {
  const C = KINDS[kind];
  const piv = pivotsOf(kind);
  const k = C.k;
  const shape = createShape();
  const thickness = 0.035 * k;
  for (let wing = 0; wing < 4; wing++) {
    const side = wing % 2;
    const sd = SIDE[side];
    const spec = WINGS[wing >> 1];
    const root = piv.root[wing];
    const n = spec.half.length;
    const rings = spec.half.map((half, i) => {
      const u = i / (n - 1);
      const lead = (spec.lead + spec.sweep * u) * k;
      return {
        p: [lead - half * k, root[1] + 0.02 * u * k, root[2] + sd * spec.length * k * u],
        a: half * k,
        b: thickness,
      };
    });
    const centre = rings.map((r) => r.p[0]);
    for (let copy = 0; copy < COPIES; copy++) {
      const joint = WJ.of(wing, copy);
      shape.tube(rings, {
        skin: [joint, joint, 0],
        up: [1, 0, 0],
        colour: (t, p) => {
          // the wing's own centre and half-chord at this point of its length
          const at = Math.min(n - 1 - 1e-6, Math.max(0, t * (n - 1)));
          const i = Math.floor(at);
          const f = at - i;
          const cx = centre[i] + (centre[i + 1] - centre[i]) * f;
          const half = Math.max(1e-3, (rings[i].a + (rings[i + 1].a - rings[i].a) * f) * 1);
          const edge = (p[0] - cx) / half; // 1 at the leading edge, -1 at the trailing one
          if (edge > 0.8 && t < 0.97) return C.edge;
          if (t > 0.72 && t < 0.84 && edge > 0.15) return C.mark;
          if (t < 0.14) return C.base;
          return C.wing;
        },
        count: 16,
        segments: 8,
        caps: [false, false],
      });
    }
  }
  return { mesh: shape.build(), piv, kind, k };
}

/** The beat of a dragonfly: a wing goes up and down by this much (radians) about a little above flat. */
export const BEAT = { amp: 0.62, mean: 0.12, lag: 0.4, trail: 0.17 };

/**
 * The turn of the body in the world, shared by the body and the wings.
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
 * The body.
 * @param {ReturnType<typeof dragonflyShape>} shape
 * @param {object} f  the frame:
 *   - `heading`, `lift`, `bank` (radians, positive rolls the top towards the viewer), `pitch` (positive lifts the nose);
 *   - `seconds`, `salt`: the tail sways a little and the head turns;
 *   - `curl` (0 to 1): the tail bends down, to dip it in the water;
 *   - `look` (-1 to 1): the head turns to a side.
 */
export function dragonflyPose(shape, f) {
  const t = f.seconds ?? 0;
  const salt = f.salt ?? 0;
  const curl = clamp01(f.curl ?? 0);
  const look = f.look ?? 0;
  const piv = shape.piv;
  const m = new Array(J.count);
  const root = rootOf(f);
  m[J.root] = root;
  m[J.head] = mul(
    root,
    about(piv.head, chain(rotY(-0.35 * look), rotZ(-0.04 + 0.05 * Math.sin(t * 0.7 + salt)))),
  );
  let chainM = root;
  J.tail.forEach((joint, i) => {
    const sway = Math.sin(t * (1.1 + i * 0.3) + salt + i) * 0.035;
    chainM = mul(
      chainM,
      about(piv.tail[i], chain(rotY(sway), rotZ(0.03 + curl * (0.2 + 0.12 * i)))),
    );
    m[joint] = chainM;
  });
  return m;
}

/**
 * The wings, with the same frame as the body, and:
 *   - `beat`: the phase of the beat (any number; 0 to 1 is one beat), `stroke` (0 to 1: how deep, 1 by default);
 *   - `blur` (0 to 1): how much the copies of each wing show, so that a fast beat is a fan; 0 shows each wing once;
 *   - `settle` (0 to 1): the wings still and flat, out to the sides and a little forward (perched).
 */
export function dragonflyWingPose(shape, f) {
  const piv = shape.piv;
  const m = new Array(WJ.count);
  const root = rootOf(f);
  const blur = clamp01(f.blur ?? 0);
  const settle = clamp01(f.settle ?? 0);
  const stroke = (f.stroke ?? 1) * (1 - settle);
  const hidden = mul(root, scaling(0));
  for (let wing = 0; wing < 4; wing++) {
    const sd = SIDE[wing % 2];
    const hind = wing >> 1;
    for (let copy = 0; copy < COPIES; copy++) {
      const joint = WJ.of(wing, copy);
      if (copy !== 1 && blur < 0.03) {
        m[joint] = hidden;
        continue;
      }
      const phase =
        ((f.beat ?? 0) + hind * BEAT.lag + (copy - 1) * BEAT.trail * blur) * Math.PI * 2;
      const flap = BEAT.mean * (1 - settle) + -0.06 * settle + BEAT.amp * stroke * Math.sin(phase);
      const twist = 0.32 * stroke * Math.cos(phase) - settle * 0.1;
      const sweep = settle * (hind ? -0.1 : 0.22);
      m[joint] = mul(
        root,
        about(piv.root[wing], chain(rotY(sd * -sweep), rotX(-sd * flap), rotZ(twist))),
      );
    }
  }
  return m;
}
