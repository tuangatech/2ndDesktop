// The shape of the 3D cow (DEC-127, redesigned in DEC-137): built from a cow's own proportions, not traced from the flat
// drawing. The barrel is long and deep with a straight back, the hip bones (the hooks) standing out at the sides, a high
// tail head and a square rump; the belly is round and low; the chest is deep between the fore legs, and the short neck is
// deepest below, where the dewlap hangs. The head is long and hangs from the poll: a broad flat forehead with short horns, the
// ears out to the sides under them, a deep cheek, and a broad wet muzzle with nostrils. The udder hangs between the hind
// legs with four teats; the tail hangs close to the rump to the hocks and ends in a switch. The legs are thick for their
// length: a strong forearm and a straight fore leg, the hind leg angled at the hock, short cannons, a fetlock with the dew
// claws behind it and a cloven hoof of two claws. Units are the rig's (`RIGS.cow3d`): the withers stand about 87 high,
// the body is about 104 long. The patches are not in the shape: the shader paints them on the rest position. Pure.
import { createBuilder } from '../../../shared/three-d/tube.js';
import { curve, ellipsoidRings, resample } from '../../../shared/three-d/curve.js';
import { smoothstep } from '../../../shared/three-d/vec3.js';
import { PART, addBarrel } from './quadruped.js';
import { JOINT, fetlockHeight, legOf } from './skeleton.js';

export { PART };

/** Where the head, the ear and the tail turn, in the space of the gait (y down). */
export const JOINTS = {
  head: [30, -68],
  ear: [66, -82],
  tail: [-50, -86],
  // The tail bends at two more places along it (DEC-137).
  tailMid: [-58.8, -58],
  tailEnd: [-57.8, -32],
};

const SEGMENTS = 16;

// The barrel: the top line (the pins, the tail head, the hooks, the straight loin and back, the withers, the point of the
// shoulder), the bottom line (the rump falling to the thigh, the flank, the round belly, the girth, the chest) and the half
// width (widest at the belly and at the hooks), along x.
const TOP = curve([
  [-57, 70],
  [-56.5, 76],
  [-54, 81.5],
  [-50, 84.3],
  [-40, 86],
  [-26, 85],
  [-10, 84.3],
  [6, 84.5],
  [18, 85.6],
  [28, 87],
  [36, 85],
  [43, 78.5],
  [47, 71],
  [48.5, 64],
]);
const BOTTOM = curve([
  [-57, 68],
  [-56.5, 61],
  [-53, 54],
  [-45, 48],
  [-34, 44],
  [-20, 39.5],
  [-5, 37],
  [10, 37.8],
  [22, 40.5],
  [33, 43],
  [41, 46],
  [46, 52],
  [48, 58],
  [48.5, 62],
]);
const WIDTH = curve([
  [-57, 0],
  [-56.5, 6],
  [-53, 11.5],
  [-45, 15.5],
  [-37, 17.8],
  [-25, 19],
  [-8, 20.5],
  [8, 20],
  [22, 17.5],
  [32, 15.5],
  [40, 13],
  [45, 9],
  [47.8, 5],
  [48.5, 0],
]);

/** The weight of the head joint along the neck (0 at the shoulders, 1 from about half way along). */
const headWeight = (t) => smoothstep(0.05, 0.6, t);

// The head: from the poll down to the front of the muzzle, and the rings along it (`t` from the poll, how far the ring's
// middle lies back towards the jaw, its depth from the face to the jaw and its width). A cow's forehead is broad and flat,
// the face narrows below the eyes and widens again at the muzzle.
const POLL = [64, 85];
const TIP = [82, 56];
const HEAD = [
  [-0.06, 3, 0, 0],
  [-0.03, 3, 6, 7],
  [0.05, 4.5, 8.5, 8.6],
  [0.18, 5.6, 11, 8.4],
  [0.32, 5.4, 11, 7.4],
  [0.46, 4.2, 9.2, 6.2],
  [0.6, 3.4, 7.8, 5.5],
  [0.74, 3.4, 7.6, 5.8],
  [0.86, 3.6, 7.6, 6.5],
  [0.95, 3.8, 6.8, 6.4],
  [0.99, 3.8, 4.5, 4.6],
  [1, 3.8, 0, 0],
];

