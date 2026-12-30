// The four kinds of tree in the yard (two of them birches) (scenes/farmhouse/DESIGN.md table 4.2), as data for treeWood.js and treeCrown.js.
// Units of a tree of scale 1, y up is negative. `guides`: the trunk and scaffold limbs, the first of each on the wood
// before it. `crown`: ellipses [x, y, rx, ry, points] the branches grow into. `trop`: where growth leans.
// `twig`: the fine wood (angle off its branch, length, `opposite` pairs or one side at a time, where it bends).
// `frame`: how far the picture reaches to each side of the trunk and above its foot. A birch has a `shape` instead of
// `guides`, `crown` (only the place its leaves are lit from), `trop` and `twig` (birchWood.js grows it).

// The two white birches (birchWood.js grows them; the numbers of `shape` are in the unit of that file, 1/0.44 of a
// unit of the yard). Alike: white bark with black marks, a dark cracked foot, dark twigs that hang, small hanging leaves.
const birch = {
  bark: '#dedacf',
  fine: '#4a3d37',
  texture: 'birch',
  trunk: 13,
  twig: { width: 0.55 },
  leafSize: [5.6, 4],
  cluster: [5, 8],
  hanging: true,
  green: ['#6d9443', '#7ca24e', '#5f853a'],
  young: '#a3c25c',
  autumn: ['#e6c02f', '#f0d24a', '#d8ac2a', '#dfc647'],
};

export const SPECIES = {
  // Silver birch: one tall leader with a slight lean and an uneven crown, long limbs that arch over and hang.
  birchSilver: {
    ...birch,
    frame: { half: 140, top: 340 },
    crown: [[0, -188, 85, 95, 0]],
    density: 0.95,
    shape: {
      d1: 24,
      d2: 19,
      d3: 12,
      up: 0.35,
      d1len: 1.15,
      sideLen: [0.8, 1.2],
      skip: 0.14,
      g: 1,
      angLow: 1.05,
      angHigh: 0.55,
      len0: 40,
      len1: 150,
      trunks: [
        { bx: 0, H: 620, lean: 40, sway: 22, phase: 0.5, w0: 24, w1: 3.2, branches: 24, t0: 0.34 },
      ],
    },
  },
  // Paper-birch clump: three stems from one root that lean apart, rising limbs and a fuller, rounder crown.
  birchClump: {
    ...birch,
    frame: { half: 140, top: 340 },
    crown: [[0, -188, 95, 95, 0]],
    density: 1.15,
    shape: {
      d1: 21,
      d2: 18,
      d3: 12,
      up: 0.55,
      d1len: 1,
      sideLen: [1, 1],
      skip: 0.1,
      g: 0.55,
      angLow: 0.85,
      angHigh: 0.42,
      len0: 30,
      len1: 125,
      trunks: [
        {
          bx: -34,
          H: 540,
          lean: -85,
          sway: 14,
          phase: 1.9,
          w0: 21,
          w1: 2.8,
          branches: 12,
          t0: 0.4,
          crown: 0.9,
        },
        { bx: 4, H: 630, lean: 14, sway: 20, phase: 4.1, w0: 26, w1: 3.4, branches: 13, t0: 0.36 },
        {
          bx: 38,
          H: 500,
          lean: 100,
          sway: -15,
          phase: 2.6,
          w0: 19,
          w1: 2.6,
          branches: 13,
          t0: 0.42,
          crown: 0.85,
        },
      ],
    },
  },
  // Yoshino flowering cherry: short trunk, forks low into rising then spreading limbs, a wide umbrella of a crown.
  cherry: {
    bark: '#70504a',
    fine: '#5b3f3d',
    texture: 'lenticels',
    trunk: 21,
    frame: { half: 140, top: 225 },
    guides: [
      [
        [0, 0],
        [2, -24],
        [-1, -46],
      ],
      [
        [-1, -46],
        [-20, -68],
        [-42, -84],
        [-62, -96],
      ],
      [
        [-1, -46],
        [-10, -80],
        [-20, -114],
        [-26, -142],
      ],
      [
        [-1, -46],
        [12, -76],
        [16, -112],
        [26, -146],
      ],
      [
        [-1, -46],
        [22, -64],
        [46, -82],
        [66, -90],
      ],
    ],
    crown: [
      [0, -122, 98, 58, 330],
      [-58, -100, 40, 28, 60],
      [58, -100, 40, 28, 60],
    ],
    trop: [0, -0.1],
    jitter: 0.22,
    twig: {
      angle: [0.55, 1.05],
      len: [8, 17],
      opposite: false,
      trop: [0, -0.15],
      kink: 0.3,
      width: 0.85,
      spurs: 2,
    },
    leafSize: [6.8, 3.7],
    density: 1.3,
    busy: 0.6,
    green: ['#4f7238', '#5c8041', '#456634'],
    young: '#94804a',
    autumn: ['#d8982f', '#c76a2c', '#b4562f', '#e0b23e'],
  },
  // Flowering dogwood: low branching into flat tiers, opposite twigs that turn up at the tips, blocky bark.
  dogwood: {
    bark: '#6f6259',
    fine: '#5c4c46',
    texture: 'blocks',
    trunk: 15,
    frame: { half: 130, top: 215 },
    guides: [
      [
        [0, 0],
        [-3, -26],
        [1, -54],
        [3, -84],
        [-1, -116],
        [1, -146],
        [0, -160],
      ],
      [
        [-3, -30],
        [-24, -56],
        [-48, -66],
        [-72, -72],
      ],
      [
        [1, -54],
        [24, -86],
        [46, -96],
        [68, -98],
      ],
      [
        [3, -84],
        [-20, -112],
        [-42, -122],
        [-56, -126],
      ],
      [
        [-1, -116],
        [18, -142],
        [36, -148],
      ],
    ],
    crown: [
      [-40, -72, 50, 12, 85],
      [30, -97, 56, 13, 100],
      [-26, -123, 52, 13, 90],
      [14, -147, 44, 12, 75],
      [0, -167, 24, 10, 35],
    ],
    trop: [0, -0.04],
    jitter: 0.2,
    twig: {
      angle: [0.75, 1.15],
      len: [7, 12],
      opposite: true,
      trop: [0, -0.55],
      kink: 0.15,
      width: 0.9,
      spurs: 0,
    },
    leafSize: [8, 4.6],
    density: 0.92,
    flat: 0.52,
    green: ['#48692f', '#557a37', '#3d5c2b'],
    young: '#8cab52',
    autumn: ['#8c2f3a', '#a33d3c', '#74263a', '#b0503c'],
  },
};
