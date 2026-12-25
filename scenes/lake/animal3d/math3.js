// The small 3D maths of the lake's animals (docs/scenes/lake-cast.md): a transform is 12 numbers, a 3 x 3 turn and a move,
//   [r00 r01 r02 tx, r10 r11 r12 ty, r20 r21 r22 tz].
// A shape is built with +x forward (the nose), y up and z towards the viewer. A heading of 0 is to the right on the screen, a
// quarter turn is towards the viewer. Pure.

export const IDENTITY = Object.freeze([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);

export const translate = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
/** A turn about the x axis (the way it faces): positive rolls the top towards the viewer. */
export const rotX = (a) => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0];
};
/** A turn about the y axis (up): positive turns the nose from +x towards the viewer (+z), the heading of a walk. */
export const rotY = (a) => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0];
};
/** A turn about the z axis (across): positive lifts the nose. */
export const rotZ = (a) => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0];
};
export const scaling = (k) => [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0];

/** `a` after `b` (b is applied first). */
export function mul(a, b) {
  const out = new Array(12);
  for (let r = 0; r < 3; r++) {
    const i = r * 4;
    for (let c = 0; c < 3; c++) {
      out[i + c] = a[i] * b[c] + a[i + 1] * b[4 + c] + a[i + 2] * b[8 + c];
    }
    out[i + 3] = a[i] * b[3] + a[i + 1] * b[7] + a[i + 2] * b[11] + a[i + 3];
  }
  return out;
}
export const chain = (...ms) => ms.reduce(mul);

/** The turn `r` (a transform) about the point `p`. */
export const about = (p, r) =>
  mul(translate(p[0], p[1], p[2]), mul(r, translate(-p[0], -p[1], -p[2])));

/** A turn by the angles [x, y, z]: first about z, then x, then y (a wing: spin along its length, flap, sweep). */
export const euler = (x = 0, y = 0, z = 0) => mul(rotY(y), mul(rotX(x), rotZ(z)));

/** A point under a transform. */
export const apply = (m, p) => [
  m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
  m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
  m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
];
/** A direction under a transform (the move leaves out). */
export const turnVec = (m, v) => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[4] * v[0] + m[5] * v[1] + m[6] * v[2],
  m[8] * v[0] + m[9] * v[1] + m[10] * v[2],
];

/** The transform with the columns `x`, `y`, `z` (unit vectors) and the move `t`. */
export const fromBasis = (x, y, z, t = [0, 0, 0]) => [
  x[0], y[0], z[0], t[0],
  x[1], y[1], z[1], t[1],
  x[2], y[2], z[2], t[2],
]; // prettier-ignore

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mulVec = (v, k) => [v[0] * k, v[1] * k, v[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (v) => Math.hypot(v[0], v[1], v[2]);
export const norm = (v) => {
  const l = length(v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
export const lerp3 = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/**
 * The turn that takes the direction `from` to the direction `to` by the shortest way (both unit vectors).
 * @returns {number[]} a transform with no move
 */
export function turnBetween(from, to) {
  const c = dot(from, to);
  if (c > 0.999999) return [...IDENTITY];
  let axis;
  if (c < -0.999999) {
    // straight back: any axis across `from`
    axis = Math.abs(from[1]) < 0.9 ? norm(cross(from, [0, 1, 0])) : norm(cross(from, [1, 0, 0]));
    return axisAngle(axis, Math.PI);
  }
  axis = norm(cross(from, to));
  return axisAngle(axis, Math.acos(Math.max(-1, Math.min(1, c))));
}

/** A turn of `angle` about the unit vector `a` (Rodrigues). */
export function axisAngle(a, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  const [x, y, z] = a;
  return [
    t * x * x + c, t * x * y - s * z, t * x * z + s * y, 0,
    t * x * y + s * z, t * y * y + c, t * y * z - s * x, 0,
    t * x * z - s * y, t * y * z + s * x, t * z * z + c, 0,
  ]; // prettier-ignore
}

/**
 * A leg of two bones, from a hip to a foot (two-bone inverse kinematics, in 3D): where the middle joint (the knee, the hock,
 * the heel) is, for the lengths `upper` and `lower`, the foot at `foot` and the joint bent towards `pole` (a direction).
 * A foot out of reach is reached as far as it goes, straight.
 * @param {number[]} hip
 * @param {number[]} foot
 * @param {number} upper
 * @param {number} lower
 * @param {number[]} pole
 * @returns {{joint: number[], end: number[]}}  `end` is where the foot ends up
 */
export function twoBone(hip, foot, upper, lower, pole) {
  const to = sub(foot, hip);
  const reach = length(to);
  const dir = reach > 1e-6 ? mulVec(to, 1 / reach) : [0, -1, 0];
  const d = Math.min(reach, upper + lower - 1e-4);
  const d2 = Math.max(d, Math.abs(upper - lower) + 1e-4);
  // the distance along the line to the foot of the knee's perpendicular, and how far out it is
  const along = (upper * upper - lower * lower + d2 * d2) / (2 * d2);
  const out = Math.sqrt(Math.max(0, upper * upper - along * along));
  // the bend direction: the pole with what runs along the leg taken away
  let side = sub(pole, mulVec(dir, dot(pole, dir)));
  if (length(side) < 1e-6) side = [0, 0, 1];
  side = norm(side);
  const joint = add(add(hip, mulVec(dir, along)), mulVec(side, out));
  return { joint, end: add(hip, mulVec(dir, d2)) };
}

/** A bone of a skeleton posed in the world: it turns about its rest pivot `rest` so that `restDir` becomes `newDir`, with its pivot at `world`. */
export function bone(rest, world, restDir, newDir, extra = null) {
  let turn = turnBetween(norm(restDir), norm(newDir));
  if (extra) turn = mul(extra, turn);
  return mul(
    translate(world[0], world[1], world[2]),
    mul(turn, translate(-rest[0], -rest[1], -rest[2])),
  );
}

/**
 * A leg of two bones that reaches from the hip `hipWorld` to the foot `footWorld` (the end of its second bone): the two
 * transforms of the bones, and where the joint and the foot are.
 * @param {{hip: number[], joint: number[], end: number[]}} rest  the leg at rest (the shape's coordinates)
 */
export function legPose(rest, hipWorld, footWorld, pole) {
  const upper = length(sub(rest.joint, rest.hip));
  const lower = length(sub(rest.end, rest.joint));
  const ik = twoBone(hipWorld, footWorld, upper, lower, pole);
  return {
    upper: bone(rest.hip, hipWorld, sub(rest.joint, rest.hip), sub(ik.joint, hipWorld)),
    lower: bone(rest.joint, ik.joint, sub(rest.end, rest.joint), sub(ik.end, ik.joint)),
    joint: ik.joint,
    end: ik.end,
  };
}
