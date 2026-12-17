// The skeleton of a four-legged animal and how it moves the vertices of a mesh (DEC-127). The pose is the `Frame` of
// game/animalPose.js (the same numbers the sprites follow); here it becomes one 2D transform for each of 12 joints, in
// the same space and with the same order of operations as the containers of animalView.js, so the 3D body stands and
// walks exactly where the flat one did. z (towards the viewer) is not touched by any joint: a leg stays on its side.
//
// Joints: 0 torso, 1 head, 2 ear, 3 tail, 4 to 7 the four upper legs, 8 to 11 the four lower legs, 12 to 15 the four
// hooves below the fetlock (in the order of the rig: near hind, near fore, far hind, far fore). A hoof follows its lower leg
// and folds back at the fetlock by the frame's `fetlock` (the 3D horse, DEC-135); without one it is the lower leg.
//
// The gait works with y down (a hip is at a negative y); a shape is built with y up. `skin` turns one into the other.

export const JOINT = { torso: 0, head: 1, ear: 2, tail: 3, thigh: 4, shin: 8, hoof: 12, count: 16 };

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
 * @returns {number[][]}  the 12 transforms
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
 */
export function skin(mesh, matrices, position, normal) {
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
    position[k + 2] = z;
    const nx = rn[k];
    const nyd = -rn[k + 1];
    let ox = a[0] * nx + a[2] * nyd;
    let oy = a[1] * nx + a[3] * nyd;
    if (w > 0) {
      const bx = b[0] * x + b[2] * yd + b[4];
      const by = b[1] * x + b[3] * yd + b[5];
      position[k] = ax + (bx - ax) * w;
      position[k + 1] = -(ay + (by - ay) * w);
      ox += (b[0] * nx + b[2] * nyd - ox) * w;
      oy += (b[1] * nx + b[3] * nyd - oy) * w;
    }
    const nz = rn[k + 2];
    const len = Math.hypot(ox, oy, nz) || 1;
    normal[k] = ox / len;
    normal[k + 1] = -oy / len;
    normal[k + 2] = nz / len;
  }
}

export { IDENTITY };
