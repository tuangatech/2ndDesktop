// The shape of the 3D sheep (DEC-127, redesigned in DEC-142): built from a sheep's own proportions. The body is a deep,
// round mass of fleece from the rump to the chest, running up the neck without a break, its surface in soft lumps of wool
// with creases between them (`bump`, the normals follow, so the light picks out every lump). The face is bare: long, with
// a gentle arch down the nose to a narrow muzzle, a cap of wool curls on the poll, the eyes on the sides, and the ears
// out flat to the sides below the cap. A short tail of wool hangs at the rump. The legs are thin and bare below the
// fleece, the fore legs straight under the chest and the hind legs angled at the hock, with small cloven hooves. Units
// are the rig's (`RIGS.sheep3d`): the back stands about 48 high, the body is about 66 long. Pure.
import { createBuilder } from '../../../shared/three-d/tube.js';
import { curve, ellipsoidRings, resample } from '../../../shared/three-d/curve.js';
import { smoothstep } from '../../../shared/three-d/vec3.js';
import { PART, addBarrel } from './quadruped.js';
import { JOINT, fetlockHeight, legOf } from './skeleton.js';

export { PART };

/** Where the head, the ear and the tail turn, in the space of the gait (y down). */
export const JOINTS = { head: [26, -42], ear: [38, -52], tail: [-31, -40] };

// The fleece of the body: the top line (the rump, the back, the withers), the bottom line (the round belly) and the half
// width, along x.
const FROM = -36;
const TO = 34;
const TOP = curve([
  [-36, 31.5],
  [-35, 36],
  [-33, 40],
  [-29, 43.5],
  [-23, 46],
  [-14, 47.5],
  [0, 47.5],
  [12, 47],
  [21, 46.5],
  [26, 44.5],
  [30, 41],
  [32.5, 37],
  [34, 32.5],
]);
const BOTTOM = curve([
  [-36, 30.5],
  [-35, 26.5],
  [-33, 23],
  [-29, 20.5],
  [-23, 19],
  [-8, 18],
  [6, 18.2],
  [17, 19.6],
  [23, 21.5],
  [27.5, 24],
  [31, 27.5],
  [33.2, 30.5],
  [34, 32],
]);
const WIDTH = curve([
  [-36, 0],
  [-35, 5],
  [-33, 9],
  [-29, 12.5],
  [-23, 15],
  [-8, 16],
  [6, 15.6],
  [17, 14.4],
  [23, 12.5],
  [27.5, 10],
  [31, 6.5],
  [33.2, 3.5],
  [34, 0],
]);

// The neck of wool, from the shoulders up and forward to behind the poll.
const NECK = [
  { p: [17, 37, 0], a: 0, b: 0 },
  { p: [20, 38, 0], a: 10, b: 10.5 },
  { p: [27, 42, 0], a: 11, b: 10.5 },
  { p: [33, 46.5, 0], a: 9, b: 8.6 },
  { p: [37, 50, 0], a: 6.4, b: 6.6 },
  { p: [39, 51.5, 0], a: 0, b: 0 },
];

/** A small number from 0 to 1 that is always the same for the same numbers (the lumps of wool are not random). */
const hash = (a, b) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** How far apart the lumps of wool are, and how much they stand out. */
const LUMP = 11;
const RELIEF = 4.4;

