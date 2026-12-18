// The small vector maths of the 3D meshes of every scene (DEC-146): points and directions are plain [x, y, z] arrays.
// Pure. Each function gives exactly the numbers the copies it replaced gave to the fish tank, whose pictures are pinned.

export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/**
 * The direction of `v`, length 1. A vector of no length gives `fallback` when one is given (any length under 1e-9),
 * else itself.
 * @param {number[]} v
 * @param {number[]} [fallback]
 */
export function unit(v, fallback) {
  const l = Math.hypot(v[0], v[1], v[2]);
  if (fallback && l < 1e-9) return fallback;
  const d = l || 1;
  return [v[0] / d, v[1] / d, v[2] / d];
}

export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** 0 below `a`, 1 above `b`, and a smooth step between. */
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
