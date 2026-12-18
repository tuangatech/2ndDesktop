// The skeleton of a four-legged animal and how it moves the vertices of a mesh (DEC-127). The pose is the `Frame` of
// game/animalPose.js (the same numbers the sprites followed); here it becomes one 2D transform for each of 12 joints, in
// the same space and with the same order of operations as the containers of the old sprite view (removed in DEC-141), so the
// 3D body stands and walks exactly where the flat one did. z (towards the viewer) is not touched by any joint: a leg stays on its side.
//
// Joints: 0 torso, 1 head, 2 ear, 3 tail, 4 to 7 the four upper legs, 8 to 11 the four lower legs, 12 to 15 the four
// hooves below the fetlock (in the order of the rig: near hind, near fore, far hind, far fore). A hoof follows its lower leg
// and folds back at the fetlock by the frame's `fetlock` (the 3D horse, DEC-135); without one it is the lower leg. 16 and
// 17 are the middle and the end of a tail with joints along it (the 3D cow, DEC-137, `joints.tailMid` and `tailEnd`): each
// bends against the piece above by the frame's `tailBend`; without them they are the tail. A tail joint may also carry a
// swing out to the side (`tailSide`), the one movement that leaves the plane of the body: three more numbers on its
// transform, [slope, the height it starts at, the offset there], that move a point in z by how far below that height it is.
//
// The gait works with y down (a hip is at a negative y); a shape is built with y up. `skin` turns one into the other.

export const JOINT = {
  torso: 0,
  head: 1,
  ear: 2,
  tail: 3,
  thigh: 4,
  shin: 8,
  hoof: 12,
  tailMid: 16,
  tailEnd: 17,
  count: 18,
};

// A 2D transform is [a, b, c, d, tx, ty]: x' = a x + c y + tx, y' = b x + d y + ty (the matrix of Pixi).
const IDENTITY = [1, 0, 0, 1, 0, 0];
const translate = (x, y) => [1, 0, 0, 1, x, y];
const rotate = (r) => [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0];
const scaleY = (s) => [1, 0, 0, s, 0, 0];
/** `m` after `n` (n is applied first). */
const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const chain = (...ms) => ms.reduce((acc, m) => mul(acc, m));
/** A turn about the point (x, y). */
const about = (r, x, y) => chain(translate(x, y), rotate(r), translate(-x, -y));

/**
 * @param {import('../game/gait.js').Rig} rig
 * @param {{head: number[], ear: number[], tail: number[]}} joints  where the head, ear and tail turn (y down, as the rig)
 * @param {import('../game/animalPose.js').Frame} frame
 * @returns {number[][]}  the transforms, one for each joint
 */
export function jointMatrices(rig, joints, frame) {
  const torso = chain(
    translate(rig.pivot, -rig.hipRest + frame.drop),
    rotate(frame.rotation),
    scaleY(frame.breath),
    translate(-rig.pivot, rig.hipRest),
  );
  const [hx, hy] = joints.head;
  const [ex, ey] = joints.ear;
  const [tx, ty] = joints.tail;
  // The head turns about the base of the neck and is lowered by `reach`; the ear turns about its root, on the head.
  const headTurn = chain(translate(hx, hy + frame.reach), rotate(frame.head), translate(-hx, -hy));
  const head = mul(torso, headTurn);
  const ear = mul(head, about(frame.ear, ex, ey));
  const tail = mul(torso, about(frame.tail, tx, ty));
  const matrices = new Array(JOINT.count);
  matrices[JOINT.torso] = torso;
  matrices[JOINT.head] = head;
  matrices[JOINT.ear] = ear;
  matrices[JOINT.tail] = tail;
  matrices[JOINT.tailMid] = tail;
  matrices[JOINT.tailEnd] = tail;
  if (joints.tailMid && joints.tailEnd) {
    const [bend1, bend2] = frame.tailBend ?? [0, 0];
    const mid = mul(tail, about(bend1, joints.tailMid[0], joints.tailMid[1]));
    const end = mul(mid, about(bend2, joints.tailEnd[0], joints.tailEnd[1]));
    const side = frame.tailSide;
    if (side) {
      // The swing to the side, piece by piece: each starts where the one above has put its joint.
      const tops = [-ty, -joints.tailMid[1], -joints.tailEnd[1]];
      const shift1 = side[0] * (tops[0] - tops[1]);
      const shift2 = shift1 + side[1] * (tops[1] - tops[2]);
      tail.push(side[0], tops[0], 0);
      mid.push(side[1], tops[1], shift1);
      end.push(side[2], tops[2], shift2);
    }
    matrices[JOINT.tailMid] = mid;
    matrices[JOINT.tailEnd] = end;
  }
  rig.legs.forEach((leg, i) => {
    const posed = frame.legs[i];
    const { hip, upper } = legOf(rig, leg);
    // The upper leg turns about its hip (which the gait has placed), the lower leg about the knee, a thigh down.
    const thigh = chain(
      translate(posed.hip[0], posed.hip[1]),
      rotate(posed.thigh),
      translate(-leg.x, hip),
    );
    matrices[JOINT.thigh + i] = thigh;
    const shin = chain(
      translate(posed.hip[0], posed.hip[1]),
      rotate(posed.thigh),
      translate(0, upper),
      rotate(posed.shin),
      translate(0, -upper),
      translate(-leg.x, hip),
    );
    matrices[JOINT.shin + i] = shin;
    // The hoof turns about the fetlock, on the lower leg (`hoof`, against the lower leg: the gait of a rig with a fetlock).
    const fold = posed.hoof ?? 0;
    matrices[JOINT.hoof + i] = fold
      ? mul(shin, about(fold, leg.x, -fetlockHeight(rig, leg)))
      : shin;
  });
  return matrices;
}

