// The mallard of the lake (docs/scenes/lake-cast.md, D1 drake, D2 hen, D3 duckling): the shape of its body, and how it floats,
// walks, dabbles and flies. Units are centimetres, +x is forward, y up (the water is at y = 0), z towards the viewer.
// A duck is 55 cm long with its bill; a duckling is a third of that.
import { clamp01, smooth } from '../../../shared/math.js';
import { createShape, lit, mixc, ramp, speckle, through } from './build3.js';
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

/** The joints of a duck: its turn in the world, the body on the water, the neck, the head, the tail, a folded wing, the open wings and the legs. */
export const J = {
  root: 0,
  body: 1,
  neck1: 2,
  neck2: 3,
  head: 4,
  tail: 5,
  stowed: 6,
  arm: [7, 10], // [left, right]: the shoulder
  fore: [8, 11], // the elbow
  hand: [9, 12], // the wrist
  thigh: [13, 16],
  shin: [14, 17],
  foot: [15, 18],
  count: 19,
};

const LEFT = 0;
const RIGHT = 1;
/** The side of the viewer (+z) is the right wing and the right leg. */
const SIDE = [-1, 1];

/** The colours: drake, hen and duckling. */
const COLOURS = {
  drake: {
    head: '#1d6b4d',
    ring: '#efeadb',
    breast: '#6f3d2b',
    flank: '#b9b6a8',
    back: '#7a7364',
    rear: '#202226',
    wing: '#8d8678',
    speculum: '#274d9c',
    bill: '#c4b236',
    leg: '#e08a34',
  },
  hen: {
    head: '#7d6347',
    ring: '#7d6347',
    breast: '#8d6f4c',
    flank: '#947552',
    back: '#6f573d',
    rear: '#5b4630',
    wing: '#7a6446',
    speculum: '#274d9c',
    bill: '#d98a2e',
    leg: '#e08a34',
  },
  duckling: {
    head: '#f0cb55',
    ring: '#f0cb55',
    breast: '#f4d56b',
    flank: '#eec650',
    back: '#8e6e34',
    rear: '#e9c04c',
    wing: '#8e6e34',
    speculum: '#8e6e34',
    bill: '#c9833a',
    leg: '#d9892f',
  },
};

/**
 * The rest pose of the mesh: where each joint turns, in the shape's coordinates (the numbers of the pose use these).
 * @param {number} k  how big (1 for a duck)
 */
/** The neck of a duckling is shorter: its points are pulled towards the base of the neck. */
const nk = (x, y, young = NECK_YOUNG) => [12 + (x - 12) * young, 10 + (y - 10) * young];
let NECK_YOUNG = 1;
function pivotsOf(k, young = false) {
  NECK_YOUNG = young ? 0.62 : 1;
  const v = (x, y, z = 0) => [x * k, y * k, z * k];
  return {
    k,
    body: v(0, 5, 0),
    neck1: v(...nk(15.5, 14.5)),
    neck2: v(...nk(18.5, 19.5)),
    head: v(...nk(21, 23.5)),
    tail: v(-19, 9),
    arm: SIDE.map((s) => v(8, 11.5, 5.5 * s)),
    fore: SIDE.map((s) => v(7, 11.5, 14 * s)),
    hand: SIDE.map((s) => v(5, 11.5, 22 * s)),
    wingTip: SIDE.map((s) => v(-5, 11.4, 38 * s)),
    leg: SIDE.map((s) => ({
      hip: v(1.5, 3, 4.6 * s),
      joint: v(1, -3.5, 4.6 * s),
      end: v(2, -8.5, 4.6 * s),
    })),
  };
}

const cache = new Map();

/**
 * The mesh of a duck at rest (built once for each kind and kept).
 * @param {'drake'|'hen'|'duckling'} kind
 */
export function duckShape(kind) {
  if (!cache.has(kind)) cache.set(kind, buildDuck(kind));
  return cache.get(kind);
}

