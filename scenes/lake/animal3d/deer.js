// The white-tailed deer of the lake (scenes/lake/CAST.md, E1 doe, E2 buck): the shape of its body, and how it stands,
// walks (a four-beat walk, each foot put down where it was and lifted in turn), looks up and drinks. Units are centimetres, +x
// is forward, y up (the ground is y = 0), z towards the viewer. A doe is about 150 cm long and 90 cm at the shoulder.
import { clamp01, smooth } from '../../../shared/math.js';
import { between, createShape, lit, mixc, speckle, through } from './build3.js';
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
  translate,
  turnVec,
} from './math3.js';

export const J = {
  root: 0,
  body: 1,
  neck: [2, 3, 4, 5, 6],
  head: 7,
  ear: [8, 9],
  tail: 10,
  upper: [11, 13, 15, 17], // far hind, near hind... see LEGS
  lower: [12, 14, 16, 18],
  count: 19,
};

/** The four legs: the side (-1 is the far one, as seen from the right), fore or hind, and where it is in the walk (lateral sequence). */
export const LEGS = [
  { name: 'hind far', side: -1, fore: false, offset: 0.5 },
  { name: 'hind near', side: 1, fore: false, offset: 0 },
  { name: 'fore far', side: -1, fore: true, offset: 0.75 },
  { name: 'fore near', side: 1, fore: true, offset: 0.25 },
];

/** The rings of the neck at rest, from the shoulders to the head, in six parts; a joint turns about each of the first five. */
const NECK = Array.from({ length: 7 }, (_, k) => [35 + (23.5 * k) / 6, 88.5 + (29.5 * k) / 6, 0]);

/** The rest pose of the mesh: where each joint turns. */
export const REST = {
  body: [0, 75, 0],
  neck: NECK.slice(0, 5),
  head: NECK[6],
  ear: [-1, 1].map((s) => [58, 123, 4 * s]),
  tail: [-44, 84, 0],
  leg: LEGS.map((l) =>
    l.fore
      ? { hip: [31, 63, 7 * l.side], joint: [34, 33, 7.6 * l.side], end: [32, 0.5, 7.6 * l.side] }
      : {
          hip: [-31, 70, 7.4 * l.side],
          joint: [-37.5, 36, 7.6 * l.side],
          end: [-34, 0.5, 7.6 * l.side],
        },
  ),
};

/** How long the strides are and the feet's share of the time on the ground. */
export const GAIT = { stride: 74, duty: 0.75, lift: 7.5 };

const COATS = {
  summer: { coat: '#a97241', back: '#8a5c33', belly: '#ede4d3', lower: '#92693f', hoof: '#2b2521' },
  winter: { coat: '#80705d', back: '#6b5c4b', belly: '#d8d0c0', lower: '#74655a', hoof: '#2b2521' },
};
const cache = new Map();

/**
 * @param {number} winter  0 (the red-brown summer coat) to 1 (the grey-brown winter coat), in steps of a half
 * @param {boolean} buck  with antlers
 */
export function deerShape(winter = 0, buck = false) {
  const key = `${Math.round(winter * 2) / 2}${buck ? 'b' : 'd'}`;
  if (!cache.has(key)) cache.set(key, buildDeer(Math.round(winter * 2) / 2, buck));
  return cache.get(key);
}

