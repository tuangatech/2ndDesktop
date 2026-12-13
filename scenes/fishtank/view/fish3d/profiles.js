// The shape of each 3D fish, as side-view curves (DEC-121). Lengths are shares of the length from nose to tail
// tip; u runs from the nose (0) to the root of the tail (1). `back`, `belly` and `width` are the half heights and
// the half width of the body; a fin's `height` runs from its front (0) to its back (1) and `lean` is how far its
// rays slant to the tail at those two ends, in radians; `tail` is the outline of the tail fin as [a, x, y], a from
// the top ray to the bottom ray. A species without a profile is drawn flat (RopeBody.js).

export const profiles = {
  clownfish: {
    bodyLength: 0.79,
    back: [
      [0, 0],
      [0.025, 0.055],
      [0.1, 0.12],
      [0.25, 0.18],
      [0.42, 0.195],
      [0.62, 0.162],
      [0.8, 0.098],
      [0.92, 0.066],
      [1, 0.064],
    ],
    belly: [
      [0, 0],
      [0.025, 0.04],
      [0.1, 0.095],
      [0.25, 0.155],
      [0.45, 0.175],
      [0.62, 0.148],
      [0.8, 0.09],
      [0.92, 0.062],
      [1, 0.06],
    ],
    width: [
      [0, 0],
      [0.03, 0.045],
      [0.12, 0.082],
      [0.3, 0.098],
      [0.52, 0.084],
      [0.72, 0.052],
      [0.88, 0.028],
      [1, 0.017],
    ],
    eye: { u: 0.13, y: 0.04, r: 0.043 },
    dorsal: {
      from: 0.25,
      to: 0.9,
      lean: [0.35, 1],
      height: [
        [0, 0.015],
        [0.14, 0.075],
        [0.38, 0.066],
        [0.52, 0.05],
        [0.72, 0.105],
        [0.9, 0.085],
        [1, 0.02],
      ],
    },
    anal: {
      from: 0.62,
      to: 0.9,
      lean: [0.4, 1],
      height: [
        [0, 0.02],
        [0.35, 0.1],
        [0.75, 0.085],
        [1, 0.015],
      ],
    },
    tail: [
      [0, -0.411, 0.137],
      [0.25, -0.476, 0.082],
      [0.5, -0.5, 0],
      [0.75, -0.476, -0.082],
      [1, -0.411, -0.137],
    ],
    pectoral: { u: 0.34, theta: 1.85, sweep: 0.55, drop: 0.22, spread: 0.85, length: 0.15 },
    pelvic: { u: 0.37, theta: 2.85, sweep: 0.25, drop: 0.95, spread: 0.35, length: 0.12 },
  },
};
