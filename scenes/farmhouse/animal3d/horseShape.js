// The shape of the 3D horse (DEC-127, redesigned in DEC-135): built from a horse's own proportions, not traced from the
// flat drawing. The barrel has withers, a dip in the back, a rounded croup and a chest; the neck rises broad from the
// shoulders to a narrow throat; the head is a wedge with a deep jowl, a straight face and a soft muzzle with nostrils; the
// legs have the forearm and the gaskin muscles, a knee and a hock, thin cannons, a fetlock, a sloped pastern and a hoof
// that is wider at the ground; the tail hangs from an arched dock and spreads. Units are the rig's (`RIGS.horse3d`): the
// withers stand about 87 high, the body is about 103 long. Pure.
import { createBuilder } from '../../../shared/three-d/tube.js';
import { curve, ellipsoidRings, resample } from '../../../shared/three-d/curve.js';
import { smoothstep } from '../../../shared/three-d/vec3.js';
import { PART, addBarrel } from './quadruped.js';
import { JOINT, fetlockHeight, legOf } from './skeleton.js';

export { PART };

/** Where the head, the ear and the tail turn, in the space of the gait (y down). */
export const JOINTS = { head: [34, -80], ear: [66, -117], tail: [-49, -79] };

const SEGMENTS = 16;

// The barrel: the top line (the croup, the loin, the dip of the back, the withers, the slope of the shoulder), the bottom
// line (the buttock, the flank that rises to the stifle, the belly, the girth, the chest) and the half width, along x.
const TOP = curve([
  [-53, 69],
  [-51, 76],
  [-46, 81.5],
  [-38, 85.5],
  [-30, 86.5],
  [-18, 84.5],
  [-4, 82.5],
  [8, 83.5],
  [18, 86],
  [26, 86.5],
  [36, 82],
  [44, 75],
  [49, 68],
  [50.5, 62],
]);
const BOTTOM = curve([
  [-53, 67],
  [-51, 60],
  [-47, 55],
  [-40, 52.5],
  [-30, 51],
  [-20, 48],
  [-8, 45],
  [5, 43],
  [18, 43],
  [30, 45],
  [40, 49],
  [46, 55],
  [49.5, 59],
  [50.5, 61],
]);
const WIDTH = curve([
  [-53, 0],
  [-51, 8],
  [-46, 12.5],
  [-38, 15],
  [-30, 15.5],
  [-18, 15.5],
  [-4, 16.2],
  [8, 16],
  [20, 14.5],
  [32, 13],
  [42, 11],
  [48, 7],
  [50.5, 0],
]);

/** The weight of the head joint along the neck (0 at the shoulders, 1 from about half way up). */
const headWeight = (t) => smoothstep(0.05, 0.55, t);

// The head: from the poll down to the tip of the muzzle, and the rings along it (`t` from the poll, how far the ring's
// middle lies back towards the jaw, its depth from the face to the jaw and its width).
const POLL = [67.5, 112];
const TIP = [89, 85];
const HEAD = [
  [-0.07, 3, 0, 0],
  [-0.04, 3, 6.6, 5.2],
  [0.06, 4.2, 8.6, 6.4],
  [0.18, 5.4, 10.4, 7.4],
  [0.3, 5.2, 10.2, 7.2],
  [0.42, 3.8, 8.6, 6.3],
  [0.56, 2.2, 6.8, 5.3],
  [0.7, 1.6, 5.8, 4.8],
  [0.82, 1.7, 5.7, 5.0],
  [0.92, 1.9, 5.3, 4.8],
  [0.985, 2, 3.4, 3.4],
  [1, 2, 0, 0],
];