function buildDuck(kind) {
  const young = kind === 'duckling';
  const k = young ? 0.36 : 1;
  const C = COLOURS[kind];
  const piv = pivotsOf(k, young);
  const [hx, hy] = young ? [nk(21, 23.5, 0.62)[0] - 21, nk(21, 23.5, 0.62)[1] - 23.5] : [0, 0];
  const Hp = (x, y, z = 0) => P(x + hx, y + hy, z);
  const Hring = (x, y, a, b, z = 0) => ring(x + hx, y + hy, a, b, z);
  const shape = createShape();
  const P = (x, y, z = 0) => [x * k, y * k, z * k];
  const ring = (x, y, a, b, z = 0) => ({ p: P(x, y, z), a: a * k, b: b * k });
  // the young are rounder: a bigger head and a shorter body
  const round = young ? 1.12 : 1;

  // ---- the body: one smooth tube from the tail to the breast
  const speck = (p, c, k2 = 0.16) => lit(c, 1 - k2 / 2 + speckle(p, 2.2) * k2);
  const bodyColour = (t, p) => {
    const x = p[0] / k;
    const y = p[1] / k;
    if (kind === 'drake') {
      if (x < -15) return C.rear;
      if (x > 11) return y < 8 ? C.breast : C.back;
      // the back is darker than the flank, the flank pale grey, the belly paler
      const top = smooth(clamp01((y - 7) / 5));
      return mixc(lit(C.flank, 0.98), C.back, top);
    }
    if (kind === 'hen') {
      return speck(p, mixc(C.flank, C.back, smooth(clamp01((y - 6) / 6))), 0.34);
    }
    return mixc(C.flank, C.back, smooth(clamp01((y - 5.5) / 3)));
  };
  shape.tube(
    [
      ring(-21, 10.5, 1.2, 1.6),
      ring(-16, 8.5, 4.2, 5.4),
      ring(-8, 6, 7.6 * round, 8.2 * round),
      ring(1, 5.2, 8.4 * round, 9 * round),
      ring(9, 5.6, 8 * round, 8.4 * round),
      ring(15, 7, 6.2, 6.6),
      ring(19, 9.2, 4.2, 4.2),
    ],
    { skin: [J.body, J.body, 0], colour: bodyColour, count: 22, segments: 14 },
  );

  // ---- the neck and the head
  const neckColour = ramp(C.breast === C.flank ? C.back : C.breast, C.head, 0.1, 0.55);
  const neck = (t, p) => {
    if (kind === 'drake') {
      // the green head runs down to a white ring
      if (t > 0.42) return C.head;
      if (t > 0.3) return C.ring;
      return C.breast;
    }
    return kind === 'hen' ? speck(p, C.head, 0.22) : neckColour(t);
  };
  shape.tube(
    [
      ring(12, 10, 5.2, 5.2),
      ring(...nk(15.5, 14.5), 3.9, 3.9),
      ring(...nk(18.5, 19.5), 3.1, 3.1),
      ring(...nk(21, 23.5), 3, 3),
    ],
    {
      skin: through([J.body, J.neck1, J.neck2, J.head]),
      colour: neck,
      up: [1, 0, 0],
      count: 12,
      segments: 10,
      caps: [false, false],
    },
  );
  const skull = young
    ? { c: Hp(23, 24.6), r: [5.6 * k, 4.7 * k, 4.5 * k] }
    : { c: Hp(23.5, 24.4), r: [5.4, 3.7, 3.8] };
  shape.ellipsoid(skull.c, skull.r, {
    skin: [J.head, J.head, 0],
    colour: (t, p) => (kind === 'hen' ? speck(p, C.head, 0.22) : C.head),
    count: 11,
    segments: 12,
  });
  // the stripe over the eye of the hen and the duckling
  if (kind !== 'drake') {
    shape.tube([Hring(23.8, 26.2, 0.45, 0.55, 2.5), Hring(27.5, 25.6, 0.4, 0.5, 2.9)], {
      skin: [J.head, J.head, 0],
      colour: young ? '#7a5a2c' : '#4b3826',
      count: 4,
      segments: 5,
    });
    shape.tube([Hring(23.8, 26.2, 0.45, 0.55, -2.5), Hring(27.5, 25.6, 0.4, 0.5, -2.9)], {
      skin: [J.head, J.head, 0],
      colour: young ? '#7a5a2c' : '#4b3826',
      count: 4,
      segments: 5,
    });
  }
  // the bill: flat, wider at the tip
  const billLen = young ? 0.55 : 1;
  const bx = (x) => 27.5 + (x - 27.5) * billLen;
  shape.tube(
    [
      Hring(bx(27.5), 23.4, 1.9, 2.1),
      Hring(bx(31), 22.9, 1.35, 2.3),
      Hring(bx(34.6), 22.5, 1, 2.4),
      Hring(bx(36.4), 22.3, 0.7, 1.9),
    ],
    {
      skin: [J.head, J.head, 0],
      colour: (t) =>
        kind === 'hen' && t < 0.5 ? mixc(C.bill, '#5f4328', 0.55) : t > 0.93 ? '#2c2a24' : C.bill,
      count: 8,
      segments: 9,
    },
  );
  // the eyes
  for (const s of SIDE) {
    shape.ellipsoid(
      Hp(25.4, 25.7, 3.05 * s),
      [0.95 * k * (young ? 1.2 : 1), 0.95 * k * (young ? 1.2 : 1), 0.95 * k * (young ? 1.2 : 1)],
      {
        skin: [J.head, J.head, 0],
        colour: '#15110e',
        count: 5,
        segments: 6,
      },
    );
  }

  // ---- the tail
  shape.tube([ring(-17, 9.4, 1.2, 3.4), ring(-23, 11.3, 0.7, 2.4), ring(-27, 12.6, 0.25, 1)], {
    skin: [J.tail, J.tail, 0],
    colour: (t) =>
      kind === 'drake'
        ? mixc(C.rear, '#eeeadf', 0.8 * smooth(clamp01((t - 0.5) * 2)))
        : mixc(C.back, '#d5c8a8', t * 0.7),
    count: 7,
    segments: 6,
  });
  if (kind === 'drake') {
    // the curl of the drake's tail
    shape.tube(
      [ring(-20, 10.6, 0.8, 1.1), ring(-23.5, 12.6, 0.7, 1), ring(-24.2, 14.8, 0.5, 0.7)],
      {
        skin: [J.tail, J.tail, 0],
        colour: '#202226',
        count: 8,
        segments: 6,
      },
    );
  }

  // ---- the wings folded on the flanks, and the same two spread
  for (const s of SIDE) {
    const stowed = [
      ring(8, 8.4, 3.2, 1.5, 7.2 * s),
      ring(0, 8.4, 3.6, 1.6, 8.4 * s),
      ring(-9, 8.2, 3.1, 1.5, 7.8 * s),
      ring(-17, 9.4, 1.7, 1.1, 5.6 * s),
      ring(-22, 11, 0.5, 0.5, 3.4 * s),
    ];
    shape.tube(stowed, {
      skin: [J.stowed, J.stowed, 0],
      colour: (t, p) => {
        const y = p[1] / k;
        if (young) return C.wing;
        if (t > 0.4 && t < 0.78 && y < 8.3) return mixc(C.speculum, '#f3f1ea', y < 6.6 ? 0.75 : 0);
        return kind === 'drake' ? mixc(C.wing, C.flank, 0.4) : speck(p, C.wing, 0.3);
      },
      count: 9,
      segments: 8,
    });
  }
  if (!young) {
    for (const s of SIDE) {
      const side = SIDE.indexOf(s);
      // right wing along +z, thin (a) up and down, `b` is the chord along x
      const along = [
        P(8, 11.5, 5.5 * s),
        P(7, 11.5, 14 * s),
        P(5, 11.5, 22 * s),
        P(1, 11.5, 30 * s),
        P(-5, 11.4, 38 * s),
      ];
      const chords = [6.5, 6, 5, 4, 1.5];
      shape.tube(
        along.map((p, i) => ({ p, a: 0.9 * k * (1 - i * 0.12), b: chords[i] * k })),
        {
          skin: (t) =>
            t < 0.35
              ? [J.arm[side], J.fore[side], smooth(clamp01(t / 0.35))]
              : t < 0.65
                ? [J.fore[side], J.hand[side], smooth(clamp01((t - 0.35) / 0.3))]
                : [J.hand[side], J.hand[side], 0],
          colour: (t, p) => {
            const centre = 8 - 13 * t;
            const behind = (centre - p[0]) / k;
            if (behind > 1.8 && t > 0.1 && t < 0.55)
              return mixc(C.speculum, '#f3f1ea', behind > 4.4 ? 0.8 : 0);
            if (behind > 2.2) return lit(C.wing, 0.7);
            return kind === 'drake' ? mixc(C.wing, C.flank, 0.5) : speck(p, C.wing, 0.3);
          },
          count: 14,
          segments: 8,
          up: [0, 1, 0],
        },
      );
    }
  }

  // ---- the legs: two bones and a webbed foot
  for (const s of SIDE) {
    const side = SIDE.indexOf(s);
    const leg = piv.leg[side];
    shape.tube(
      [
        { p: leg.hip, a: 2.2 * k, b: 2.2 * k },
        {
          p: [(leg.hip[0] + leg.joint[0]) / 2, (leg.hip[1] + leg.joint[1]) / 2, leg.hip[2]],
          a: 1.2 * k,
          b: 1.3 * k,
        },
        { p: leg.joint, a: 0.8 * k, b: 0.8 * k },
      ],
      {
        skin: [J.thigh[side], J.thigh[side], 0],
        colour: C.leg,
        count: 6,
        segments: 6,
        up: [1, 0, 0],
      },
    );
    shape.tube(
      [
        { p: leg.joint, a: 0.8 * k, b: 0.8 * k },
        { p: leg.end, a: 0.55 * k, b: 0.7 * k },
      ],
      {
        skin: [J.shin[side], J.shin[side], 0],
        colour: C.leg,
        count: 4,
        segments: 6,
        up: [1, 0, 0],
      },
    );
    // the foot: three toes joined by a web, flat
    const f = leg.end;
    const web = [
      { p: [f[0] + 0.5 * k, f[1], f[2]], a: 0.3 * k, b: 0.8 * k },
      { p: [f[0] + 4 * k, f[1] - 0.2 * k, f[2]], a: 0.22 * k, b: 3.4 * k },
      { p: [f[0] + 7.4 * k, f[1] - 0.3 * k, f[2]], a: 0.2 * k, b: 1.3 * k },
    ];
    shape.tube(web, {
      skin: [J.foot[side], J.foot[side], 0],
      colour: lit(C.leg, 0.92),
      count: 6,
      segments: 6,
      up: [0, 0, 1],
    });
  }

  const mesh = shape.build();
  return { mesh, piv, kind, young, k };
}