/**
 * The numbers of one leg at rest (y up): the height of its hip and the lengths of its two pieces (its own, or the rig's).
 * @param {import('../game/gait.js').Rig} rig
 * @param {import('../game/gait.js').Leg} leg
 */
export function legOf(rig, leg) {
  const hip = leg.hipY ?? rig.hipRest;
  const upper = leg.thigh ?? rig.thigh;
  const lower = leg.shin ?? rig.shin;
  return { hip, upper, lower, knee: hip - upper, sole: hip - upper - lower };
}

/** The height of a leg's fetlock at rest (y up), where its hoof folds. */
export const fetlockHeight = (rig, leg) => legOf(rig, leg).sole + (rig.fetlock?.height ?? 0);

/** Where a point of the shape (y up) is under a transform (the result is y up again). */
export function apply(m, x, y) {
  const yd = -y;
  return [m[0] * x + m[2] * yd + m[4], -(m[1] * x + m[3] * yd + m[5])];
}

/**
 * Moves the vertices of a mesh to the pose: each follows its two joints, by weight. The normals turn with them.
 * @param {ReturnType<ReturnType<typeof import('./mesh.js').createBuilder>['build']>} mesh
 * @param {number[][]} matrices
 * @param {Float32Array} position  out
 * @param {Float32Array} normal  out
 * @param {{yaw: number, at: number[]} | null} [look]  the head turned `yaw` radians to one side about the vertical axis through
 *        the base of the neck, `at` (DEC-157, the same sense as the body's heading: positive goes to the viewer's side); the
 *        ear goes with the head and the neck only partly, by its weights
 */
export function skin(mesh, matrices, position, normal, look = null) {
  const { count, ja, jb, wb } = mesh;
  const rp = mesh.position;
  const rn = mesh.normal;
  for (let i = 0; i < count; i++) {
    const k = i * 3;
    const a = matrices[ja[i]];
    const b = matrices[jb[i]];
    const w = wb[i];
    const x = rp[k];
    const yd = -rp[k + 1];
    const z = rp[k + 2];
    const ax = a[0] * x + a[2] * yd + a[4];
    const ay = a[1] * x + a[3] * yd + a[5];
    position[k] = ax;
    position[k + 1] = -ay;
    // The swing of a tail to the side (only the tail joints of a tail with joints have it).
    position[k + 2] = a.length > 6 ? z + a[6] * (a[7] - rp[k + 1]) + a[8] : z;
    const nx = rn[k];
    const nyd = -rn[k + 1];
    let ox = a[0] * nx + a[2] * nyd;
    let oy = a[1] * nx + a[3] * nyd;
    if (w > 0) {
      const bx = b[0] * x + b[2] * yd + b[4];
      const by = b[1] * x + b[3] * yd + b[5];
      position[k] = ax + (bx - ax) * w;
      position[k + 1] = -(ay + (by - ay) * w);
      if (b.length > 6 || a.length > 6) {
        const za = a.length > 6 ? a[6] * (a[7] - rp[k + 1]) + a[8] : 0;
        const zb = b.length > 6 ? b[6] * (b[7] - rp[k + 1]) + b[8] : 0;
        position[k + 2] = z + za + (zb - za) * w;
      }
      ox += (b[0] * nx + b[2] * nyd - ox) * w;
      oy += (b[1] * nx + b[3] * nyd - oy) * w;
    }
    const nz = rn[k + 2];
    const len = Math.hypot(ox, oy, nz) || 1;
    normal[k] = ox / len;
    normal[k + 1] = -oy / len;
    normal[k + 2] = nz / len;
  }
  if (look && Math.abs(look.yaw) > 1e-4) turnHead(mesh, position, normal, look);
}

/** The head (and its ear) turned to one side, each vertex by its weight on the head: a turn about the vertical axis. */
function turnHead({ count, ja, jb, wb }, position, normal, { yaw, at }) {
  for (let i = 0; i < count; i++) {
    const w = wb[i];
    const weight =
      (ja[i] === JOINT.head || ja[i] === JOINT.ear ? 1 - w : 0) +
      (jb[i] === JOINT.head || jb[i] === JOINT.ear ? w : 0);
    if (weight <= 0) continue;
    const c = Math.cos(yaw * weight);
    const s = Math.sin(yaw * weight);
    const k = i * 3;
    const dx = position[k] - at[0];
    const dz = position[k + 2];
    position[k] = at[0] + dx * c - dz * s;
    position[k + 2] = dx * s + dz * c;
    const nx = normal[k];
    const nz = normal[k + 2];
    normal[k] = nx * c - nz * s;
    normal[k + 2] = nx * s + nz * c;
  }
}

export { IDENTITY };
