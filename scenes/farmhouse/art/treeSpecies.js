// The three kinds of tree in the yard (scenes/farmhouse/DESIGN.md table 4.2), as data for treeWood.js and treeCrown.js.
// Units of a tree of scale 1, y up is negative. `guides`: the trunk and scaffold limbs, the first of each on the wood
// before it. `crown`: ellipses [x, y, rx, ry, points] the branches grow into. `trop`: where growth leans.
// `twig`: the fine wood (angle off its branch, length, `opposite` pairs or one side at a time, where it bends).
// `frame`: how far the picture reaches to each side of the trunk and above its foot.

/** How much taller than wide the birch is drawn: its trunks and crown are stretched upward, its leaves are not. */
const TALL = 1.25;
const up = ([x, y]) => [x, y * TALL];

// White birch: two slim white stems running nearly straight to the top, fine dark twigs that hang.
const birch = {
  bark: '#dedacf',
  fine: '#59463f',
  texture: 'birch',
  trunk: 14,
  crook: 0.15,
  frame: { half: 118, top: 335 },
  guides: [
    [
      [-6, 0],
      [-10, -51],
      [-14, -102],
      [-17, -153],
      [-19, -204],
    ],
    [
      [6, 0],
      [10, -54],
      [14, -109],
      [18, -163],
      [21, -218],
    ],
    [
      [-16, -96],
      [-30, -122],
      [-40, -140],
    ],
    [
      [11, -108],
      [30, -132],
      [40, -150],
    ],
  ].map((guide) => guide.map(up)),
  crown: [
    [-22, -142, 36, 62, 150],
    [22, -156, 36, 66, 162],
    [0, -200, 30, 34, 50],
  ].map(([x, y, rx, ry, points]) => [x, y * TALL, rx, ry * TALL, points]),
  trop: [0, -0.34],
  jitter: 0.24,
  twig: {
    angle: [0.5, 1.0],
    len: [10, 24],
    opposite: false,
    trop: [0, 0.85],
    kink: 0.2,
    width: 0.62,
    spurs: 1,
  },
  leafSize: [5.4, 3.9],
  density: 0.85,
  hanging: true,
  green: ['#6d9443', '#7ca24e', '#5f853a'],
  young: '#a3c25c',
  autumn: ['#e6c02f', '#f0d24a', '#d8ac2a', '#dfc647'],
};

export const SPECIES = {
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
  birch,
  // the same birch seen from the other side, so that neighbours are not copies
  birchMirrored: {
    ...birch,
    guides: birch.guides.map((guide) => guide.map(([x, y]) => [-x, y])),
    crown: birch.crown.map(([x, ...rest]) => [-x, ...rest]),
  },
};
