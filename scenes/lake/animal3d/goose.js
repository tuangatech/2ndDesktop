// The Canada goose of the lake (docs/scenes/lake-cast.md, G1): the shape of its body, and how it flies (a slow deep beat with
// the neck held out straight, the feet tucked back), glides, comes in to land (wings cupped, feet forward) and floats. Units are
// centimetres, +x is forward, y up (the ground is y = 0), z towards the viewer. It is 100 cm long with its neck, 75 cm to the
// back of the head when it stands, with a wingspan of 170 cm.
import { clamp01, lerp, smooth } from '../../../shared/math.js';
import { createShape, lit, mixc, speckle, through } from './build3.js';
import {
  about,
  apply,
  chain,
  euler,
  legPose,
  mul,
  rotX,
  rotY,
  rotZ,
  scaling,
  translate,
  turnVec,
} from './math3.js';

export const J = {
  root: 0,
  body: 1,
  neck: [2, 3, 4, 5, 6, 7],
  head: 8,
  tail: 9,
  stowed: 10,
  arm: [11, 14],
  fore: [12, 15],
  hand: [13, 16],
  thigh: [17, 20],
  shin: [18, 21],
  foot: [19, 22],
  count: 23,
};
const SIDE = [-1, 1];
const TAU = Math.PI * 2;

/** The rings of the neck at rest: a line from the chest to the head, in seven parts; a joint turns about each of the first six. */
const NECK = Array.from({ length: 8 }, (_, k) => [24 + (22 * k) / 7, 41 + (36 * k) / 7, 0]);
const NECK_REST = Math.atan2(36, 22);

export const REST = {
  centre: [0, 33, 0],
  neck: NECK.slice(0, 6),
  head: NECK[7],
  tail: [-30, 36, 0],
  arm: SIDE.map((s) => [4, 43, 8 * s]),
  fore: SIDE.map((s) => [2, 44, 28 * s]),
  hand: SIDE.map((s) => [-4, 44, 50 * s]),
  leg: SIDE.map((s) => ({
    hip: [0, 28, 6.4 * s],
    joint: [-3.5, 15, 6.4 * s],
    end: [0, 1.4, 6.4 * s],
  })),
};

const C = {
  head: '#1c1b1b',
  chin: '#ece9e0',
  back: '#6b5a46',
  backDark: '#5a4b39',
  coverts: '#7d6c58',
  flight: '#37322b',
  breast: '#d7cfbf',
  flank: '#a69783',
  under: '#cfcbc0',
  underFlight: '#7f7b72',
  rump: '#efede6',
  tail: '#222120',
  bill: '#1a1918',
  leg: '#2a2826',
  eye: '#120f0d',
};

let cached = null;
export const gooseShape = () => (cached ??= buildGoose());

