// Skinning on the CPU for the lake's animals: every vertex of a shape (`build3.js`) follows two joints, by weight, and a joint
// is a full 3D transform (`math3.js`), so a wing can beat and a neck can bend in any direction. The normals turn with them.
// Pure.

/**
 * @param {ReturnType<ReturnType<typeof import('./build3.js').createShape>['build']>} mesh
 * @param {number[][]} matrices  one transform for each joint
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
    const w = wb[i];
    const x = rp[k];
    const y = rp[k + 1];
    const z = rp[k + 2];
    const nx = rn[k];
    const ny = rn[k + 1];
    const nz = rn[k + 2];
    let px = a[0] * x + a[1] * y + a[2] * z + a[3];
    let py = a[4] * x + a[5] * y + a[6] * z + a[7];
    let pz = a[8] * x + a[9] * y + a[10] * z + a[11];
    let qx = a[0] * nx + a[1] * ny + a[2] * nz;
    let qy = a[4] * nx + a[5] * ny + a[6] * nz;
    let qz = a[8] * nx + a[9] * ny + a[10] * nz;
    if (w > 0) {
      const b = matrices[jb[i]];
      px += (b[0] * x + b[1] * y + b[2] * z + b[3] - px) * w;
      py += (b[4] * x + b[5] * y + b[6] * z + b[7] - py) * w;
      pz += (b[8] * x + b[9] * y + b[10] * z + b[11] - pz) * w;
      qx += (b[0] * nx + b[1] * ny + b[2] * nz - qx) * w;
      qy += (b[4] * nx + b[5] * ny + b[6] * nz - qy) * w;
      qz += (b[8] * nx + b[9] * ny + b[10] * nz - qz) * w;
    }
    const l = Math.hypot(qx, qy, qz) || 1;
    position[k] = px;
    position[k + 1] = py;
    position[k + 2] = pz;
    normal[k] = qx / l;
    normal[k + 1] = qy / l;
    normal[k + 2] = qz / l;
  }
}