// The legs, as rings from inside the body down to the cannon: [height (a number, or 'knee' plus a number), how far
// forward of the leg's line, the depth front to back, the width, how far out to the side beyond the leg's line].
const FORE = [
  [74, 1, 8, 5, -2],
  [64, 1, 9, 6, -1.5],
  [54, 0.5, 9, 6.2, -0.8],
  [46, 0.5, 8.4, 6, -0.3],
  [39, 0.8, 7.2, 5.4, 0],
  [32, 0.6, 5.8, 4.7, 0],
  [['knee', 3], 0.4, 4.8, 4.3, 0],
  [['knee', 0.5], 0.6, 5, 4.5, 0],
  [['knee', -2.5], 0.3, 4.2, 4, 0],
  [['knee', -6], 0, 3.6, 3.4, 0],
];
const HIND = [
  [76, -3, 9, 5, -2],
  [66, -4, 13, 7, -1.5],
  [57, -4, 13.5, 7.5, -1],
  [49, -2, 11, 7, -0.4],
  [41, -0.5, 8, 5.8, 0],
  [35, -1, 6, 4.8, 0],
  [['knee', 2.5], -1.6, 5.2, 4.2, 0],
  [['knee', 0], -2, 5.4, 4, 0],
  [['knee', -3], -1, 4.4, 3.8, 0],
  [['knee', -7], 0, 3.6, 3.4, 0],
];
// From the cannon to the top of the claws, the same on every leg: the fetlock, the short pastern and the coronet (the leg
// closes inside the claws).
const FOOT = [
  [12, 0, 3.5, 3.3],
  [9.5, 0.2, 4.3, 3.9],
  [7.8, 0.6, 4.2, 3.8],
  [6, 1.2, 3.7, 3.6],
  [4.6, 1.6, 3.9, 3.9],
  [3.4, 1.8, 3, 2.8],
  [2.5, 1.8, 0, 0],
];
// One claw of the cloven hoof, from the coronet to the sole: [height, how far forward, the depth front to back, the width].
const CLAW = [
  [5.2, 1.4, 0, 0],
  [4.8, 1.5, 3.4, 1.7],
  [3.2, 2, 4.4, 2],
  [1.2, 2.5, 5, 2.1],
  [0.2, 2.6, 5, 2.1],
  [0, 2.6, 0, 0],
];
/** How far apart the two claws of a hoof are, from the leg's line to the middle of each. */
const CLEFT = 1.75;
/** How far out to each side the legs stand. */
const SIDE = { fore: 8.6, hind: 9.6 };

/**
 * @param {import('../game/gait.js').Rig} rig  `RIGS.cow3d`
 */