/** The middles of the lumps of wool: on the surface of the fleece, in rows along the body and round it, and up the neck. */
function lumpCentres() {
  const centres = [];
  const columns = Math.round((TO - FROM) / LUMP);
  for (let k = 0; k <= columns; k++) {
    const x = FROM + 1.5 + (k / columns) * (TO - FROM - 3);
    const cy = (TOP(x) + BOTTOM(x)) / 2;
    const a = (TOP(x) - BOTTOM(x)) / 2;
    const b = WIDTH(x);
    const around = Math.max(1, Math.round((Math.PI * (a + b)) / LUMP));
    for (let j = 0; j < around; j++) {
      const th = ((j + 0.5 * (k % 2) + 0.3 * (hash(k, j) - 0.5)) / around) * Math.PI * 2;
      const dx = (hash(j, k) - 0.5) * 0.35 * LUMP;
      centres.push({ p: [x + dx, cy + a * Math.cos(th), b * Math.sin(th)], r: LUMP * 0.64 });
    }
  }
  const neck = resample(NECK, 6).slice(1, -1);
  neck.forEach((ring, k) => {
    const around = Math.max(3, Math.round((Math.PI * (ring.a + ring.b)) / LUMP));
    for (let j = 0; j < around; j++) {
      const th = ((j + 0.5 * (k % 2)) / around) * Math.PI * 2;
      centres.push({
        p: [ring.p[0], ring.p[1] + ring.a * Math.cos(th), ring.b * Math.sin(th)],
        r: LUMP * 0.6,
      });
    }
  });
  return centres;
}