function buildGoose() {
  const shape = createShape();
  const ring = (x, y, a, b, z = 0) => ({ p: [x, y, z], a, b });
  const fur = (p, c, k = 0.1) => lit(c, 1 - k / 2 + speckle(p, 2.4) * k);

  // ---- the body: one smooth tube from the tail to the breast
  shape.tube(
    [
      ring(-30, 37.5, 3, 4.2),
      ring(-22, 36.5, 8, 8.4),
      ring(-8, 33.5, 12, 11.6),
      ring(8, 32.5, 13, 12.2),
      ring(19, 35, 11.4, 10.4),
      ring(27, 41, 7.8, 7.2),
    ],
    {
      skin: [J.body, J.body, 0],
      count: 22,
      segments: 16,
      colour: (t, p) => {
        const [x, y] = p;
        // pale below, brown above: the line of the flank sits low on the side
        const low = smooth(clamp01((34.5 - y + x * 0.04) / 6 + 0.1));
        const flank = mixc(C.flank, C.breast, smooth(clamp01((31 - y) / 5)));
        let c = mixc(C.back, flank, low);
        c = mixc(c, C.backDark, smooth(clamp01((y - 38) / 6)) * 0.5);
        // the white band over the tail, and the white under it
        if (x < -21) c = mixc(c, C.rump, smooth(clamp01((-21 - x) / 2.5)) * (y > 33 ? 1 : 0.9));
        // the black of the neck runs down to the chest
        c = mixc(c, C.head, smooth(clamp01((x - 21) / 3)) * smooth(clamp01((y - 35) / 2)));
        return fur(p, c, 0.12);
      },
    },
  );

  // ---- the neck: long, through six joints so that it can lie in an S or stretch out straight, and the head
  const NECK_R = [
    [6.4, 5.8],
    [4.8, 4.2],
    [3.8, 3.4],
    [3.2, 2.9],
    [2.8, 2.6],
    [2.6, 2.45],
    [2.55, 2.4],
    [2.65, 2.5],
  ];
  shape.tube(
    NECK.map((p, k) => ring(p[0], p[1], NECK_R[k][0], NECK_R[k][1])),
    {
      skin: through([J.body, ...J.neck, J.head]),
      up: [1, 0, 0],
      count: 30,
      segments: 12,
      caps: [false, false],
      colour: (t, p) => fur(p, C.head, 0.05),
    },
  );
  shape.ellipsoid([47.8, 78, 0], [5.6, 2.9, 2.75], {
    skin: [J.head, J.head, 0],
    colour: (t, p) => fur(p, C.head, 0.03),
    count: 9,
    segments: 12,
  });
  // the bill: short and flat, black
  shape.tube(
    [
      ring(51.4, 77.6, 2.2, 2.5),
      ring(55.6, 77.1, 1.8, 2.2),
      ring(59, 76.8, 1.4, 1.7),
      ring(61.2, 76.6, 0.7, 1),
    ],
    {
      skin: [J.head, J.head, 0],
      count: 8,
      segments: 9,
      colour: (t) => mixc(C.bill, '#3a3835', smooth(clamp01((t - 0.8) * 5)) * 0.5),
    },
  );
  // the white chinstrap, a patch on each cheek that meets under the chin, and the eyes
  for (const s of SIDE) {
    shape.ellipsoid([47.6, 76.7, 2.2 * s], [3.8, 1.9, 0.9], {
      skin: [J.head, J.head, 0],
      colour: C.chin,
      count: 7,
      segments: 8,
    });
    shape.ellipsoid([51.2, 79.1, 2.3 * s], [0.85, 0.85, 0.7], {
      skin: [J.head, J.head, 0],
      colour: C.eye,
      count: 5,
      segments: 6,
    });
  }
  shape.ellipsoid([46.8, 75.4, 0], [3.6, 0.9, 2.1], {
    skin: [J.head, J.head, 0],
    colour: C.chin,
    count: 6,
    segments: 8,
  });

  // ---- the tail: short and black
  shape.tube([ring(-28, 37.5, 1.6, 4.4), ring(-36, 36.5, 1.1, 3.6), ring(-42, 35.5, 0.4, 1.6)], {
    skin: [J.tail, J.tail, 0],
    count: 6,
    segments: 7,
    colour: (t) => mixc(C.tail, '#34312d', t),
  });

  // ---- the wings folded on the flanks, and the same two spread
  for (const s of SIDE) {
    shape.tube(
      [
        ring(16, 41, 8, 1.5, 10 * s),
        ring(2, 39, 9.8, 1.7, 11.6 * s),
        ring(-14, 36.5, 8, 1.5, 10.6 * s),
        ring(-31, 35, 1.8, 1.1, 5.4 * s),
      ],
      {
        skin: [J.stowed, J.stowed, 0],
        count: 10,
        segments: 8,
        colour: (t, p) => {
          const down = smooth(clamp01((38.5 - p[1]) / 7));
          const base = mixc(C.coverts, C.back, smooth(clamp01(t * 1.3)) * 0.6);
          return fur(p, mixc(base, C.flight, down * smooth(clamp01((t - 0.15) * 2.5)) * 0.9), 0.1);
        },
      },
    );
  }
  for (const s of SIDE) {
    const side = SIDE.indexOf(s);
    const path = [
      [4, 43, 8],
      [2, 44, 28],
      [-4, 44, 50],
      [-11, 43.6, 70],
      [-16, 43.2, 82],
    ];
    const chords = [12.5, 13.5, 10.5, 7, 1.8];
    const thick = [2.4, 1.9, 1.3, 0.8, 0.4];
    const centre = (t) => 4 - 21 * t;
    shape.tube(
      path.map((p, i) => ({ p: [p[0], p[1], p[2] * s], a: thick[i], b: chords[i] })),
      {
        skin: (t) =>
          t < 0.3
            ? [J.arm[side], J.fore[side], smooth(clamp01(t / 0.3))]
            : t < 0.62
              ? [J.fore[side], J.hand[side], smooth(clamp01((t - 0.3) / 0.32))]
              : [J.hand[side], J.hand[side], 0],
        count: 22,
        segments: 10,
        colour: (t, p) => {
          const behind = centre(t) - p[0];
          const feather = smooth(clamp01((behind - 2.5 - 3 * (1 - t)) / 3));
          const top = mixc(
            mixc(C.coverts, C.back, clamp01(t * 1.2) * 0.5),
            C.flight,
            feather * 0.95,
          );
          // the face under the wing is pale grey with dark flight feathers
          const below = smooth(clamp01((44 - p[1]) / 0.8 + 0.5));
          return fur(p, mixc(top, mixc(C.under, C.underFlight, feather * 0.85), below), 0.08);
        },
      },
    );
    // the long feathers of the wing tip, spread a little like fingers
    for (let i = 0; i < 5; i++) {
      const tip = [-14 - i * 4.2, 43.2 - i * 0.1, (86 - i * 4.8) * s];
      const root = [-6 - i * 1.6, 43.9, (52 + i * 1.6) * s];
      const mid = [(root[0] + tip[0]) / 2 + 1.2, 43.7, (root[2] + tip[2]) / 2];
      shape.tube(
        [
          { p: root, a: 0.42, b: 2.1 },
          { p: mid, a: 0.32, b: 1.8 },
          { p: tip, a: 0.15, b: 0.9 },
        ],
        {
          skin: [J.hand[side], J.hand[side], 0],
          count: 8,
          segments: 6,
          colour: (t, p) => fur(p, mixc(C.flight, '#2c2822', i / 5), 0.06),
          caps: [false, true],
        },
      );
    }
  }

  // ---- the legs: a short thigh in the body, a bare lower leg, and a webbed foot
  for (const s of SIDE) {
    const side = SIDE.indexOf(s);
    const r = REST.leg[side];
    shape.tube(
      [
        { p: r.hip, a: 3.6, b: 3.6 },
        { p: [-1.6, 22, r.hip[2]], a: 2.3, b: 2.1 },
        { p: r.joint, a: 1.5, b: 1.5 },
      ],
      {
        skin: [J.thigh[side], J.thigh[side], 0],
        count: 7,
        segments: 8,
        up: [1, 0, 0],
        caps: [false, false],
        colour: (t) => mixc(C.flank, C.leg, smooth(clamp01((t - 0.3) * 2.5))),
      },
    );
    shape.tube(
      [
        { p: r.joint, a: 1.5, b: 1.5 },
        { p: [(r.joint[0] + r.end[0]) / 2, 8, r.joint[2]], a: 1.1, b: 1.2 },
        { p: r.end, a: 1.4, b: 1.6 },
      ],
      {
        skin: [J.shin[side], J.shin[side], 0],
        count: 8,
        segments: 7,
        up: [1, 0, 0],
        colour: C.leg,
      },
    );
    // the foot: three toes joined by a web, flat
    const e = r.end;
    shape.tube(
      [
        { p: [e[0] + 0.6, 1.1, e[2]], a: 0.4, b: 1.4 },
        { p: [e[0] + 5.6, 0.9, e[2]], a: 0.28, b: 3.4 },
        { p: [e[0] + 10.6, 0.8, e[2]], a: 0.22, b: 1.8 },
      ],
      {
        skin: [J.foot[side], J.foot[side], 0],
        count: 7,
        segments: 6,
        colour: lit(C.leg, 1.1),
      },
    );
  }
  return { mesh: shape.build() };
}