function buildDeer(winter, buck) {
  const C = Object.fromEntries(
    Object.keys(COATS.summer).map((n) => [n, mixc(COATS.summer[n], COATS.winter[n], winter)]),
  );
  const shape = createShape();
  const ring = (x, y, a, b, z = 0) => ({ p: [x, y, z], a, b });
  const fur = (p, c, k = 0.12) => lit(c, 1 - k / 2 + speckle(p, 3) * k);

  // ---- the body: one barrel from the rump to the chest
  shape.tube(
    [
      ring(-45, 82.5, 6, 5.5),
      ring(-38, 80, 14, 10.5),
      ring(-26, 78.5, 16.5, 12),
      ring(-10, 77.5, 15.2, 11.2),
      ring(6, 76.5, 17.6, 12.8),
      ring(22, 77.5, 20.2, 13.8),
      ring(34, 80, 18.6, 12.6),
      ring(44, 84, 11, 8.5),
    ],
    {
      skin: [J.body, J.body, 0],
      count: 26,
      segments: 16,
      colour: (t, p) => {
        // white below the line of the chest, the back darker, the flank in the coat
        const low = smooth(clamp01((70 - p[1]) / 7));
        const top = smooth(clamp01((p[1] - 84) / 8));
        const flank = mixc(C.coat, C.back, top);
        return fur(p, mixc(flank, C.belly, low));
      },
    },
  );

  // ---- the neck, through three joints, and the head
  const NECK_R = [
    [12, 10.5],
    [10.6, 9.2],
    [9.2, 8],
    [8, 6.9],
    [7, 6],
    [6.3, 5.5],
    [5.8, 5.2],
  ];
  shape.tube(
    NECK.map((p, k) => ring(p[0], p[1], NECK_R[k][0], NECK_R[k][1])),
    {
      skin: through([J.body, ...J.neck, J.head]),
      up: [1, 0, 0],
      count: 20,
      segments: 12,
      caps: [false, false],
      colour: (t, p) => {
        const under = smooth(clamp01((78 - p[1]) / 6));
        return fur(p, mixc(mixc(C.coat, C.back, 0.4 * t), C.belly, Math.max(0, under * 0.8)));
      },
    },
  );
  // the skull and the long face
  shape.ellipsoid([62.5, 118.3, 0], [8.8, 7.2, 5.9], {
    skin: [J.head, J.head, 0],
    colour: (t, p) => fur(p, C.coat),
    count: 10,
    segments: 12,
  });
  shape.tube(
    [
      ring(66, 116.6, 5.6, 4.9),
      ring(72, 114, 4.4, 3.8),
      ring(78, 111.4, 3.5, 3.1),
      ring(84, 109, 3, 2.8),
    ],
    {
      skin: [J.head, J.head, 0],
      count: 9,
      segments: 11,
      colour: (t) =>
        t > 0.82 ? '#2a2321' : mixc(C.coat, '#e6d9c2', smooth(clamp01((t - 0.35) * 1.6))),
    },
  );
  // the eyes (large, dark), each with a pale ring round it
  for (const s of [-1, 1]) {
    shape.ellipsoid([66.5, 121.3, 4.3 * s], [1.15, 1.15, 0.9], {
      skin: [J.head, J.head, 0],
      colour: '#171210',
      count: 6,
      segments: 8,
    });
    shape.ellipsoid([66.4, 121.3, 3.9 * s], [2.1, 1.8, 0.8], {
      skin: [J.head, J.head, 0],
      colour: '#b9a98c',
      count: 6,
      segments: 8,
    });
  }
  // the ears: broad, leaning out and up
  [-1, 1].forEach((s, i) => {
    shape.tube(
      [
        { p: [57.5, 122.6, 3.6 * s], a: 1, b: 2 },
        { p: [56.4, 128, 7 * s], a: 0.7, b: 4.4 },
        { p: [54.5, 134, 10.8 * s], a: 0.55, b: 3.6 },
        { p: [53.2, 138.5, 13 * s], a: 0.3, b: 0.8 },
      ],
      {
        skin: [J.ear[i], J.ear[i], 0],
        up: [0.8, 0, 0.6 * s],
        count: 9,
        segments: 8,
        colour: (t) => mixc(C.coat, '#cdb994', smooth(clamp01((t - 0.15) * 1.5)) * 0.8),
      },
    );
  });
  if (buck) {
    for (const s of [-1, 1]) {
      const beam = [
        { p: [59.5, 124, 2.6 * s], a: 1.35, b: 1.35 },
        { p: [57, 134, 5 * s], a: 1.1, b: 1.1 },
        { p: [60, 144, 7 * s], a: 0.95, b: 0.95 },
        { p: [67, 151, 8 * s], a: 0.55, b: 0.55 },
      ];
      shape.tube(beam, {
        skin: [J.head, J.head, 0],
        colour: '#cdbb98',
        count: 8,
        segments: 6,
        up: [1, 0, 0],
      });
      shape.tube(
        [
          { p: [58, 135, 5.2 * s], a: 0.8, b: 0.8 },
          { p: [59.5, 142, 4 * s], a: 0.5, b: 0.5 },
          { p: [60, 147, 3.2 * s], a: 0.2, b: 0.2 },
        ],
        { skin: [J.head, J.head, 0], colour: '#cdbb98', count: 5, segments: 5, up: [1, 0, 0] },
      );
      shape.tube(
        [
          { p: [60.5, 144.5, 7.3 * s], a: 0.6, b: 0.6 },
          { p: [63, 150, 5.8 * s], a: 0.22, b: 0.22 },
        ],
        { skin: [J.head, J.head, 0], colour: '#cdbb98', count: 4, segments: 5, up: [1, 0, 0] },
      );
    }
  }

  // ---- the tail: brown above, white below, a flag when it is up
  shape.tube(
    [
      ring(-43, 84, 2.4, 4.4),
      ring(-49, 79, 3, 4.8),
      ring(-52.5, 71, 2.2, 3.6),
      ring(-52, 65, 0.9, 1.6),
    ],
    {
      skin: [J.tail, J.tail, 0],
      count: 8,
      segments: 8,
      up: [1, 0, 0],
      colour: (t) => (t > 0.45 ? '#f1ebe0' : mixc(C.back, '#f1ebe0', smooth(clamp01(t * 1.2)))),
    },
  );

  // ---- the legs: an upper bone and a lower bone, each from a joint to the next, ending in a cloven hoof
  LEGS.forEach((leg, i) => {
    const r = REST.leg[i];
    const upperRings = leg.fore
      ? [
          { p: r.hip, a: 6.4, b: 5.6 },
          { p: [r.hip[0] + 0.6, 50, r.hip[2]], a: 4.4, b: 3.8 },
          { p: r.joint, a: 3.1, b: 2.8 },
        ]
      : [
          { p: r.hip, a: 9, b: 6 },
          { p: [-29, 56, r.hip[2]], a: 7, b: 4.8 },
          { p: [-33.5, 46, r.hip[2]], a: 4.4, b: 3.8 },
          { p: r.joint, a: 3, b: 2.7 },
        ];
    upperRings.unshift({
      p: [r.hip[0], r.hip[1] + 6, r.hip[2]],
      a: upperRings[0].a * 0.9,
      b: upperRings[0].b * 0.9,
    });
    const upperColour = (t, p) => fur(p, mixc(C.coat, C.lower, smooth(clamp01((t - 0.35) * 1.4))));
    shape.tube(upperRings, {
      // the top of the leg is the body's own (the muscle of the shoulder or the haunch) and passes to the bone below it
      skin: (t) =>
        t < 0.6
          ? between(J.body, J.upper[i], 0.1, 0.5)(t)
          : [J.upper[i], J.lower[i], 0.5 * smooth(clamp01((t - 0.75) / 0.25))],
      count: 12,
      segments: 10,
      up: [1, 0, 0],
      caps: [true, false],
      colour: upperColour,
    });
    const hoofTop = 7;
    shape.tube(
      [
        { p: r.joint, a: 2.8, b: 2.5 },
        { p: [(r.joint[0] + r.end[0]) / 2, 20, r.joint[2]], a: 1.9, b: 1.7 },
        { p: [r.end[0], hoofTop + 3, r.end[2]], a: 1.8, b: 1.7 },
        { p: [r.end[0] + 0.4, hoofTop, r.end[2]], a: 2.1, b: 2.0 },
        { p: [r.end[0] + 1.2, 2.2, r.end[2]], a: 2.4, b: 2.2 },
        { p: [r.end[0] + 1.6, 0.6, r.end[2]], a: 2.3, b: 1.9 },
      ],
      {
        skin: (t) => [J.upper[i], J.lower[i], 0.5 + 0.5 * smooth(clamp01(t / 0.2))],
        count: 12,
        segments: 8,
        up: [1, 0, 0],
        caps: [false, true],
        colour: (t, p) =>
          p[1] < hoofTop ? C.hoof : fur(p, mixc(C.lower, C.coat, smooth(clamp01(1 - t * 1.4)))),
      },
    );
  });
  const mesh = shape.build();
  return { mesh, buck, winter };
}

