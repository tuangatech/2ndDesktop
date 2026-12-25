// The grey heron of the lake (docs/scenes/lake-cast.md, H1): the shape of its body, and how it wades (slow steps, the foot lifted
// high), stands with its neck folded or stretched, strikes at a fish, takes off and flies with its neck pulled in and its legs
// trailing. Units are centimetres, +x is forward, y up (the ground is y = 0), z towards the viewer. It stands 95 cm tall.
import { clamp01, lerp, smooth } from '../../../shared/math.js';
import { createShape, lit, mixc, speckle, through } from './build3.js';
import {
  about,
  apply,
  chain,
  euler,
  legPose,
  norm,
  sub,
  turnBetween,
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

/** The rings of the neck at rest: a line from the chest to the head, in seven parts; a joint turns about each of the first six. */
const NECK = Array.from({ length: 8 }, (_, k) => [24 + (8 * k) / 7, 70 + (39.5 * k) / 7, 0]);

export const REST = {
  body: [0, 58, 0],
  neck: NECK.slice(0, 6),
  head: NECK[7],
  tail: [-18, 53, 0],
  arm: SIDE.map((s) => [3, 64, 5 * s]),
  fore: SIDE.map((s) => [1, 65, 24 * s]),
  hand: SIDE.map((s) => [-3, 66, 44 * s]),
  leg: SIDE.map((s) => ({
    hip: [-1, 51, 4.2 * s],
    joint: [-5.5, 23, 4.2 * s],
    end: [0, 1.2, 4.2 * s],
  })),
};

const C = {
  back: '#8795a6',
  coverts: '#a2afbd',
  flight: '#2e3641',
  belly: '#e9e7e0',
  neck: '#dcdfe0',
  streak: '#2c3036',
  crown: '#f1f0ea',
  bill: '#d9a93c',
  leg: '#a59a54',
  eye: '#e8c43a',
};

let cached = null;
export const heronShape = () => (cached ??= buildHeron());

function buildHeron() {
  const shape = createShape();
  const ring = (x, y, a, b, z = 0) => ({ p: [x, y, z], a, b });
  const fur = (p, c, k = 0.1) => lit(c, 1 - k / 2 + speckle(p, 2.5) * k);

  // ---- the body, tilted with the breast up
  shape.tube(
    [
      ring(-26, 49.5, 2.4, 3),
      ring(-17, 52.5, 7.5, 6),
      ring(-5, 57, 11, 8),
      ring(8, 61.5, 12.2, 8.4),
      ring(19, 66.5, 10.4, 7.6),
      ring(25, 71, 6.6, 5.6),
    ],
    {
      skin: [J.body, J.body, 0],
      count: 18,
      segments: 14,
      colour: (t, p) => {
        const low = smooth(clamp01((58 - p[1] + p[0] * 0.28) / 7 + 0.3));
        const back = mixc(C.back, C.coverts, smooth(clamp01(0.5 - t)) * 0.4);
        // breast streaks
        const streak = t > 0.55 && speckle(p, 2) > 0.62 && low > 0.4 ? 0.7 : 0;
        return fur(p, mixc(mixc(back, C.belly, low), C.streak, streak));
      },
    },
  );

  // ---- the neck: thin, through six joints (so that it can bend in a smooth S), and the head
  const NECK_R = [
    [5.4, 4.8],
    [4.0, 3.4],
    [3.0, 2.6],
    [2.5, 2.2],
    [2.2, 2.0],
    [2.0, 1.9],
    [1.95, 1.85],
    [2.0, 1.9],
  ];
  shape.tube(
    NECK.map((p, k) => ring(p[0], p[1], NECK_R[k][0], NECK_R[k][1])),
    {
      skin: through([J.body, ...J.neck, J.head]),
      up: [1, 0, 0],
      count: 30,
      segments: 10,
      caps: [false, false],
      colour: (t, p) => {
        // white, with a line of dark streaks down the front
        const front =
          p[0] > 0 &&
          speckle([p[0] * 1.2, p[1] * 0.9, p[2]], 1.7) > 0.55 &&
          t < 0.9 &&
          Math.abs(p[2]) < 1.4;
        return fur(p, mixc(C.neck, C.streak, front ? 0.75 : 0), 0.06);
      },
    },
  );
  shape.ellipsoid([35.2, 109.8, 0], [5.6, 2.7, 2.6], {
    skin: [J.head, J.head, 0],
    colour: (t, p) => (p[1] > 111 ? '#33383f' : C.crown),
    count: 9,
    segments: 10,
  });
  // the bill: a long dagger, a little darker on the ridge
  shape.tube(
    [
      ring(38.5, 109.3, 1.9, 1.6),
      ring(44, 108.1, 1.35, 1.1),
      ring(50, 106.8, 0.8, 0.65),
      ring(55.2, 105.6, 0.15, 0.15),
    ],
    {
      skin: [J.head, J.head, 0],
      count: 9,
      segments: 8,
      colour: (t, p) => mixc(C.bill, '#8a6f2a', smooth(clamp01((p[1] - 106.5) / 3)) * 0.6),
    },
  );
  // the eye stripe and the plumes of the crest
  for (const s of SIDE) {
    shape.tube(
      [
        ring(38.4, 110.5, 0.5, 0.45, 1.9 * s),
        ring(32.5, 111.4, 0.6, 0.5, 2.1 * s),
        ring(24, 109.4, 0.55, 0.5, 1.4 * s),
        ring(15, 104.5, 0.3, 0.3, 1 * s),
      ],
      {
        skin: [J.head, J.head, 0],
        count: 10,
        segments: 5,
        colour: '#1e2227',
      },
    );
    shape.ellipsoid([38.2, 110.5, 2.15 * s], [0.95, 0.95, 0.8], {
      skin: [J.head, J.head, 0],
      colour: C.eye,
      count: 6,
      segments: 7,
    });
    shape.ellipsoid([38.6, 110.5, 2.7 * s], [0.45, 0.45, 0.3], {
      skin: [J.head, J.head, 0],
      colour: '#0f0d0b',
      count: 5,
      segments: 6,
    });
  }

  // ---- the tail
  shape.tube([ring(-22, 52, 1.8, 4), ring(-30, 49.5, 1.2, 3), ring(-37, 47.5, 0.4, 1.6)], {
    skin: [J.tail, J.tail, 0],
    count: 6,
    segments: 6,
    colour: (t) => mixc(C.back, '#5b6674', t),
  });

  // ---- the wings folded on the flanks, and the same two spread
  for (const s of SIDE) {
    shape.tube(
      [
        ring(16, 62.5, 7.5, 1.4, 7 * s),
        ring(3, 60.5, 9, 1.6, 7.8 * s),
        ring(-12, 56, 6.8, 1.4, 6.8 * s),
        ring(-25, 50, 1.6, 1, 4.2 * s),
      ],
      {
        skin: [J.stowed, J.stowed, 0],
        count: 10,
        segments: 8,
        colour: (t, p) => {
          const rel = (60 - p[1] + (3 - p[0]) * 0.1) / 9;
          const base = mixc(C.coverts, C.back, smooth(clamp01(t * 1.3)));
          return fur(p, mixc(base, C.flight, smooth(clamp01((rel - 0.25) * 2.2)) * 0.9), 0.08);
        },
      },
    );
  }
  for (const s of SIDE) {
    const side = SIDE.indexOf(s);
    const path = [
      [3, 64, 5],
      [1, 65, 24],
      [-3, 66, 44],
      [-9, 67, 62],
      [-16, 67.5, 82],
    ];
    const chords = [11, 12.5, 11.5, 8.5, 2.5];
    const centre = (t) => 3 - 19 * t;
    shape.tube(
      path.map((p, i) => ({ p: [p[0], p[1], p[2] * s], a: 1.5 - i * 0.22, b: chords[i] })),
      {
        skin: (t) =>
          t < 0.3
            ? [J.arm[side], J.fore[side], smooth(clamp01(t / 0.3))]
            : t < 0.62
              ? [J.fore[side], J.hand[side], smooth(clamp01((t - 0.3) / 0.32))]
              : [J.hand[side], J.hand[side], 0],
        count: 18,
        segments: 8,
        colour: (t, p) => {
          const behind = centre(t) - p[0];
          const feather = smooth(clamp01((behind - 1 - 5 * (1 - t)) / 3));
          return fur(
            p,
            mixc(
              mixc(C.coverts, C.back, clamp01(t * 1.2)),
              C.flight,
              feather * (t > 0.12 ? 1 : 0.4),
            ),
            0.08,
          );
        },
      },
    );
  }

  // ---- the legs: a long thigh with a backward heel, a bare lower leg, and a foot of four long toes
  for (const s of SIDE) {
    const side = SIDE.indexOf(s);
    const r = REST.leg[side];
    shape.tube(
      [
        { p: r.hip, a: 4.2, b: 4 },
        { p: [-3, 38, r.hip[2]], a: 2.3, b: 2.1 },
        { p: r.joint, a: 1.5, b: 1.5 },
      ],
      {
        skin: [J.thigh[side], J.thigh[side], 0],
        count: 8,
        segments: 8,
        up: [1, 0, 0],
        caps: [false, false],
        colour: (t) => mixc(C.belly, C.leg, smooth(clamp01((t - 0.35) * 2.5))),
      },
    );
    shape.tube(
      [
        { p: r.joint, a: 1.5, b: 1.5 },
        { p: [(r.joint[0] + r.end[0]) / 2, 12, r.joint[2]], a: 1.2, b: 1.15 },
        { p: r.end, a: 1.2, b: 1.2 },
      ],
      {
        skin: [J.shin[side], J.shin[side], 0],
        count: 8,
        segments: 7,
        up: [1, 0, 0],
        colour: C.leg,
      },
    );
    const toes = [
      [11, 0.35, -0.5],
      [10, 0.4, 0.5],
      [11.5, 0.35, 0],
      [-4.5, 0.35, 0],
    ];
    toes.forEach(([length, , spread], i) => {
      const dir = i === 3 ? [-1, 0, 0] : [Math.cos(spread * 0.9), 0, Math.sin(spread * 0.9)];
      const tip = [r.end[0] + dir[0] * length, 0.5, r.end[2] + dir[2] * length];
      shape.tube(
        [
          { p: [r.end[0], 1.4, r.end[2]], a: 1.1, b: 1.1 },
          {
            p: [r.end[0] + dir[0] * length * 0.5, 0.9, r.end[2] + dir[2] * length * 0.5],
            a: 0.8,
            b: 0.85,
          },
          { p: tip, a: 0.5, b: 0.55 },
        ],
        {
          skin: [J.foot[side], J.foot[side], 0],
          count: 5,
          segments: 5,
          colour: '#8b7e43',
        },
      );
    });
  }
  return { mesh: shape.build() };
}

// ---- how a heron moves -------------------------------------------------------------------------------------------------------

export const STEP = { stride: 36, duty: 0.7, lift: 14 };

/**
 * @param {ReturnType<typeof heronShape>} shape
 * @param {object} f  the frame:
 *   - `heading`, `seconds`, `salt`, `walked` (cm), `gait` (0 standing, 1 wading);
 *   - the neck: `hunch` (0 stretched, 1 pulled in an S), `strike` (0 to 1: the neck shot forward and down), `look` (-1 to 1);
 *   - flight: `open` (0 folded, 1 spread), `beat` (phase of a wing beat), `stroke` (how deep the beats are), `pitch`, `bank`, `lift`
 *     (cm above the ground), `tuck` (0 to 1: neck pulled in and legs trailing).
 */
export function heronPose(shape, f) {
  const t = f.seconds ?? 0;
  const gait = clamp01(f.gait ?? 0);
  const heading = f.heading ?? 0;
  const open = f.open ?? 0;
  const tuck = clamp01(f.tuck ?? 0);
  const hunch = f.hunch ?? 0.5;
  const strike = clamp01(f.strike ?? 0);
  const lift = f.lift ?? 0;
  const salt = f.salt ?? 0;
  const m = new Array(J.count);
  const cycle = (f.walked ?? 0) / STEP.stride;

  // the feet
  const feet = [0, 1].map((side) => {
    const r = REST.leg[side];
    const u = (((cycle + side * 0.5) % 1) + 1) % 1;
    const reach = STEP.stride * STEP.duty * 0.5 * gait;
    let dx;
    let up = 0;
    if (u < STEP.duty) dx = reach * (1 - 2 * (u / STEP.duty));
    else {
      const sw = (u - STEP.duty) / (1 - STEP.duty);
      dx = reach * (-1 + 2 * smooth(sw));
      up = Math.sin(Math.PI * sw) * STEP.lift * gait;
    }
    return { x: r.end[0] + dx, y: 0 + up, z: r.end[2], up, stance: u < STEP.duty };
  });
  // the body is as high as the legs let it be
  let sink = 0;
  [0, 1].forEach((side) => {
    const r = REST.leg[side];
    const len =
      Math.hypot(r.joint[0] - r.hip[0], r.joint[1] - r.hip[1]) +
      Math.hypot(r.end[0] - r.joint[0], r.end[1] - r.joint[1]);
    if (!feet[side].stance) return;
    const dx = feet[side].x - r.hip[0];
    sink = Math.min(
      sink,
      Math.sqrt(Math.max(1, (len * 0.99) ** 2 - dx * dx)) - (r.hip[1] - r.end[1]),
    );
  });
  const bounce = Math.sin(cycle * Math.PI * 4) * 0.5 * gait;
  const crouch = clamp01(f.crouch ?? 0);
  const ground = chain(translate(0, lift, 0), rotY(heading));
  const root = chain(
    translate(0, sink * (open > 0.5 ? 0 : 1) + bounce - 13 * crouch, 0),
    ground,
    rotX(f.bank ?? 0),
    rotZ(f.pitch ?? 0),
  );
  // the whole body leans forward over its legs when it strikes, and when it crouches to take off
  const lean = -0.55 * strike - crouch * 0.35;
  const hip = [0, 52, 0];
  const body = chain(root, about(hip, rotZ(lean + Math.sin(t * 1.3 + salt) * 0.006)));
  m[J.root] = root;
  m[J.body] = body;
  m[J.tail] = mul(body, about(REST.tail, rotZ(-0.1 * open)));

  // the neck: an S when it is pulled in, a straight stalk when it is stretched, shot forward in a strike
  const bobWalk = Math.sin(cycle * Math.PI * 2) * 0.1 * gait;
  const look = (f.look ?? 0) * 0.25;
  // the way each part of the neck points (radians above the horizontal, forward is 0): a stalk leans a little forward; the S
  // goes forward and up from the chest, leans back in the middle and comes forward again to the head; folded in flight the S
  // is deeper; a strike shoots it forward and down
  const stalkP = [1.25, 1.3, 1.35, 1.35, 1.3, 1.2];
  const sP = [0.75, 1.3, 1.85, 1.75, 1.0, 0.1];
  const tuckP = [0.2, 1.0, 2.3, 2.4, 1.4, 0.3];
  const strikeP = [0.5, 0, -0.4, -0.7, -0.85, -0.9];
  const aim = stalkP.map((v, i) => {
    const hunched = v + (sP[i] - v) * hunch;
    const folded = hunched + (tuckP[i] - hunched) * tuck;
    return folded + (strikeP[i] - folded) * strike + bobWalk * 0.5;
  });
  const headAim = -0.2 * hunch * (1 - tuck) * (1 - strike) - 0.15 * tuck - 1.0 * strike;
  const rest = Math.atan2(39.5, 8);
  let chainM = body;
  let before = rest;
  J.neck.forEach((joint, i) => {
    chainM = mul(chainM, about(REST.neck[i], euler(0, look * 0.12, aim[i] - before)));
    before = aim[i];
    m[joint] = chainM;
  });
  const head = mul(chainM, about(REST.head, euler(0, look * 0.2, headAim - (before - rest))));
  m[J.head] = head;

  // the wings
  const zero = mul(body, scaling(0));
  m[J.stowed] = open > 0.02 ? zero : body;
  SIDE.forEach((sd, side) => {
    if (open <= 0.02) {
      m[J.arm[side]] = zero;
      m[J.fore[side]] = zero;
      m[J.hand[side]] = zero;
      return;
    }
    const phase = (f.beat ?? 0) * Math.PI * 2;
    const stroke = f.stroke ?? 0.8;
    // the stroke: the arm goes up and down, the hand follows a little late and folds on the way up
    const up = Math.sin(phase);
    const fold = 1 - Math.min(1, open);
    const flap = 0.62 * up * stroke * (1 - fold) + 0.12 + fold * 1.25;
    const arm = mul(body, about(REST.arm[side], rotX(-sd * flap)));
    const fore = mul(
      arm,
      about(REST.fore[side], rotX(-sd * (0.3 * Math.sin(phase - 0.9) * stroke + 0.04))),
    );
    const hand = mul(
      fore,
      about(
        REST.hand[side],
        chain(
          rotX(-sd * (0.35 * Math.sin(phase - 1.8) * stroke + 0.06)),
          rotZ(-0.12 * Math.cos(phase) * stroke),
        ),
      ),
    );
    m[J.arm[side]] = arm;
    m[J.fore[side]] = fore;
    m[J.hand[side]] = hand;
  });

  // the legs
  SIDE.forEach((sd, side) => {
    const r = REST.leg[side];
    const hipWorld = apply(body, r.hip);
    const flying = open > 0.02 || lift > 2;
    let foot;
    if (flying) {
      // in the air the legs trail straight back under the tail, and hang down to land
      const k = clamp01(f.dangle ?? 0);
      const trail = [-50, -4, r.hip[2] * -0.2];
      const hang = [6, -50, 0];
      const way = norm([
        lerp(trail[0], hang[0], k),
        lerp(trail[1], hang[1], k),
        lerp(trail[2], hang[2], k),
      ]);
      foot = apply(body, [r.hip[0] + way[0] * 60, r.hip[1] + way[1] * 60, r.hip[2] + way[2] * 60]);
    } else {
      foot = apply(ground, [feet[side].x, feet[side].y, feet[side].z]);
    }
    const pose = legPose(r, hipWorld, foot, turnVec(ground, flying ? [0, -1, 0] : [-1, 0, 0]));
    m[J.thigh[side]] = pose.upper;
    m[J.shin[side]] = pose.lower;
    // the foot lies flat when it is down, and the toes curl as the foot comes up; in the air it goes on in the line of the leg,
    // and reaches forward and down as the bird comes in to land
    let turn;
    if (flying) {
      const along = norm(sub(pose.end, pose.joint));
      const reach = norm(turnVec(rotY(heading), [0.85, -0.5, 0]));
      const k = clamp01(f.dangle ?? 0);
      const aim = norm([
        lerp(along[0], reach[0], k),
        lerp(along[1], reach[1], k),
        lerp(along[2], reach[2], k),
      ]);
      turn = turnBetween(turnVec(rotY(heading), [1, 0, 0]), aim);
    } else {
      turn = rotZ(feet[side].up > 0.5 ? 0.5 : 0);
    }
    m[J.foot[side]] = mul(
      translate(pose.end[0], pose.end[1], pose.end[2]),
      mul(
        flying ? mul(turn, rotY(heading)) : mul(rotY(heading), turn),
        translate(-r.end[0], -r.end[1], -r.end[2]),
      ),
    );
  });
  return m;
}