// ---- how a goose moves -------------------------------------------------------------------------------------------------------

/**
 * @param {ReturnType<typeof gooseShape>} shape
 * @param {object} f  the frame:
 *   - `heading`, `seconds`, `salt`, `bank` (roll in a turn), `pitch` (nose up), `lift` (cm above the ground), `float` (cm it
 *     sits down in the water; the water is at y = 0 of the box);
 *   - the neck: `neck` (0 an S as it floats, 1 stretched out straight in flight), `alert` (0 to 1: held up straight), `look` (-1 to 1);
 *   - the wings: `open` (0 folded on the flanks, 1 spread), `beat` (the phase of a beat, 0 to 1), `stroke` (how deep the beats
 *     are: 0 holds them out in a glide), `cup` (0 to 1: raised and curved to brake as it comes in to land);
 *   - the legs: `dangle` (0 tucked back under the tail, 1 hanging forward to land).
 */
export function goosePose(shape, f) {
  const t = f.seconds ?? 0;
  const heading = f.heading ?? 0;
  const open = f.open ?? 0;
  const neck = clamp01(f.neck ?? 0);
  const alert = clamp01(f.alert ?? 0);
  const look = (f.look ?? 0) * 0.25;
  const cup = clamp01(f.cup ?? 0);
  const salt = f.salt ?? 0;
  const stroke = f.stroke ?? 0.8;
  const phase = (f.beat ?? 0) * TAU;
  const spread = open > 0.02;
  const m = new Array(J.count);

  // the body sinks a little on the upstroke and rises on the downstroke
  const heave = spread ? -0.9 * stroke * Math.sin(phase - 0.3) : 0;
  const spin = chain(rotY(heading), rotX(f.bank ?? 0), rotZ(f.pitch ?? 0));
  const root = chain(
    translate(0, (f.lift ?? 0) - (f.float ?? 0) + heave, 0),
    rotY(heading),
    about(REST.centre, chain(rotX(f.bank ?? 0), rotZ(f.pitch ?? 0))),
  );
  const rock = spread ? 0 : Math.sin(t * 1.5 + salt) * 0.012;
  const body = chain(root, about(REST.centre, rotZ(rock)));
  m[J.root] = root;
  m[J.body] = body;
  m[J.tail] = mul(body, about(REST.tail, rotZ(0.1 * cup - 0.05 * neck)));

  // the neck: the way each part of it points (radians above the horizontal, forward is 0)
  const floatP = [0.8, 1.3, 1.5, 1.45, 1.15, 0.7];
  const alertP = [1.2, 1.45, 1.5, 1.5, 1.45, 1.35];
  const flyP = [0.32, 0.2, 0.1, 0.05, 0.02, 0.0];
  const aim = floatP.map((v, i) => {
    const raised = v + (alertP[i] - v) * alert;
    return raised + (flyP[i] - raised) * neck + Math.sin(phase + i * 0.5) * 0.02 * stroke * neck;
  });
  const headAim = (-0.3 * (1 - alert) - 0.1 * alert) * (1 - neck) + 0.02 * neck;
  let chainM = body;
  let before = NECK_REST;
  J.neck.forEach((joint, i) => {
    chainM = mul(chainM, about(REST.neck[i], euler(0, look * 0.12, aim[i] - before)));
    before = aim[i];
    m[joint] = chainM;
  });
  m[J.head] = mul(chainM, about(REST.head, euler(0, look * 0.2, headAim - (before - NECK_REST))));

  // the wings
  const zero = mul(body, scaling(0));
  m[J.stowed] = spread ? zero : body;
  SIDE.forEach((sd, side) => {
    if (!spread) {
      m[J.arm[side]] = zero;
      m[J.fore[side]] = zero;
      m[J.hand[side]] = zero;
      return;
    }
    // the arm goes up and down, the hand follows a little late, and on the way up the wing folds back at the wrist
    const up = Math.sin(phase);
    const flap = 0.48 * up * stroke + 0.1 + 0.5 * cup;
    const arm = mul(body, about(REST.arm[side], rotX(-sd * flap)));
    const fore = mul(
      arm,
      about(
        REST.fore[side],
        chain(
          rotX(-sd * (0.26 * Math.sin(phase - 0.9) * stroke + 0.04 + 0.22 * cup)),
          rotY(sd * 0.1 * cup),
        ),
      ),
    );
    const hand = mul(
      fore,
      about(
        REST.hand[side],
        chain(
          rotX(-sd * (0.34 * Math.sin(phase - 1.8) * stroke + 0.07 - 0.25 * cup)),
          rotY(sd * (0.22 * Math.max(0, up) * stroke + 0.3 * cup)),
          rotZ(-0.1 * Math.cos(phase) * stroke),
        ),
      ),
    );
    m[J.arm[side]] = arm;
    m[J.fore[side]] = fore;
    m[J.hand[side]] = hand;
  });

  // the legs: tucked back under the tail in flight, hanging forward to land, in the water as it floats
  const dangle = clamp01(f.dangle ?? 0);
  SIDE.forEach((sd, side) => {
    const r = REST.leg[side];
    const hipWorld = apply(body, r.hip);
    let toe = 0;
    let foot;
    let pole = [-1, 0, 0];
    if (spread || (f.lift ?? 0) > 2) {
      const tucked = [r.hip[0] - 24, r.hip[1] - 6, r.hip[2] * 0.8];
      const hung = [r.hip[0] + 11, r.hip[1] - 23.5, r.hip[2]];
      foot = apply(body, [
        lerp(tucked[0], hung[0], dangle),
        lerp(tucked[1], hung[1], dangle),
        lerp(tucked[2], hung[2], dangle),
      ]);
      pole = [lerp(0, -1, dangle), lerp(-1, -0.3, dangle), 0];
      toe = lerp(0.9, -0.5, dangle);
    } else {
      const paddle = (f.paddle ?? 0) * Math.sin(t * 3 + side * Math.PI + salt);
      foot = apply(body, [r.end[0] + 3 * paddle, r.end[1] + 0.8 * paddle, r.end[2]]);
    }
    const pose = legPose(r, hipWorld, foot, turnVec(spin, pole));
    m[J.thigh[side]] = pose.upper;
    m[J.shin[side]] = pose.lower;
    m[J.foot[side]] = mul(
      translate(pose.end[0], pose.end[1], pose.end[2]),
      mul(spin, mul(rotZ(toe), translate(-r.end[0], -r.end[1], -r.end[2]))),
    );
  });
  return m;
}