/** How high the lump of wool is at a point: 1 at the middle of a lump, 0 in the creases between them. */
function lumpsOf(centres) {
  return (p) => {
    let best = 0;
    for (const { p: c, r } of centres) {
      const d2 = ((p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2) / (r * r);
      if (d2 < 1) best = Math.max(best, Math.sqrt(1 - d2));
    }
    return best;
  };
}

/** The weight of the head joint along the neck (0 at the shoulders, 1 from about two thirds of the way). */
const headWeight = (t) => smoothstep(0.15, 0.7, t);

// The head: from the poll down to the front of the muzzle, and the rings along it ([t from the poll, how far the ring's
// middle lies back towards the jaw, its depth from the face to the jaw, its half width]). The forehead is broad, the face
// long and narrowing to the muzzle.
const POLL = [37.5, 52.5];
const TIP = [49, 38];
const HEAD = [
  [-0.06, 2.6, 0, 0],
  [-0.02, 2.6, 4.6, 4.6],
  [0.08, 3, 6.4, 5.8],
  [0.24, 3.3, 7.2, 5.5],
  [0.42, 3.1, 6.6, 4.5],
  [0.6, 2.9, 5.8, 3.7],
  [0.76, 2.8, 5, 3.2],
  [0.87, 2.8, 4.4, 3],
  [0.94, 2.8, 3.6, 2.6],
  [0.98, 2.8, 2.4, 1.9],
  [1, 2.8, 0, 0],
];

// The legs, as rings from inside the fleece down to the cannon: [height (a number, or 'knee' plus a number), how far
// forward of the leg's line, the depth front to back, the width].
const FORE = [
  [30, 0.5, 6, 4.4],
  [24, 0.5, 5.4, 4],
  [19, 0.3, 3.8, 3],
  [['knee', 3.5], 0.2, 2.8, 2.3],
  [['knee', 1], 0.3, 2.5, 2.1],
  [['knee', -0.8], 0.4, 2.6, 2.2],
  [['knee', -3], 0.1, 2, 1.8],
  [['knee', -6], 0, 1.75, 1.65],
];
const HIND = [
  [32, -2, 8, 4.8],
  [25, -2.5, 7.6, 4.6],
  [20, -1.6, 5, 3.4],
  [['knee', 2.4], -1.1, 3, 2.3],
  [['knee', 0.6], -1.5, 2.7, 2.1],
  [['knee', -1], -1.4, 2.6, 2],
  [['knee', -3.5], -0.6, 2, 1.8],
  [['knee', -7], 0, 1.75, 1.65],
];
// From the cannon to the top of the claws, the same on every leg: the fetlock, the short pastern and the coronet.
const FOOT = [
  [6, 0, 1.7, 1.6],
  [4.4, 0.2, 2, 1.8],
  [3.4, 0.5, 1.9, 1.75],
  [2.5, 0.8, 1.7, 1.65],
  [1.9, 1, 1.5, 1.5],
  [1.4, 1, 0, 0],
];
// One claw of the cloven hoof, from the coronet to the sole: [height, how far forward, the depth front to back, the width].
const CLAW = [
  [3, 0.8, 0, 0],
  [2.7, 0.9, 2, 0.9],
  [1.7, 1.2, 2.6, 1],
  [0.6, 1.5, 2.9, 1.05],
  [0.1, 1.6, 2.9, 1.05],
  [0, 1.6, 0, 0],
];
const CLEFT = 1;
/** How far out to each side the legs stand. */
const SIDE = { fore: 6.4, hind: 7 };

/**
 * @param {import('../game/gait.js').Rig} rig  `RIGS.sheep3d`
 */
export function buildSheep(rig) {
  const b = createBuilder();
  const still = (joint) => () => [joint, joint, 0];
  const lumps = lumpsOf(lumpCentres());
  // The lumps stand out from the fleece and the creases go in; the creases are in shadow.
  const bump = (p) => RELIEF * (lumps(p) - 0.5);
  const shade = (t, p) => 0.8 + 0.2 * lumps(p);

  addBarrel(b, {
    top: TOP,
    bottom: BOTTOM,
    width: WIDTH,
    from: FROM,
    to: TO,
    rings: 34,
    segments: 40,
    bump,
    shade,
  });
  b.tube(resample(NECK, 16), {
    segments: 28,
    skin: (t) => [JOINT.torso, JOINT.head, headWeight(t)],
    part: () => PART.body,
    bump,
    shade,
  });

  // The head.
  const along = [TIP[0] - POLL[0], TIP[1] - POLL[1]];
  const length = Math.hypot(...along);
  const d = [along[0] / length, along[1] / length];
  const back = [d[1], -d[0]]; // across the head, towards the jaw
  const at = (t, off) => [
    POLL[0] + d[0] * length * t + back[0] * off,
    POLL[1] + d[1] * length * t + back[1] * off,
  ];
  b.tube(
    resample(
      HEAD.map(([t, off, a, w]) => ({ p: [...at(t, off), 0], a, b: w })),
      30,
    ),
    {
      segments: 14,
      skin: still(JOINT.head),
      part: (t) => (t > 0.9 ? PART.muzzle : PART.hair),
    },
  );
  // A point on the head (`front` 1 is the line of the face, 0 the middle of the ring) and its half width there.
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
    return [...at(t, r.off - r.a * front), side * r.w];
  };

  // The cap of wool curls on the poll and the top of the forehead.
  for (const [t, front, side, r] of [
    [0.02, 0.7, 0, 4.2],
    [0.12, 0.85, 0, 3.6],
    [0.0, 0.35, 0.6, 3.4],
    [0.0, 0.35, -0.6, 3.4],
    [0.1, 0.55, 0.55, 3.1],
    [0.1, 0.55, -0.55, 3.1],
    [-0.04, 0.95, 0, 3.4],
  ]) {
    b.tube(ellipsoidRings(onHead(t, front, side), [r, r * 0.9, r], 7), {
      segments: 10,
      skin: still(JOINT.head),
      part: () => PART.body,
      shade: (u, p) => 0.86 + 0.14 * smoothstep(0, 1, Math.abs(p[2]) / 6 + u),
    });
  }

  for (const side of [-1, 1]) {
    // The eyes, on the sides of the head below the cap.
    b.tube(ellipsoidRings(onHead(0.3, 0.3, side * 0.92), [1.3, 1.05, 0.9], 6), {
      segments: 8,
      skin: still(JOINT.head),
      part: () => PART.eye,
    });
    // The nostrils, dark slits on the front of the muzzle.
    b.tube(ellipsoidRings(onHead(0.95, 0.62, side * 0.45), [0.9, 0.5, 0.6], 5), {
      segments: 6,
      skin: still(JOINT.head),
      part: () => PART.hoof,
    });
    // The ears: flat leaves held out to the sides, a little down and back, below the cap of wool.
    const ear = onHead(0.14, 0.05, side * 0.8);
    b.tube(
      resample(
        [
          { p: [ear[0], ear[1], ear[2]], a: 1.5, b: 1 },
          { p: [ear[0] - 0.6, ear[1] - 0.6, ear[2] + side * 3.4], a: 3.3, b: 0.85 },
          { p: [ear[0] - 1.5, ear[1] - 1.6, ear[2] + side * 7], a: 3.1, b: 0.7 },
          { p: [ear[0] - 2.2, ear[1] - 2.5, ear[2] + side * 9.6], a: 0, b: 0 },
        ],
        9,
      ),
      { segments: 8, skin: still(JOINT.ear), part: () => PART.hair, up: [1, 0.25, 0] },
    );
  }

  // The tail: short and thick with wool, hanging at the rump.
  b.tube(
    resample(
      [
        { p: [-30, 40, 0], a: 0, b: 0 },
        { p: [-33, 40, 0], a: 3.4, b: 3.2 },
        { p: [-35.6, 36, 0], a: 3.3, b: 3 },
        { p: [-36.4, 30, 0], a: 2.7, b: 2.5 },
        { p: [-36.2, 26.5, 0], a: 0, b: 0 },
      ],
      12,
    ),
    {
      segments: 12,
      up: [0, 0, 1],
      skin: (t) => [JOINT.torso, JOINT.tail, smoothstep(0, 0.25, t)],
      part: () => PART.body,
      shade: (t) => 0.9 - 0.1 * t,
    },
  );

  // The legs.
  rig.legs.forEach((leg, i) => {
    const hind = leg.bend < 0;
    const { hip, knee, sole } = legOf(rig, leg);
    const fetlock = fetlockHeight(rig, leg);
    const side = (leg.layer === 'near' ? 1 : -1) * (hind ? SIDE.hind : SIDE.fore);
    const height = (y) => (Array.isArray(y) ? knee + y[1] : Math.max(y, knee + 5));
    // The joints a point of the leg follows, by its height: the body and the upper leg, the upper and the lower leg about
    // the knee (or the hock), the lower leg and the hoof about the fetlock.
    const skinAt = (y) => {
      if (y > knee + 5) return [JOINT.torso, JOINT.thigh + i, smoothstep(hip + 4, hip - 8, y)];
      if (y > fetlock + 2.5)
        return [JOINT.thigh + i, JOINT.shin + i, smoothstep(knee + 2.5, knee - 2.5, y)];
      return [JOINT.shin + i, JOINT.hoof + i, smoothstep(fetlock + 1.5, fetlock - 1.5, y)];
    };
    const rings = [
      ...(hind ? HIND : FORE).map(([y, dx, a, w]) => ({
        p: [leg.x + dx, height(y), side],
        a,
        b: w,
      })),
      ...FOOT.map(([y, dx, a, w]) => ({ p: [leg.x + dx, sole + y, side], a, b: w })),
    ];
    b.tube(resample(rings, 26), {
      segments: 9,
      up: [1, 0, 0],
      skin: (t, p) => skinAt(p[1]),
      part: () => PART.hair,
      leg: [leg.x, side],
      // In the shadow of the fleece just below it.
      shade: (t, p) => 1 - 0.32 * smoothstep(10, 18, p[1]),
    });
    // The cloven hoof: two small claws side by side.
    for (const claw of [-1, 1]) {
      b.tube(
        resample(
          CLAW.map(([y, dx, a, w]) => ({
            p: [leg.x + dx, sole + y, side + claw * CLEFT],
            a,
            b: w,
          })),
          7,
        ),
        {
          segments: 7,
          up: [1, 0, 0],
          skin: still(JOINT.hoof + i),
          part: () => PART.hoof,
          leg: [leg.x, side],
        },
      );
    }
  });

  return b.build();
}