// The legs, as rings from inside the body down to the sole: [height (a number, or 'knee' / 'sole' plus a number), how
// far forward of the leg's line, the depth front to back, the width, how far out to the side beyond the leg's line].
const FORE = [
  [76, 1, 7, 4, -2],
  [66, 1, 8, 5, -1.5],
  [56, 0.5, 8.4, 5.4, -0.8],
  [48, 0.5, 8, 5.2, -0.2],
  [41, 0.6, 7, 4.8, 0],
  [34, 0.5, 5.4, 4.1, 0],
  [['knee', 3.5], 0.4, 4.4, 3.8, 0],
  [['knee', 1], 0.5, 4.7, 4.1, 0],
  [['knee', -2], 0.3, 4, 3.6, 0],
  [['knee', -5], 0, 3.3, 2.9, 0],
];
const HIND = [
  [78, -3, 8, 4, -2],
  [69, -3, 11, 5.5, -1.5],
  [60, -2, 12, 6, -1],
  [53, -0.8, 11, 6, -0.4],
  [46, 0.3, 8.6, 5.3, 0],
  [39, -0.4, 6.6, 4.4, 0],
  [['knee', 3], -1.4, 5, 3.8, 0],
  [['knee', 0], -1.8, 5.4, 3.6, 0],
  [['knee', -3], -0.8, 4.2, 3.3, 0],
  [['knee', -7], 0, 3.4, 2.9, 0],
];
// From the cannon to the ground, the same on every leg (the hind hooves a little narrower).
const FOOT = [
  [['sole', 13], 0, 3.2, 2.8],
  [['sole', 10.6], 0.3, 3.9, 3.4],
  [['sole', 8.6], 0.9, 3.8, 3.3],
  [['sole', 6.6], 1.8, 3.1, 3],
  [['sole', 4.8], 2.5, 3.4, 3.3],
  [['sole', 3.2], 2.9, 4, 3.7],
  [['sole', 1.2], 3.3, 4.6, 4.1],
  [['sole', 0.2], 3.4, 4.6, 4.1],
  [['sole', 0], 3.4, 0, 0],
];
/** How far above the sole the hoof begins (the coronet). */
const HOOF_TOP = 4.9;
/** How far out to each side the legs stand. */
const SIDE = { fore: 7.6, hind: 7.8 };

/**
 * @param {import('../game/gait.js').Rig} rig  `RIGS.horse3d`
 */