export function buildCow(rig) {
  const b = createBuilder();
  const still = (joint) => () => [joint, joint, 0];

  addBarrel(b, {
    top: TOP,
    bottom: BOTTOM,
    width: WIDTH,
    from: -57,
    to: 48.5,
    rings: 36,
    segments: SEGMENTS,
  });

  // The neck: short and deep, from the shoulders forward and a little up to the poll; it is deepest below, where the
  // dewlap hangs.
  const neck = resample(
    [
      { p: [24, 66, 0], a: 20, b: 14 },
      { p: [38, 68, 0], a: 18, b: 12.5 },
      { p: [50, 70.5, 0], a: 15, b: 10.5 },
      { p: [58, 72.5, 0], a: 12.5, b: 9 },
      { p: [64, 75, 0], a: 10, b: 8 },
      { p: [67, 76, 0], a: 0, b: 0 },
    ],
    24,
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
  b.tube(
    resample(
      HEAD.map(([t, off, a, w]) => ({ p: [...at(t, off), 0], a, b: w })),
      30,
    ),
    {
      segments: SEGMENTS,
      skin: still(JOINT.head),
      part: (t) => (t > 0.86 ? PART.muzzle : PART.head),
    },
  );
  // A point on the head (`front` 1 is the line of the face, 0 the middle of the ring) and its width there.
  const ring = (t) => {
    let i = 1;
    while (i < HEAD.length - 1 && HEAD[i + 1][0] < t) i++;
    const [t0, o0, a0, w0] = HEAD[i];
    const [t1, o1, a1, w1] = HEAD[Math.min(HEAD.length - 1, i + 1)];
    const s = t1 === t0 ? 0 : (t - t0) / (t1 - t0);
    return { off: o0 + (o1 - o0) * s, a: a0 + (a1 - a0) * s, w: w0 + (w1 - w0) * s };
  };
  const onHead = (t, front, side) => {
    const r = ring(t);
    return [...at(t, r.off, -r.a * front), side * r.w];
  };

  for (const side of [-1, 1]) {
    // The eyes, big and on the sides of the head, below the forehead.
    b.tube(ellipsoidRings(onHead(0.2, 0.22, side * 0.9), [2.2, 2, 1.6], 7), {
      segments: 8,
      skin: still(JOINT.head),
      part: () => PART.eye,
    });
    // The nostrils, dark, on the front of the broad muzzle.
    b.tube(ellipsoidRings(onHead(0.93, 0.55, side * 0.55), [1.4, 1.2, 1.1], 6), {
      segments: 8,
      skin: still(JOINT.head),
      part: () => PART.hoof,
    });
    // The horns: short, out to the sides from the corners of the poll and curving up and forward.
    const root = onHead(0.02, 0.55, side * 0.78);
    b.tube(
      resample(
        [
          { p: [root[0] - 0.4, root[1] - 0.6, root[2] - side * 1.5], a: 0, b: 0 },
          { p: [root[0], root[1], root[2]], a: 2.2, b: 2.1 },
          { p: [root[0] + 0.4, root[1] + 1.2, root[2] + side * 2.8], a: 1.8, b: 1.7 },
          { p: [root[0] + 1.6, root[1] + 3.4, root[2] + side * 5], a: 1.2, b: 1.1 },
          { p: [root[0] + 3.2, root[1] + 5.4, root[2] + side * 5.8], a: 0, b: 0 },
        ],
        9,
      ),
      { segments: 8, skin: still(JOINT.head), part: () => PART.horn, up: [1, 0, 0] },
    );
    // The ears: flat leaves out to the sides under the horns, a little down and back.
    const ear = onHead(0.05, -0.15, side * 0.84);
    b.tube(
      resample(
        [
          { p: [ear[0], ear[1], ear[2]], a: 2.2, b: 1.4 },
          { p: [ear[0] - 1, ear[1] - 1, ear[2] + side * 5], a: 4.6, b: 1.1 },
          { p: [ear[0] - 2.4, ear[1] - 2.8, ear[2] + side * 10], a: 4.2, b: 0.9 },
          { p: [ear[0] - 3, ear[1] - 4.2, ear[2] + side * 12.5], a: 0, b: 0 },
        ],
        10,
      ),
      { segments: 8, skin: still(JOINT.ear), part: () => PART.ear, up: [0.7, 0.7, 0] },
    );
  }

  // The udder between the hind legs, fixed high at the back, and its four teats.
  b.tube(ellipsoidRings([-23, 38, 0], [12, 8.5, 7.6], 9), {
    segments: 14,
    skin: still(JOINT.torso),
    part: () => PART.muzzle,
  });
  b.tube(ellipsoidRings([-32, 45, 0], [8, 9, 6.6], 7), {
    segments: 12,
    skin: still(JOINT.torso),
    part: () => PART.muzzle,
  });
  for (const x of [-17.5, -28.5]) {
    for (const z of [-3.8, 3.8]) {
      b.tube(
        resample(
          [
            { p: [x, 32.5, z], a: 1.5, b: 1.5 },
            { p: [x, 28, z], a: 1.2, b: 1.2 },
            { p: [x, 25.6, z], a: 1, b: 1 },
            { p: [x, 25, z], a: 0, b: 0 },
          ],
          5,
        ),
        { segments: 6, skin: still(JOINT.torso), part: () => PART.muzzle, up: [1, 0, 0] },
      );
    }
  }

  // The tail: from the tail head down along the rump to below the hocks, thin and tapering, then the switch of long hair,
  // fuller than the stalk. It hangs in a soft curve, away from the rump and back in towards the hocks, and bends at two
  // joints along it (`JOINTS.tailMid`, `tailEnd`), so it swings as a rope and not as a stick. Its rings are measured
  // against z (a tube that turns from level to hanging would twist about any other axis).
  b.tube(
    resample(
      [
        { p: [-50, 80, 0], a: 0, b: 0 },
        { p: [-54, 80.5, 0], a: 2.8, b: 2.8 },
        { p: [-57, 78.5, 0], a: 2.2, b: 2.2 },
        { p: [-58.6, 73, 0], a: 1.8, b: 1.8 },
        { p: [-59.2, 62, 0], a: 1.5, b: 1.5 },
        { p: [-59, 48, 0], a: 1.3, b: 1.3 },
        { p: [-58.2, 34, 0], a: 1.15, b: 1.15 },
        { p: [-57.4, 27, 0], a: 1.4, b: 1.3 },
        { p: [-57, 23, 0], a: 2.4, b: 2.2 },
        { p: [-56.6, 18, 0], a: 3.5, b: 3.1 },
        { p: [-56.4, 12.5, 0], a: 3.6, b: 3.1 },
        { p: [-56.4, 8, 0], a: 2.6, b: 2.3 },
        { p: [-56.6, 5.2, 0], a: 1.2, b: 1.1 },
        { p: [-56.7, 4.4, 0], a: 0, b: 0 },
      ],
      44,
    ),
    {
      segments: 8,
      up: [0, 0, 1],
      skin: (t, p) => {
        const y = p[1];
        if (y > 66) return [JOINT.torso, JOINT.tail, smoothstep(0, 0.12, t)];
        if (y > 40) return [JOINT.tail, JOINT.tailMid, smoothstep(64, 52, y)];
        return [JOINT.tailMid, JOINT.tailEnd, smoothstep(38, 26, y)];
      },
      part: (t, p) => (p[1] < 24 ? PART.hair : PART.body),
    },
  );

  // The legs.
  rig.legs.forEach((leg, i) => {
    const hind = leg.bend < 0;
    const { hip, knee, sole } = legOf(rig, leg);
    const fetlock = fetlockHeight(rig, leg);
    const side = (leg.layer === 'near' ? 1 : -1) * (hind ? SIDE.hind : SIDE.fore);
    const out = Math.sign(side);
    const height = (y) => (Array.isArray(y) ? knee + y[1] : Math.max(y, knee + 6));
    // The joints a point of the leg follows, by its height: the body and the upper leg, the upper and the lower leg about
    // the knee (or the hock), the lower leg and the hoof about the fetlock.
    const skinAt = (y) => {
      if (y > knee + 6) return [JOINT.torso, JOINT.thigh + i, smoothstep(hip + 10, hip - 14, y)];
      if (y > fetlock + 3.5)
        return [JOINT.thigh + i, JOINT.shin + i, smoothstep(knee + 3.5, knee - 3.5, y)];
      return [JOINT.shin + i, JOINT.hoof + i, smoothstep(fetlock + 2.5, fetlock - 2.5, y)];
    };
    const rings = [
      ...(hind ? HIND : FORE).map(([y, dx, a, w, dz]) => ({
        p: [leg.x + dx, height(y), side + out * dz],
        a,
        b: w,
      })),
      ...FOOT.map(([y, dx, a, w]) => ({ p: [leg.x + dx, sole + y, side], a, b: w })),
    ];
    b.tube(resample(rings, 34), {
      segments: 10,
      up: [1, 0, 0],
      skin: (t, p) => skinAt(p[1]),
      part: () => PART.body,
      leg: [leg.x, side],
      // In the shadow of the belly just below it; the parts that show on the body's side are in the light.
      shade: (t, p) => 1 - 0.3 * smoothstep(46, 40, p[1]) * smoothstep(28, 36, p[1]),
    });
    // The cloven hoof: two claws side by side, and the two dew claws behind the fetlock.
    for (const claw of [-1, 1]) {
      b.tube(
        resample(
          CLAW.map(([y, dx, a, w]) => ({
            p: [leg.x + dx, sole + y, side + claw * CLEFT],
            a,
            b: w,
          })),
          8,
        ),
        {
          segments: 8,
          up: [1, 0, 0],
          skin: still(JOINT.hoof + i),
          part: () => PART.hoof,
          leg: [leg.x, side],
        },
      );
      b.tube(ellipsoidRings([leg.x - 3.4, sole + 6.6, side + claw * 1.5], [1.1, 1, 0.9], 5), {
        segments: 6,
        skin: (t, p) => skinAt(p[1]),
        part: () => PART.hoof,
        leg: [leg.x, side],
      });
    }
  });

  return b.build();
}