// ---- how a duck moves ------------------------------------------------------------------------------------------------------

/**
 * The pose of a duck: the transform of each joint.
 * @param {ReturnType<typeof duckShape>} shape
 * @param {object} f  the frame:
 *   - `heading` (radians on the ground, 0 to the right, a quarter turn towards the viewer), `bank` (roll in a turn), `pitch`;
 *   - `lift` how high the body is above the water in cm (0 floating) and `float` how deep it sits (cm down);
 *   - `bob`, `seconds`, `look` (the head turned to a side, -1 to 1), `dabble` (0 to 1, the head under the water, the tail up);
 *   - `open` (0 folded to 1 spread), `beat` (the phase of a wing beat, 0 to 1), `stroke` (how strongly it beats, 0 to 1);
 *   - `walk` the phase of a step (0 to 1) and `stride` (0 to 1, how much it walks), or `paddle` (0 to 1: the feet work under the water);
 *   - `neck` (0 pulled in, 1 stretched).
 */
export function duckPose(shape, f) {
  const { piv } = shape;
  const k = shape.k;
  const m = new Array(J.count).fill(null);
  const heading = f.heading ?? 0;
  const t = f.seconds ?? 0;
  const lift = (f.lift ?? 0) * k;
  const bob = (f.bob ?? 0) * k;
  const open = f.open ?? 0;
  const root = chain(
    translate(0, bob + lift - (f.float ?? 0) * k, 0),
    rotY(heading),
    rotX(f.bank ?? 0),
    rotZ(f.pitch ?? 0),
  );
  m[J.root] = root;
  // a duck on the water rocks a little as it paddles and breathes
  const rock = Math.sin(t * 1.7 + (f.salt ?? 0)) * 0.012;
  const body = chain(root, about(piv.body, mul(rotZ(rock + (f.dabble ?? 0) * -0.55), rotX(0))));
  m[J.body] = body;
  m[J.tail] = mul(body, about(piv.tail, rotZ((f.dabble ?? 0) * 0.5 + Math.sin(t * 0.9) * 0.05)));
  // the neck: an S when it swims, stretched up when it looks round, down when it feeds
  const stretch = f.neck ?? 0.4;
  const dab = f.dabble ?? 0;
  const look = f.look ?? 0;
  const n1 = mul(body, about(piv.neck1, euler(0, look * 0.25, -0.25 + stretch * 0.25 - dab * 1.4)));
  const n2 = mul(n1, about(piv.neck2, euler(0, look * 0.4, 0.1 - stretch * 0.1 - dab * 0.7)));
  const hd = mul(
    n2,
    about(piv.head, euler(0, look * 0.7, 0.05 - dab * 0.3 + Math.sin(t * 0.8 + 1) * 0.03)),
  );
  m[J.neck1] = n1;
  m[J.neck2] = n2;
  m[J.head] = hd;
  // the wings
  m[J.stowed] = open > 0.02 ? mul(body, scaling(0)) : body;
  for (const side of [LEFT, RIGHT]) {
    const s = SIDE[side];
    if (open <= 0.02) {
      const z = mul(body, scaling(0));
      m[J.arm[side]] = z;
      m[J.fore[side]] = z;
      m[J.hand[side]] = z;
      continue;
    }
    const beat = f.beat ?? 0;
    const stroke = f.stroke ?? 0;
    const down = Math.sin(beat * Math.PI * 2); // + a wing up, - a wing down
    const flap = down * 0.9 * stroke;
    const arm = mul(body, about(piv.arm[side], rotX(-s * flap * 0.6)));
    const fore = mul(
      arm,
      about(piv.fore[side], rotX(-s * (flap * 0.3 + 0.12 * Math.sin(beat * Math.PI * 2 - 1.2)))),
    );
    const hand = mul(
      fore,
      about(
        piv.hand[side],
        rotX(-s * (flap * 0.45 + 0.28 * Math.sin(beat * Math.PI * 2 - 2.3) * stroke)),
      ),
    );
    m[J.arm[side]] = arm;
    m[J.fore[side]] = fore;
    m[J.hand[side]] = hand;
  }
  // the legs
  for (const side of [LEFT, RIGHT]) {
    const rest = piv.leg[side];
    const hipWorld = apply(body, rest.hip);
    let foot;
    const phase = (f.walk ?? 0) + (side === LEFT ? 0 : 0.5);
    const stride = f.stride ?? 0;
    const flying = open > 0.5;
    if (flying) {
      // tucked back under the tail
      foot = apply(body, [rest.hip[0] - 9 * k, rest.hip[1] - 1.5 * k, rest.hip[2]]);
    } else if (stride > 0.02) {
      // a waddle: the foot goes under and then forward, lifting in the swing
      const u = ((phase % 1) + 1) % 1;
      const stance = 0.62;
      const reach = 4.5 * k * stride;
      let fx;
      let fy = 0;
      if (u < stance) fx = reach * (1 - 2 * (u / stance));
      else {
        const sw = (u - stance) / (1 - stance);
        fx = reach * (-1 + 2 * smooth(sw));
        fy = Math.sin(sw * Math.PI) * 2.6 * k * stride;
      }
      foot = apply(rotY(heading), [rest.hip[0] + fx + 2 * k, fy, rest.hip[2]]); // the ground is y = 0
    } else {
      // floating or standing: the feet paddle slowly under the water, or stand
      const pad = f.paddle ?? 0;
      const u = (phase % 1) * Math.PI * 2;
      foot = apply(body, [
        rest.end[0] + Math.sin(u) * 3 * k * pad,
        rest.end[1] + 0.6 * k * Math.cos(u) * pad,
        rest.end[2],
      ]);
    }
    const pose = legPose(rest, hipWorld, foot, turnVec(body, [-1, 0, 0]));
    m[J.thigh[side]] = pose.upper;
    m[J.shin[side]] = pose.lower;
    // the foot lies flat on the ground in a stance, trailing in the swing or in the air
    const toeUp = flying ? 0.35 : 0;
    m[J.foot[side]] = mul(
      translate(pose.end[0], pose.end[1], pose.end[2]),
      mul(rotY(heading), mul(rotZ(toeUp), translate(-rest.end[0], -rest.end[1], -rest.end[2]))),
    );
  }
  return m;
}