export function buildHorse(rig) {
  const b = createBuilder();

  addBarrel(b, {
    top: TOP,
    bottom: BOTTOM,
    width: WIDTH,
    from: -53,
    to: 50.5,
    rings: 34,
    segments: SEGMENTS,
  });

  // The neck: broad and deep where it leaves the shoulders, narrowing to the throat below the poll.
  const neck = resample(
    [
      { p: [22, 64, 0], a: 18.5, b: 12.5 },
      { p: [33, 77, 0], a: 16, b: 11 },
      { p: [44, 90, 0], a: 12.6, b: 9 },
      { p: [53, 101, 0], a: 10, b: 7.6 },
      { p: [60, 108, 0], a: 8.4, b: 6.6 },
      { p: [66, 111.5, 0], a: 7.4, b: 6.1 },
      { p: [69, 113, 0], a: 0, b: 0 },
    ],
    28,
  );
  b.tube(neck, {
    segments: SEGMENTS,
    skin: (t) => [JOINT.torso, JOINT.head, headWeight(t)],
    part: () => PART.body,
  });

  // The head.
  const along = [TIP[0] - POLL[0], TIP[1] - POLL[1]];
  const length = Math.hypot(...along);
  const d = [along[0] / length, along[1] / length];
  const back = [d[1], -d[0]]; // across the head, towards the jaw
  const at = (t, off, k = 0) => [
    POLL[0] + d[0] * length * t + back[0] * (off + k),
    POLL[1] + d[1] * length * t + back[1] * (off + k),
  ];
  const headRings = resample(
    HEAD.map(([t, off, a, w]) => ({ p: [...at(t, off), 0], a, b: w })),
    30,
  );
  b.tube(headRings, {
    segments: SEGMENTS,
    skin: () => [JOINT.head, JOINT.head, 0],
    part: (t) => (t > 0.7 ? PART.muzzle : PART.head),
  });
  // A point on the face (`front` 1 is the line of the face) and its width there, for the eyes, nostrils and forelock.
  const ring = (t) => {
    let i = 1;
    while (i < HEAD.length - 1 && HEAD[i + 1][0] < t) i++;
    const [t0, o0, a0, w0] = HEAD[i];
    const [t1, o1, a1, w1] = HEAD[Math.min(HEAD.length - 1, i + 1)];
    const s = t1 === t0 ? 0 : (t - t0) / (t1 - t0);
    return { off: o0 + (o1 - o0) * s, a: a0 + (a1 - a0) * s, w: w0 + (w1 - w0) * s };
  };
  const onFace = (t, front, side) => {
    const r = ring(t);
    return [...at(t, r.off, -r.a * front), side * r.w];
  };

  for (const side of [-1, 1]) {
    // The eyes, high on the side of the head.
    const eye = onFace(0.2, 0.38, side * 0.84);
    b.tube(ellipsoidRings(eye, [1.9, 1.8, 1.3], 7), {
      segments: 8,
      skin: () => [JOINT.head, JOINT.head, 0],
      part: () => PART.eye,
    });
    // The nostrils, dark, on the front of the muzzle.
    const nostril = onFace(0.9, 0.62, side * 0.6);
    b.tube(ellipsoidRings(nostril, [1.3, 1.1, 0.9], 6), {
      segments: 8,
      skin: () => [JOINT.head, JOINT.head, 0],
      part: () => PART.hoof,
    });
    // The ears: upright on the poll, a little forward.
    const root = onFace(0.02, 0.55, 0);
    const ear = resample(
      [
        { p: [root[0], root[1], side * 3.6], a: 3.2, b: 1.9 },
        { p: [root[0] + 1.4, root[1] + 6, side * 4.1], a: 3, b: 1.8 },
        { p: [root[0] + 3, root[1] + 12, side * 4.2], a: 0, b: 0 },
      ],
      7,
    );
    b.tube(ear, {
      segments: 6,
      skin: () => [JOINT.ear, JOINT.ear, 0],
      part: () => PART.ear,
      up: [0, 0, 1],
    });
  }

  // The mane along the crest of the neck, from the withers to the poll, and the forelock between the ears.
  const crest = [];
  for (let k = 3; k <= neck.length - 3; k++) {
    const r = neck[k];
    const way = [neck[k + 1].p[0] - neck[k - 1].p[0], neck[k + 1].p[1] - neck[k - 1].p[1]];
    const len = Math.hypot(...way);
    const across = [-way[1] / len, way[0] / len]; // to the back and up
    const s = (k - 3) / (neck.length - 6);
    const fade = 0.55 + 0.45 * Math.sin(s * Math.PI * 0.85 + 0.25);
    crest.push({
      p: [r.p[0] + across[0] * r.a * 0.94, r.p[1] + across[1] * r.a * 0.94, 0],
      a: 4.6 * fade,
      b: 3 * fade,
    });
  }
  const cap = (from, to) => ({
    p: [to.p[0] + (to.p[0] - from.p[0]) * 0.5, to.p[1] + (to.p[1] - from.p[1]) * 0.5, 0],
    a: 0,
    b: 0,
  });
  b.tube(
    [cap(crest[1], crest[0]), ...crest, cap(crest[crest.length - 2], crest[crest.length - 1])],
    {
      segments: 8,
      skin: (t) => [JOINT.torso, JOINT.head, headWeight(0.12 + t * 0.85)],
      part: () => PART.hair,
    },
  );
  const forelock = resample(
    [
      { p: [...onFace(-0.02, 0.7, 0)], a: 0, b: 0 },
      { p: [...onFace(0.03, 0.95, 0)], a: 2.2, b: 3 },
      { p: [...onFace(0.12, 1.08, 0)], a: 1.8, b: 2.6 },
      { p: [...onFace(0.2, 1.04, 0)], a: 0, b: 0 },
    ],
    8,
  );
  b.tube(forelock, {
    segments: 8,
    skin: () => [JOINT.head, JOINT.head, 0],
    part: () => PART.hair,
  });

  // The tail: an arched dock, then the hair falls and spreads, and narrows to its end. Its rings are measured against z (a
  // tube that turns from level to hanging would twist about any other axis): `a` is the width, `b` the depth.
  const tail = resample(
    [
      { p: [-46, 80, 0], a: 0, b: 0 },
      { p: [-49, 79.5, 0], a: 3.4, b: 3.6 },
      { p: [-54.5, 76, 0], a: 3.6, b: 4 },
      { p: [-58, 67, 0], a: 3.8, b: 5 },
      { p: [-59.5, 53, 0], a: 4.4, b: 6.2 },
      { p: [-59.5, 39, 0], a: 4.4, b: 6.4 },
      { p: [-58.5, 28, 0], a: 3.6, b: 4.8 },
      { p: [-58, 22, 0], a: 2, b: 2.4 },
      { p: [-57.8, 20, 0], a: 0, b: 0 },
    ],
    20,
  );
  b.tube(tail, {
    segments: 10,
    up: [0, 0, 1],
    skin: (t) => [JOINT.torso, JOINT.tail, smoothstep(0, 0.18, t)],
    part: () => PART.hair,
  });

  // The chest, round in front where the barrel closes, between the shoulders.
  b.tube(ellipsoidRings([43, 61, 0], [9, 13, 9.5], 11), {
    segments: SEGMENTS,
    skin: () => [JOINT.torso, JOINT.torso, 0],
    part: () => PART.body,
  });

  // The legs.
  rig.legs.forEach((leg, i) => {
    const hind = leg.bend < 0;
    const { hip, knee, sole } = legOf(rig, leg);
    const fetlock = fetlockHeight(rig, leg);
    const side = (leg.layer === 'near' ? 1 : -1) * (hind ? SIDE.hind : SIDE.fore);
    const height = (y) =>
      Array.isArray(y) ? (y[0] === 'knee' ? knee : sole) + y[1] : Math.max(y, knee + 6);
    const narrow = hind ? 0.92 : 1;
    const rings = [
      ...(hind ? HIND : FORE).map(([y, dx, a, w, dz]) => ({
        p: [leg.x + dx, height(y), side + Math.sign(side) * dz],
        a,
        b: w,
      })),
      ...FOOT.map(([y, dx, a, w]) => ({
        p: [leg.x + dx, height(y), side],
        a: a * (height(y) < sole + HOOF_TOP ? narrow : 1),
        b: w * (height(y) < sole + HOOF_TOP ? narrow : 1),
      })),
    ];
    b.tube(resample(rings, 34), {
      segments: 10,
      up: [1, 0, 0],
      skin: (t, p) => {
        const y = p[1];
        if (y > knee + 6) return [JOINT.torso, JOINT.thigh + i, smoothstep(hip + 10, hip - 14, y)];
        if (y > fetlock + 3.5)
          return [JOINT.thigh + i, JOINT.shin + i, smoothstep(knee + 3.5, knee - 3.5, y)];
        return [JOINT.shin + i, JOINT.hoof + i, smoothstep(fetlock + 2.5, fetlock - 2.5, y)];
      },
      part: (t, p) => (p[1] < sole + HOOF_TOP ? PART.hoof : PART.points),
      leg: [leg.x, side],
      // In the shadow of the belly just below it; the parts that show on the body's side are in the light.
      shade: (t, p) => 1 - 0.3 * smoothstep(50, 44, p[1]) * smoothstep(30, 40, p[1]),
    });
  });

  return b.build();
}