// ---- how a deer moves --------------------------------------------------------------------------------------------------------

/**
 * Grazing (the owner, 2026-12-29: head and shoulders down, the legs straight): how far the body tips forward about the hind
 * legs (radians), the way each joint of the neck points (radians above the horizontal) and the head, at full `graze`.
 */
export const GRAZE = Object.freeze({
  pitch: 0.08,
  /** How far ahead the fore feet stand (cm; the second leg a little less), so that the legs stay straight as the shoulders go down. */
  reach: 13,
  /** How much each joint of the neck lengthens (cm): the neck reaches a little further to the grass. */
  stretch: 7,
  /** The neck is one smooth line down from the withers, with no hump (radians above the horizontal, joint by joint). */
  neck: [-0.35, -0.6, -0.8, -0.95, -1.05],
  head: 1.4,
});

/**
 * Drinking: the same bowed neck as grazing, a little lower, with the fore legs apart (one ahead, one behind, both straight)
 * and the weight on the hind legs. A deer does not kneel at the water.
 */
export const DRINK = Object.freeze({ pitch: 0.1, ahead: [24, -20], stretch: 9, head: 1.45 });

/** The walking speed that the strides are made for (cm a second). */
export const WALK_SPEED = 80;

/**
 * @param {ReturnType<typeof deerShape>} shape
 * @param {object} f  the frame:
 *   - `heading` (radians on the ground), `seconds`, `salt` (so that two deer are not in step);
 *   - `walked` how far it has gone (cm) and `gait` (0 standing, 1 walking at `WALK_SPEED`);
 *   - `lower` (0 head up, 1 muzzle to the water: the fore legs splay and the chest goes down) and `graze` (0 head up, 1 head
 *     and shoulders down to the grass with the legs still straight; `lower` wins where both are given), and `alert` (0 to 1: head high and the ears forward, tail up), `look` (-1 to 1:
 *     the head turned to a side), `turn` (how fast it turns, radians a second: the head leads and the body leans into it).
 */
