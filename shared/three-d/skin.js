// Skinning on the CPU (DEC-127, shared in DEC-146): every vertex of a mesh from `tube.js` follows two joints, by weight.
// A joint is a 2D transform in the plane of the picture (x right, y DOWN, as the gaits of the farm house work); z, towards the
// viewer, is moved only by a joint that carries a swing out to the side: three more numbers on its transform, [slope, the
// height it starts at, the offset there], that move a point in z by how far below that height it is. A shape is built with
// y up; `apply` and `skin` turn one into the other. Pure.

// A 2D transform is [a, b, c, d, tx, ty]: x' = a x + c y + tx, y' = b x + d y + ty (the matrix of Pixi).
export const IDENTITY = [1, 0, 0, 1, 0, 0];
export const translate = (x, y) => [1, 0, 0, 1, x, y];
export const rotate = (r) => [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0];
export const scaleY = (s) => [1, 0, 0, s, 0, 0];
/** `m` after `n` (n is applied first). */
export const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
export const chain = (...ms) => ms.reduce((acc, m) => mul(acc, m));
/** A turn about the point (x, y). */
export const about = (r, x, y) => chain(translate(x, y), rotate(r), translate(-x, -y));

/** Where a point of the shape (y up) is under a transform (the result is y up again). */
export function apply(m, x, y) {
  const yd = -y;
  return [m[0] * x + m[2] * yd + m[4], -(m[1] * x + m[3] * yd + m[5])];
}

/**
 * Moves the vertices of a mesh to the pose: each follows its two joints, by weight. The normals turn with them.
 * @param {ReturnType<ReturnType<typeof import('./tube.js').createBuilder>['build']>} mesh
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
}
