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
// The gait works with y down (a hip is at a negative y); a shape is built with y up. `skin` (shared/three-d/skin.js) turns
// one into the other.
import { FROM, STATIONS, TO } from '../game/spine.js';
import {
  about,
  chain,
  mul,
  rotate,
  scaleY,
  skin,
  translate,
} from '../../../shared/three-d/skin.js';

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
    const hoof = fold ? mul(shin, about(fold, leg.x, -fetlockHeight(rig, leg))) : shin;
    matrices[JOINT.hoof + i] = hoof;
    // The foot set out to the side (game/spine.js): the whole leg below the hip is sheared in z, as the tail's pieces are.
    const splay = frame.splay?.[i];
    if (splay) {
      for (const m of new Set([thigh, shin, hoof])) m.push(splay, hip, 0);
    }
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

/**
 * The pose of a mesh (the shared `skin`) and then the head turned `look.yaw` radians to one side about the vertical axis
 * through the base of the neck, `look.at` (DEC-157, the same sense as the body's heading: positive goes to the viewer's
 * side); the ear goes with the head and the neck only partly, by its weights.
 * @param {Parameters<typeof skin>[0]} mesh
 * @param {number[][]} matrices
 * @param {Float32Array} position  out
 * @param {Float32Array} normal  out
 * @param {{yaw: number, at: number[]} | null} [look]
 * @param {import('../game/spine.js').Spine | null} [spine]  the back's movements out of the plane (DEC-190)
 */
export function skinLooking(mesh, matrices, position, normal, look = null, spine = null) {
  skin(mesh, matrices, position, normal);
  if (look && Math.abs(look.yaw) > 1e-4) turnHead(mesh, position, normal, look);
  if (spine?.active) bendSpine(mesh.count, position, normal, spine);
}

/**
 * The movements of the back that leave the plane of the picture (game/spine.js), after the pose and the turn of the head:
 * each vertex is moved out to the side by its place along the body, turned about the vertical axis by the way the spine
 * points there (a curve into a turn, a sway), and tilted by the roll. A leg goes with it down to the hip and is set back to
 * its foot by the leg's own shear (`splay`), so the feet stay where they stood.
 * @param {number} count
 * @param {Float32Array} position  in and out
 * @param {Float32Array} normal  in and out
 * @param {import('../game/spine.js').Spine} spine
 */
export function bendSpine(count, position, normal, spine) {
  const {
    from,
    span,
    height,
    z: stationZ,
    sin: stationSin,
    cos: stationCos,
    roll: stationRoll,
  } = spine;
  const last = STATIONS - 1;
  const scale = last / ((TO - FROM) * span);
  for (let i = 0; i < count; i++) {
    const k = i * 3;
    // The place along the spine, between two stations.
    let s = (position[k] - from - FROM * span) * scale;
    s = s < 0 ? 0 : s > last ? last : s;
    const a = s | 0;
    const b = a < last ? a + 1 : a;
    const r = s - a;
    const zc = stationZ[a] + (stationZ[b] - stationZ[a]) * r;
    const sn = stationSin[a] + (stationSin[b] - stationSin[a]) * r;
    const cs = stationCos[a] + (stationCos[b] - stationCos[a]) * r;
    const roll = stationRoll[a] + (stationRoll[b] - stationRoll[a]) * r;
    const x = position[k];
    const y = position[k + 1];
    const z = position[k + 2];
    position[k] = x - z * sn;
    position[k + 1] = y + z * roll;
    position[k + 2] = zc + z * cs - (y - height) * roll;
    const nx = normal[k];
    const nz = normal[k + 2];
    normal[k] = nx * cs - nz * sn;
    normal[k + 2] = nx * sn + nz * cs;
  }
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