export function deerPose(shape, f) {
  const t = f.seconds ?? 0;
  const gait = clamp01(f.gait ?? 0);
  const heading = f.heading ?? 0;
  const lower = f.lower ?? 0;
  const grazeIn = f.graze ?? 0;
  const alert = f.alert ?? 0;
  const salt = f.salt ?? 0;
  const turn = f.turn ?? 0;
  const m = new Array(J.count);
  const cycle = (f.walked ?? 0) / GAIT.stride;

  // where each foot is, in the frame of the body (x forward): in a stance it is put down and goes back at the speed of the
  // body, in a swing it lifts and comes forward again; standing, it is where it was at rest
  const reach = GAIT.stride * GAIT.duty * 0.5 * gait;
  const drinkStance = smooth(clamp01(lower));
  const drink = drinkStance;
  // grazing: the neck and the head go down like a drinker's, but the legs stay straight and the fore feet stand a little ahead
  const graze = smooth(clamp01(grazeIn)) * (1 - drink);
  const bowed = drink + graze;
  const feet = LEGS.map((leg, i) => {
    const rest = REST.leg[i];
    const u = (((cycle + leg.offset) % 1) + 1) % 1;
    let dx;
    let lift = 0;
    if (u < GAIT.duty) dx = reach * (1 - 2 * (u / GAIT.duty));
    else {
      const sw = (u - GAIT.duty) / (1 - GAIT.duty);
      dx = reach * (-1 + 2 * smooth(sw));
      lift = Math.sin(Math.PI * sw) ** 0.8 * GAIT.lift * gait;
    }
    // a grazing deer's fore feet stand ahead of the leg: the shoulders are lower there, so the leg leans and stays straight
    const ahead = leg.fore
      ? GRAZE.reach * (i === 2 ? 1 : 0.85) * graze + DRINK.ahead[i === 2 ? 0 : 1] * drinkStance
      : 0;
    const x = rest.end[0] + dx;
    return {
      x: x + ahead,
      underBody: x,
      y: rest.end[1] - 0.5 + lift,
      z: rest.end[2],
      stance: u < GAIT.duty,
      lift,
    };
  });

  // the body is as high as the legs allow: no leg is stretched past its length, so it rises over a leg that stands straight
  // and sinks between two
  let height = 0;
  LEGS.forEach((leg, i) => {
    const rest = REST.leg[i];
    const len =
      Math.hypot(
        ...[rest.joint[0] - rest.hip[0], rest.joint[1] - rest.hip[1], rest.joint[2] - rest.hip[2]],
      ) +
      Math.hypot(
        ...[rest.end[0] - rest.joint[0], rest.end[1] - rest.joint[1], rest.end[2] - rest.joint[2]],
      );
    if (!feet[i].stance && feet[i].lift > 0.5) return;
    const dx = feet[i].underBody - rest.hip[0]; // the lean of a grazer's legs is made by the tipped shoulders, not by a sink
    const cap = Math.sqrt(Math.max(1, (len * 0.992) ** 2 - dx * dx)) - (rest.hip[1] - rest.end[1]);
    height = Math.min(height, cap);
  });
  const sink = Math.min(0, height);
  // rock and bob: weight shifts over the stance legs, the chest dips as a fore leg takes the weight
  const rock = Math.sin(cycle * Math.PI * 2 + 0.6) * 0.022 * gait;
  const pitchWalk = Math.sin(cycle * Math.PI * 4 + 0.3) * 0.018 * gait;
  const breathe = Math.sin(t * 1.5 + salt) * 0.004;
  // to drink or graze: the body tips forward about the hind legs and the shoulders go down; the legs stay straight
  const pitch = -DRINK.pitch * drink - GRAZE.pitch * graze + pitchWalk + breathe - turn * 0.0;
  const bank = rock + Math.max(-0.07, Math.min(0.07, turn * 0.09)) * gait;
  const ground = rotY(heading);
  const root = chain(translate(0, sink, 0), ground);
  const hindPivot = [-31, 70, 0];
  const body = chain(root, about(hindPivot, mul(rotZ(pitch), rotX(bank))));
  m[J.root] = root;
  m[J.body] = body;

  // the neck and the head: the neck makes a smooth arc, bending more as the head goes down to the water
  const nodWalk = Math.sin(cycle * Math.PI * 2 + 1.1) * 0.05 * gait;
  const glance = (f.look ?? 0) * 0.5;
  // the way each part of the neck points (radians above the horizontal; forward is 0): at rest it leans forward and up, alert it is
  // held higher; drinking it reaches forward and down in an arc, and the head goes on down to the water
  const restP = [0.84, 0.92, 0.98, 0.94, 0.88];
  const alertP = [0.95, 1.08, 1.2, 1.28, 1.25];
  const aim = restP.map((v, i) => {
    const raised = v + (alertP[i] - v) * alert;
    return raised + (GRAZE.neck[i] - raised) * bowed + nodWalk * (0.3 + 0.1 * i);
  });
  const headAim =
    -0.1 +
    0.1 * alert -
    DRINK.head * drink -
    GRAZE.head * graze +
    (1 - bowed) * Math.sin(t * 0.7 + salt) * 0.02;
  // lowering the head to the water the neck stretches a little further than at rest (it is a few centimetres a joint)
  const rest = Math.atan2(29.5, 23.5);
  const stretch = DRINK.stretch * drink + GRAZE.stretch * graze;
  const reachBy = [Math.cos(rest) * stretch, Math.sin(rest) * stretch, 0];
  let chainM = body;
  let before = rest;
  J.neck.forEach((joint, i) => {
    chainM = mul(
      chainM,
      mul(translate(...reachBy), about(REST.neck[i], euler(0, glance * 0.2, aim[i] - before))),
    );
    before = aim[i];
    m[joint] = chainM;
  });
  const head = mul(chainM, about(REST.head, euler(0, glance * 0.5, headAim - (before - rest))));
  m[J.head] = head;
  // the ears turn to a sound, and flick
  [0, 1].forEach((i) => {
    const flick = Math.max(0, Math.sin(t * 0.37 + salt * 3 + i * 2.2) - 0.96) * 6;
    m[J.ear[i]] = mul(
      head,
      about(
        REST.ear[i],
        euler(
          (i ? 1 : -1) * (0.12 * alert + flick * 0.5 - 0.05),
          0.3 * alert * (i ? -1 : 1) * 0,
          -0.15 * alert - 0.2 * bowed,
        ),
      ),
    );
  });
  // the tail hangs, and lifts when it is alert
  m[J.tail] = mul(
    body,
    about(REST.tail, euler(Math.sin(t * 2.1 + salt) * 0.05, 0, 0.1 + 0.9 * alert * alert)),
  );

  // the legs
  LEGS.forEach((leg, i) => {
    const rest = REST.leg[i];
    const hip = apply(body, rest.hip);
    const foot = apply(ground, [feet[i].x, feet[i].y, feet[i].z]);
    // a fore leg's knee bends forward, a hind leg's hock back
    const pole = turnVec(ground, [leg.fore ? 1 : -1, 0, 0]);
    const pose = legPose(rest, hip, foot, pole);
    m[J.upper[i]] = pose.upper;
    m[J.lower[i]] = pose.lower;
  });
  return m;
}
