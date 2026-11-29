// The five shop fronts (pure): the facade of each shop, two floors high, with a full-glass shop window that shows its
// inside. Every shop is a list of drawing operations (draw.js) in the picture's coordinates, built back to front: the
// wall and the modern floor above (flat roof, clean cladding, big thin-framed windows), then the shop front (sign, piers, windows and what is behind the glass, the door)
// and the awning. The fashion boutiques and the decor store have glass to the floor; the cafe and the restaurant glow
// warm. The names on the signs are made up; they are drawn with the stroke lettering (lettering.js), not a font.
import { makeRng } from '../../../shared/rng.js';
import { LINES, SHOPS } from '../layout.js';
import { darker, lighter, mix } from './colour.js';
import { ball, ellipse, glow, gradient, line, path, poly, rect } from './draw.js';
import { lettering } from './lettering.js';
import { leaf } from './furniture.js';

const { belt, storefront: BAND_TOP, ground: GROUND } = LINES;
const BAND_H = 58;
const PANE_TOP = BAND_TOP + BAND_H + 10; // 642
const PANE_BOTTOM = 822;
const CREAM = '#efe6d2';

/** Where each door is (design units) and which way the door glass faces: the people of a later scene use it. */
export const DOORS = Object.freeze({
  'boutique-rose': { x: 340, w: 92 },
  'cafe-luma': { x: 910, w: 92 },
  'boutique-oak': { x: 1220, w: 92 },
  'decor-hearth': { x: 1580, w: 92 },
  'restaurant-nora': { x: 2020, w: 92 },
});

// ---------------------------------------------------------------------------------------------------------------
// The floor above: modern. A flat roof with a thin cap, clean cladding (panels, timber slats, smooth render), a slim
// fascia over the shop front, and big windows in thin dark frames with a lit room behind the glass.

const METAL = '#2b2f2c';

/** Flat cladding panels with thin vertical joints; a few panels a touch lighter or darker. */
function panelWall(x0, w, top, bottom, base, seed, joint = 64) {
  const rng = makeRng(seed);
  const ops = [
    rect(x0, top, w, bottom - top, gradient(top, bottom, lighter(base, 0.06), darker(base, 0.08))),
  ];
  for (let x = x0; x < x0 + w; x += joint) {
    const pw = Math.min(joint, x0 + w - x);
    if (rng.next() < 0.5)
      ops.push(rect(x, top, pw, bottom - top, rng.pick(['#fff6e6', '#2e2a26']), { alpha: 0.05 }));
    if (x > x0)
      ops.push(
        rect(x - 1, top, 2, bottom - top, '#2e2a26', { alpha: 0.22 }),
        rect(x + 1, top, 1.2, bottom - top, '#fff6e6', { alpha: 0.14 }),
      );
  }
  return ops;
}

/** Vertical timber slats. */
function slatWall(x0, w, top, bottom, base, seed) {
  const rng = makeRng(seed);
  const ops = [rect(x0, top, w, bottom - top, darker(base, 0.2))];
  const tones = [base, lighter(base, 0.1), darker(base, 0.08), mix(base, '#8a5a3a', 0.25)];
  for (let x = x0; x < x0 + w; x += 9) {
    const sw = Math.min(7, x0 + w - x);
    ops.push(rect(x, top, sw, bottom - top, rng.pick(tones)));
    ops.push(rect(x, top, 1.6, bottom - top, '#fff6e6', { alpha: 0.18 }));
  }
  ops.push(rect(x0, top, w, bottom - top, gradient(top, bottom, '#fff6e6', '#2e2a26', 0.1, 0.12)));
  return ops;
}

/** Smooth render with a few soft patches of shade. */
function renderWall(x0, w, top, bottom, base, seed) {
  const rng = makeRng(seed);
  const ops = [
    rect(x0, top, w, bottom - top, gradient(top, bottom, lighter(base, 0.12), darker(base, 0.05))),
  ];
  for (let i = 0; i < 6; i++)
    ops.push(
      ellipse(
        x0 + rng.range(0, w),
        rng.range(top, bottom),
        rng.range(30, 90),
        rng.range(14, 30),
        '#2e2a26',
        {
          alpha: 0.035,
        },
      ),
    );
  return ops;
}

/** The flat roof: a thin cap that overhangs a little, and the shade it throws on the wall. */
function roofCap(x0, w, top, colour) {
  return [
    rect(x0 - 2, top - 7, w + 4, 7, colour),
    rect(x0 - 2, top - 7, w + 4, 2.2, lighter(colour, 0.5), { alpha: 0.7 }),
    rect(x0, top, w, 30, gradient(top, top + 30, '#2e2a26', '#2e2a26', 0.24, 0)),
  ];
}

/** A slim fascia over the shop front, with the shade under it. */
function fascia(x0, w, colour) {
  return [
    rect(x0 - 1, belt - 2, w + 2, 14, colour),
    rect(x0 - 1, belt - 2, w + 2, 2.4, lighter(colour, 0.4), { alpha: 0.7 }),
    rect(x0, belt + 12, w, 26, gradient(belt + 12, belt + 38, '#2e2a26', '#2e2a26', 0.3, 0)),
  ];
}

/** The lit room behind a modern window: warm wall, a light strip, pendant globes, a shelf or a plant. */
function modernRoom(x, y, w, h, seed, dusk = false) {
  const rng = makeRng(seed);
  const ops = [
    rect(
      x,
      y,
      w,
      h,
      gradient(y, y + h, dusk ? '#e3b574' : '#f3e8d6', dusk ? '#a8794a' : '#d9c4a2'),
    ),
    rect(x, y + h - 14, w, 14, gradient(y + h - 14, y + h, '#8a6a4a', '#5a4632')),
    rect(x, y, w, 8, '#fff0c8', { alpha: 0.75 }),
    glow(x + w / 2, y + 4, w * 0.7, 46, '#ffe2a0', dusk ? 0.5 : 0.3),
  ];
  const globes = Math.max(1, Math.round(w / 90));
  for (let i = 0; i < globes; i++) {
    const gx = x + (w / globes) * (i + 0.5) + rng.range(-8, 8);
    const gl = rng.range(24, 40);
    ops.push(
      line(
        [
          [gx, y + 8],
          [gx, y + gl],
        ],
        '#2e2a26',
        1.4,
      ),
    );
    ops.push(ball(gx, y + gl + 7, 7, '#fff0c8'), glow(gx, y + gl + 7, 26, 26, '#ffe2a0', 0.55));
  }
  // Furniture: a low shelf with books, or a plant, or a sofa back.
  const kind = rng.int(0, 2);
  if (kind === 0) {
    const sx = x + rng.range(6, Math.max(7, w - 66));
    ops.push(rect(sx, y + h - 54, 58, 40, '#6b4429', { rx: 2 }));
    for (let b = 0; b < 6; b++)
      ops.push(
        rect(
          sx + 4 + b * 8.4,
          y + h - 50,
          6,
          rng.range(12, 18),
          rng.pick(['#c2692f', '#efe4cf', '#3d5f56', '#d9a43c']),
        ),
      );
  } else if (kind === 1) {
    // A potted tree: a slim stem and three round clumps of leaves.
    const px = x + rng.range(20, Math.max(21, w - 20));
    ops.push(
      path(
        `M${px - 9} ${y + h - 14} L${px + 9} ${y + h - 14} L${px + 7} ${y + h - 34} L${px - 7} ${y + h - 34} Z`,
        '#e8dcc4',
      ),
    );
    ops.push(
      line(
        [
          [px, y + h - 34],
          [px, y + h - 70],
        ],
        '#6b4429',
        2.4,
      ),
    );
    for (const [dx, dy, r] of [
      [-9, -76, 11],
      [9, -80, 12],
      [0, -92, 12],
    ])
      ops.push(ellipse(px + dx, y + h + dy + 6, r, r * 0.9, '#4f7a4a'));
  } else {
    const sx = x + rng.range(4, Math.max(5, w - 84));
    ops.push(rect(sx, y + h - 52, 80, 38, rng.pick(['#8a8f94', '#c9923f', '#3d5f56']), { rx: 8 }));
    ops.push(
      rect(sx - 4, y + h - 40, 12, 26, '#6b6f73', { rx: 4 }),
      rect(sx + 72, y + h - 40, 12, 26, '#6b6f73', { rx: 4 }),
    );
  }
  return ops;
}

/**
 * A window of the floor above: one or more panes in one thin dark frame, sky in the glass, a thin sill.
 * @param {{frame?: string, dusk?: boolean, seed?: number}} [o]
 */
function modernWindow(x, y, w, h, panes, o = {}) {
  const { frame = METAL, dusk = false, seed = Math.round(x) } = o;
  const gap = 5;
  const pw = (w - (panes - 1) * gap) / panes;
  const ops = [rect(x - 4, y - 4, w + 8, h + 8, frame)];
  for (let i = 0; i < panes; i++) {
    const px = x + i * (pw + gap);
    ops.push(...modernRoom(px, y, pw, h, seed + i * 7, dusk));
    ops.push(rect(px, y, pw, h * 0.7, gradient(y, y + h * 0.7, '#a9d0ea', '#a9d0ea', 0.34, 0)));
    ops.push(
      path(
        poly(
          [
            [px + pw * 0.12, y + h],
            [px + pw * 0.34, y],
            [px + pw * 0.48, y],
            [px + pw * 0.26, y + h],
          ],
          true,
        ),
        '#fff6e6',
        { alpha: 0.12 },
      ),
    );
  }
  ops.push(rect(x - 8, y + h + 4, w + 16, 4.4, lighter(frame, 0.2)));
  ops.push(
    rect(
      x - 6,
      y + h + 8.4,
      w + 12,
      14,
      gradient(y + h + 8, y + h + 22, '#2e2a26', '#2e2a26', 0.24, 0),
    ),
  );
  return ops;
}

/** Horizontal louvres (a sun screen) over a window. */
function louvres(x, y, w, h, colour) {
  const ops = [];
  for (let by = y; by < y + h; by += 13) {
    ops.push(rect(x, by, w, 6, colour));
    ops.push(rect(x, by, w, 1.6, lighter(colour, 0.35), { alpha: 0.7 }));
    ops.push(rect(x, by + 6, w, 5, '#2e2a26', { alpha: 0.18 }));
  }
  ops.push(rect(x - 4, y - 6, 4, h + 12, colour), rect(x + w, y - 6, 4, h + 12, colour));
  return ops;
}

/** A glass balustrade: pale glass between slim steel posts, with a steel rail on top. */
function glassRail(x, y, w, h = 52) {
  const ops = [rect(x, y, w, h, '#cfe6ee', { alpha: 0.3 })];
  ops.push(rect(x, y, w, h, gradient(y, y + h, '#fff6e6', '#8fb3c2', 0.28, 0.18)));
  ops.push(rect(x - 2, y - 3, w + 4, 4, '#a9adb0'));
  for (let px = x; px <= x + w; px += w / Math.max(1, Math.round(w / 110)))
    ops.push(rect(px - 1.6, y - 2, 3.2, h + 2, '#a9adb0'));
  return ops;
}

// ---------------------------------------------------------------------------------------------------------------
// The glass and what is behind it

/** A shop window pane: the frame, the inside, the sky in the glass and a mullion if it is wide. */
function glassPane(x, y, w, h, frame, inside) {
  const ops = [rect(x - 6, y - 6, w + 12, h + 12, frame, { rx: 3 })];
  ops.push(...inside(x, y, w, h));
  ops.push(rect(x, y, w, h * 0.72, gradient(y, y + h * 0.72, '#a9d0ea', '#a9d0ea', 0.3, 0)));
  ops.push(
    path(
      poly(
        [
          [x + w * 0.1, y + h],
          [x + w * 0.3, y],
          [x + w * 0.44, y],
          [x + w * 0.24, y + h],
        ],
        true,
      ),
      '#fff6e6',
      { alpha: 0.11 },
    ),
  );
  ops.push(
    path(
      poly(
        [
          [x + w * 0.52, y + h],
          [x + w * 0.62, y],
          [x + w * 0.68, y],
          [x + w * 0.58, y + h],
        ],
        true,
      ),
      '#fff6e6',
      { alpha: 0.07 },
    ),
  );
  if (w > 190) {
    const parts = Math.round(w / 175);
    for (let i = 1; i < parts; i++)
      ops.push(rect(x + (w / parts) * i - 2.5, y - 2, 5, h + 4, frame));
  }
  return ops;
}

/** A shop door: a frame, glass with a dark inside, a handle bar and a kick plate. */
function shopDoor(cx, w, frame, glassTop = '#7a8d92', glassBottom = '#3c4a50') {
  const x = cx - w / 2;
  const ops = [rect(x - 2, PANE_TOP - 8, w + 4, GROUND - PANE_TOP + 8, frame, { rx: 3 })];
  ops.push(
    rect(
      x + 7,
      PANE_TOP,
      w - 14,
      GROUND - PANE_TOP - 6,
      gradient(PANE_TOP, GROUND, glassTop, glassBottom),
      { rx: 2 },
    ),
  );
  ops.push(
    rect(
      x + 7,
      PANE_TOP,
      w - 14,
      70,
      gradient(PANE_TOP, PANE_TOP + 70, '#bfe0f2', '#bfe0f2', 0.36, 0),
    ),
  );
  ops.push(rect(cx - 2, PANE_TOP - 8, 4, GROUND - PANE_TOP + 8, frame));
  ops.push(rect(x + 7, GROUND - 48, w - 14, 42, darker(frame, 0.05), { rx: 2 }));
  ops.push(
    rect(cx - 12, PANE_TOP + 92, 4, 52, '#c9a05c', { rx: 2 }),
    rect(cx + 8, PANE_TOP + 92, 4, 52, '#c9a05c', { rx: 2 }),
  );
  ops.push(
    path(
      poly(
        [
          [x + 14, GROUND - 52],
          [x + 30, PANE_TOP + 4],
          [x + 40, PANE_TOP + 4],
          [x + 24, GROUND - 52],
        ],
        true,
      ),
      '#fff6e6',
      { alpha: 0.1 },
    ),
  );
  return ops;
}

/** A dress form: a pole and base, a torso, and an outfit ('dress', 'knit' or 'coat'). */
function mannequin(cx, floor, h, { kind = 'dress', top, bottom = top, accent = null }) {
  const sy = floor - h * 0.8;
  const wy = floor - h * 0.56;
  const skin = '#e6dccb';
  const ops = [
    ellipse(cx, floor - 2, 17, 3.6, '#3a3633'),
    line(
      [
        [cx, floor - 2],
        [cx, wy + 8],
      ],
      '#3a3633',
      3,
    ),
  ];
  ops.push(ellipse(cx, sy - 14, 7, 9, skin), rect(cx - 3, sy - 8, 6, 9, skin));
  if (kind === 'dress') {
    ops.push(
      path(
        `M${cx - 16} ${sy} Q${cx - 16} ${sy - 5} ${cx - 9} ${sy - 5} L${cx + 9} ${sy - 5} Q${cx + 16} ${sy - 5} ${cx + 16} ${sy} L${cx + 10} ${wy} Q${cx + 30} ${floor - h * 0.3} ${cx + 28} ${floor - h * 0.26} Q${cx} ${floor - h * 0.22} ${cx - 28} ${floor - h * 0.26} Q${cx - 30} ${floor - h * 0.3} ${cx - 10} ${wy} Z`,
        top,
      ),
    );
    ops.push(
      path(
        `M${cx - 10} ${wy} L${cx + 10} ${wy} L${cx + 10} ${wy + 5} L${cx - 10} ${wy + 5} Z`,
        accent ?? darker(top, 0.25),
      ),
    );
    ops.push(
      path(
        `M${cx + 6} ${wy + 8} Q${cx + 24} ${floor - h * 0.3} ${cx + 22} ${floor - h * 0.26} L${cx + 10} ${floor - h * 0.25} Q${cx + 14} ${wy + 40} ${cx + 6} ${wy + 8} Z`,
        darker(top, 0.12),
        { alpha: 0.5 },
      ),
    );
  } else {
    const hem = kind === 'coat' ? floor - h * 0.3 : wy + 16;
    ops.push(
      path(
        `M${cx - 18} ${sy} Q${cx - 18} ${sy - 5} ${cx - 10} ${sy - 5} L${cx + 10} ${sy - 5} Q${cx + 18} ${sy - 5} ${cx + 18} ${sy} L${cx + 14} ${hem} L${cx - 14} ${hem} Z`,
        top,
      ),
    );
    ops.push(
      line(
        [
          [cx - 17, sy + 2],
          [cx - 22, sy + 40],
        ],
        top,
        8,
      ),
      line(
        [
          [cx + 17, sy + 2],
          [cx + 22, sy + 40],
        ],
        top,
        8,
      ),
    );
    if (kind === 'knit')
      ops.push(
        rect(cx - 14, hem - 6, 28, 6, darker(top, 0.1)),
        rect(cx - 7, sy - 6, 14, 3, darker(top, 0.15)),
      );
    if (kind !== 'coat') {
      ops.push(
        line(
          [
            [cx - 6, hem],
            [cx - 7, floor - 8],
          ],
          bottom,
          10,
        ),
        line(
          [
            [cx + 6, hem],
            [cx + 7, floor - 8],
          ],
          bottom,
          10,
        ),
      );
    } else if (accent) {
      ops.push(rect(cx - 14, wy - 4, 28, 5, accent));
    }
  }
  return ops;
}

/** A clothes rail: a bar with hangers and garments in autumn colours. */
function clothesRail(x0, x1, y, seed) {
  const rng = makeRng(seed);
  const ops = [
    line(
      [
        [x0, y],
        [x1, y],
      ],
      '#8d8a85',
      3,
    ),
  ];
  const cols = [
    '#b8582e',
    '#d9a43c',
    '#42584c',
    '#7a2f3b',
    '#efe4cf',
    '#4a5a72',
    '#a9482d',
    '#8a8a5a',
  ];
  for (let x = x0 + 8; x < x1 - 6; x += 15) {
    const c = rng.pick(cols);
    const gh = rng.range(44, 66);
    ops.push(
      line(
        [
          [x, y],
          [x, y + 5],
        ],
        '#8d8a85',
        1.6,
      ),
    );
    ops.push(
      path(
        poly(
          [
            [x - 6, y + 5],
            [x + 6, y + 5],
            [x + 8, y + gh],
            [x - 8, y + gh],
          ],
          true,
        ),
        c,
      ),
    );
    ops.push(
      path(
        poly(
          [
            [x + 2, y + 5],
            [x + 6, y + 5],
            [x + 8, y + gh],
            [x + 3, y + gh],
          ],
          true,
        ),
        darker(c, 0.18),
        { alpha: 0.5 },
      ),
    );
  }
  return ops;
}

/** The back wall and the floor of a window. */
function room(x, y, w, h, wallTop, wallBottom, floor) {
  return [
    rect(x, y, w, h, gradient(y, y + h, wallTop, wallBottom)),
    rect(x, y + h - 22, w, 22, gradient(y + h - 22, y + h, floor, darker(floor, 0.2))),
    rect(x, y + h - 24, w, 3, darker(wallBottom, 0.2), { alpha: 0.4 }),
  ];
}

const insideRose = (x, y, w, h) => {
  const floor = y + h - 14;
  return [
    ...room(x, y, w, h, '#f1e4d2', '#e0c9b0', '#a98a6a'),
    ...clothesRail(x + w * 0.62, x + w - 10, y + 52, 11),
    ...mannequin(x + w * 0.16, floor, 150, { kind: 'dress', top: '#b8582e', accent: '#efe4cf' }),
    ...mannequin(x + w * 0.34, floor, 150, { kind: 'knit', top: '#d9a43c', bottom: '#4f4a52' }),
    ...mannequin(x + w * 0.5, floor, 150, {
      kind: 'coat',
      top: '#7a2f3b',
      bottom: '#3e3a3c',
      accent: '#d9b66c',
    }),
    rect(x + w * 0.64, y + h - 60, 62, 40, '#c9a88a', { rx: 3 }),
    rect(x + w * 0.7, y + h - 82, 36, 22, '#efe4cf', { rx: 3 }),
    glow(x + w * 0.5, y + 8, w * 0.5, 40, '#ffe2a0', 0.18),
  ];
};
const insideRoseSmall = (x, y, w, h) => [
  ...room(x, y, w, h, '#f1e4d2', '#e0c9b0', '#a98a6a'),
  ...clothesRail(x + 6, x + w - 6, y + 56, 12),
];

const insideOak = (x, y, w, h) => {
  const floor = y + h - 14;
  const left = [
    ...room(x, y, w, h, '#f3ece0', '#dcd2c2', '#b09474'),
    ...mannequin(x + w * 0.3, floor - 26, 130, { kind: 'knit', top: '#27395c', bottom: '#d9d2c4' }),
    rect(x + w * 0.3 - 30, floor - 26, 60, 26, '#c9a88a', { rx: 3 }),
    ...mannequin(x + w * 0.7, floor - 26, 130, { kind: 'knit', top: '#efe9dc', bottom: '#3a4966' }),
    rect(x + w * 0.7 - 30, floor - 26, 60, 26, '#c9a88a', { rx: 3 }),
    glow(x + w * 0.5, y + 6, w * 0.5, 40, '#ffe2a0', 0.16),
  ];
  return left;
};

const insideCafe = (x, y, w, h) => {
  const ops = [...room(x, y, w, h, '#e6c690', '#cf9d62', '#8a5a3a')];
  // The back shelf with jars and a chalk menu.
  ops.push(
    rect(x + 20, y + 40, w * 0.4, 5, '#6b4429'),
    rect(x + 20, y + 96, w * 0.4, 5, '#6b4429'),
  );
  const rng = makeRng(31);
  for (let jx = x + 28; jx < x + 20 + w * 0.4 - 12; jx += 20) {
    ops.push(
      rect(
        jx,
        y + 40 - rng.range(18, 28),
        13,
        24,
        rng.pick(['#efe4cf', '#c9a05c', '#a9482d', '#7da08c']),
        { rx: 3, alpha: 0.9 },
      ),
    );
    ops.push(
      rect(jx, y + 96 - rng.range(16, 24), 13, 20, rng.pick(['#efe4cf', '#c9a05c', '#8a6240']), {
        rx: 3,
        alpha: 0.9,
      }),
    );
  }
  ops.push(rect(x + w * 0.55, y + 22, w * 0.36, 60, '#2f3f38', { rx: 3 }));
  for (let i = 0; i < 4; i++)
    ops.push(
      line(
        [
          [x + w * 0.58, y + 36 + i * 11],
          [x + w * (0.66 + (i % 2) * 0.08), y + 36 + i * 11],
        ],
        '#efe4cf',
        1.8,
        { alpha: 0.8 },
      ),
    );
  // The counter, an espresso machine, and the pendant lamps.
  ops.push(rect(x + w * 0.34, y + h - 82, w * 0.6, 66, '#8a5a3a'));
  ops.push(rect(x + w * 0.34, y + h - 86, w * 0.6, 8, '#c9a05c', { rx: 2 }));
  ops.push(
    rect(x + w * 0.5, y + h - 118, 52, 32, '#a9a69f', { rx: 4 }),
    rect(x + w * 0.5 + 6, y + h - 126, 40, 10, '#6f6c66', { rx: 3 }),
  );
  ops.push(
    ball(x + w * 0.5 + 12, y + h - 98, 4, '#6b4429'),
    ball(x + w * 0.5 + 38, y + h - 98, 4, '#6b4429'),
  );
  ops.push(
    rect(x + w * 0.74, y + h - 108, 20, 22, '#efe4cf', { rx: 3 }),
    rect(x + w * 0.82, y + h - 100, 30, 14, '#c9a05c', { rx: 3 }),
  );
  for (const px of [0.2, 0.5, 0.8]) {
    const lx = x + w * px;
    ops.push(
      line(
        [
          [lx, y],
          [lx, y + 34],
        ],
        '#2e2a26',
        1.6,
      ),
    );
    ops.push(path(`M${lx - 15} ${y + 46} Q${lx} ${y + 24} ${lx + 15} ${y + 46} Z`, '#3f5f4e'));
    ops.push(glow(lx, y + 52, 46, 36, '#ffe2a0', 0.4));
  }
  return ops;
};

const insideHearth = (x, y, w, h) => {
  const ops = [...room(x, y, w, h, '#f2e8d6', '#e2d3b8', '#a98a6a')];
  const shelf = (sy, sx, sw) =>
    ops.push(rect(sx, sy, sw, 5, '#8a6a46'), rect(sx, sy + 5, sw, 8, '#2e2a26', { alpha: 0.12 }));
  const rng = makeRng(44);
  shelf(y + 60, x + 14, w * 0.46);
  shelf(y + 112, x + 14, w * 0.46);
  for (let sx = x + 24; sx < x + w * 0.46; sx += 30) {
    const k = rng.int(0, 2);
    const colour = rng.pick(['#c2692f', '#3d5f56', '#d9a43c', '#8a3a4a', '#6f8a80']);
    if (k === 0)
      ops.push(
        path(
          `M${sx} ${y + 60} Q${sx - 14} ${y + 40} ${sx - 5} ${y + 24} L${sx + 5} ${y + 24} Q${sx + 14} ${y + 40} ${sx} ${y + 60} Z`,
          colour,
        ),
      );
    else if (k === 1)
      ops.push(
        ellipse(sx, y + 60 - 9, 13, 9, colour),
        rect(sx - 13, y + 60 - 3, 26, 3, darker(colour, 0.2)),
      );
    else
      ops.push(
        rect(sx - 8, y + 60 - 26, 16, 26, colour, { rx: 3 }),
        rect(sx - 4, y + 60 - 32, 8, 7, darker(colour, 0.15)),
      );
    ops.push(
      rect(sx - 9, y + 112 - 18, 18, 18, rng.pick(['#efe4cf', '#c9a05c', '#7da08c']), { rx: 4 }),
    );
  }
  // Framed pictures, a floor lamp with a warm shade, an armchair and a plant.
  const frames = [
    [0.58, 24, 38, 50],
    [0.7, 18, 52, 36],
    [0.82, 32, 36, 44],
  ];
  for (const [fx, fy, fw, fh] of frames) {
    ops.push(
      rect(x + w * fx, y + fy, fw, fh, '#6b4429', { rx: 2 }),
      rect(x + w * fx + 4, y + fy + 4, fw - 8, fh - 8, mix('#e8c98a', '#6f8a80', fx), { rx: 1 }),
    );
    ops.push(
      path(
        poly(
          [
            [x + w * fx + 4, y + fy + fh - 4],
            [x + w * fx + fw * 0.45, y + fy + fh * 0.5],
            [x + w * fx + fw - 4, y + fy + fh - 4],
          ],
          true,
        ),
        '#a9482d',
        { alpha: 0.6 },
      ),
    );
  }
  const ax = x + w * 0.64;
  const floor = y + h - 14;
  ops.push(
    rect(ax, floor - 48, 78, 40, '#c9923f', { rx: 10 }),
    rect(ax - 10, floor - 66, 24, 58, '#b27f33', { rx: 8 }),
    rect(ax + 64, floor - 56, 24, 48, '#b27f33', { rx: 8 }),
    rect(ax - 6, floor - 14, 94, 10, '#8a6a46', { rx: 3 }),
  );
  const lx = x + w * 0.9;
  ops.push(
    line(
      [
        [lx, floor],
        [lx, y + 52],
      ],
      '#3a3633',
      3,
    ),
    path(
      `M${lx - 22} ${y + 54} L${lx - 12} ${y + 22} L${lx + 12} ${y + 22} L${lx + 22} ${y + 54} Z`,
      '#efd9a0',
    ),
    glow(lx, y + 40, 62, 56, '#ffe2a0', 0.42),
  );
  for (const [dx, dy, a] of [
    [-22, -50, -0.9],
    [0, -64, -1.5],
    [22, -48, -2.2],
    [-12, -34, -0.4],
    [14, -36, -2.7],
  ])
    ops.push(leaf(x + 48 + dx, floor + dy, 30, a, '#4f7a4a'));
  ops.push(
    path(
      `M${x + 34} ${floor} L${x + 62} ${floor} L${x + 58} ${floor - 28} L${x + 38} ${floor - 28} Z`,
      '#c2692f',
    ),
  );
  return ops;
};

const insideNora = (x, y, w, h) => {
  const ops = [...room(x, y, w, h, '#5a352c', '#42261f', '#2e2320')];
  const floor = y + h - 14;
  // A wine rack on the back wall, sconces, and tables with candles.
  ops.push(rect(x + w * 0.3, y + 30, w * 0.4, 70, '#2e1c17', { rx: 3 }));
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 7; c++)
      ops.push(
        ball(
          x + w * 0.3 + 14 + c * ((w * 0.4 - 28) / 6),
          y + 44 + r * 16,
          5,
          (r + c) % 3 ? '#6b2a34' : '#7da08c',
        ),
      );
  for (const sx of [0.14, 0.86])
    ops.push(
      rect(x + w * sx - 4, y + 54, 8, 14, '#c9a05c', { rx: 2 }),
      glow(x + w * sx, y + 56, 52, 52, '#ffd890', 0.5),
    );
  const diner = (dx, shirt, hair) => {
    const bx = x + dx;
    ops.push(
      path(
        `M${bx - 18} ${floor - 42} Q${bx - 18} ${floor - 80} ${bx} ${floor - 80} Q${bx + 18} ${floor - 80} ${bx + 18} ${floor - 42} Z`,
        shirt,
      ),
    );
    ops.push(ball(bx, floor - 96, 12, '#e3b890'), ellipse(bx - 2, floor - 102, 12.4, 8.4, hair));
  };
  diner(w * 0.2, '#3d5f56', '#3c2a20');
  diner(w * 0.36, '#d9a43c', '#8a4a32');
  diner(w * 0.66, '#7a2f3b', '#2f2420');
  for (const tx of [0.28, 0.76]) {
    const cx = x + w * tx;
    ops.push(
      line(
        [
          [cx, floor],
          [cx, floor - 42],
        ],
        '#2e1c17',
        4,
      ),
      rect(cx - 52, floor - 44, 104, 7, '#efe4cf', { rx: 2 }),
      path(
        `M${cx - 48} ${floor - 38} L${cx - 40} ${floor - 18} L${cx + 40} ${floor - 18} L${cx + 48} ${floor - 38} Z`,
        '#e8dcc4',
      ),
    );
    ops.push(
      rect(cx - 2, floor - 60, 4, 16, '#efe4cf'),
      ellipse(cx, floor - 64, 2.6, 4.4, '#ffd890'),
      glow(cx, floor - 64, 28, 28, '#ffd890', 0.55),
    );
  }
  return ops;
};

// ---------------------------------------------------------------------------------------------------------------
// Signs, awnings and the shop front

/** A scalloped awning over the width [x, x + w] at the top y, striped when two colours are given. */
function awning(x, w, y, colourA, colourB = null, depth = 48) {
  const ops = [];
  const slope = 26;
  ops.push(
    path(
      poly(
        [
          [x + 6, y],
          [x + w - 6, y],
          [x + w + 8, y + slope],
          [x - 8, y + slope],
        ],
        true,
      ),
      lighter(colourA, 0.18),
    ),
  );
  const stripe = 32;
  let i = 0;
  for (let sx = x - 8; sx < x + w + 8; sx += stripe) {
    const sw = Math.min(stripe, x + w + 8 - sx);
    const c = colourB && i % 2 ? colourB : colourA;
    ops.push(
      path(
        poly(
          [
            [sx + 0.4, y + 1],
            [sx + sw - 0.4, y + 1],
            [sx + sw, y + slope],
            [sx, y + slope],
          ],
          true,
        ),
        lighter(c, 0.1),
        { alpha: 0.9 },
      ),
    );
    ops.push(rect(sx, y + slope, sw, 14, c));
    // The scallops of the hem.
    ops.push(
      path(
        `M${sx} ${y + slope + 14} A${sw / 2} ${sw * 0.32} 0 0 0 ${sx + sw} ${y + slope + 14} Z`,
        c,
      ),
    );
    i++;
  }
  ops.push(rect(x - 8, y + slope + 6, w + 16, 8, darker(colourA, 0.25), { alpha: 0.18 }));
  ops.push(
    rect(
      x - 8,
      y + slope + depth - 18,
      w + 16,
      30,
      gradient(y + slope + depth - 18, y + slope + depth + 12, '#2e2a26', '#2e2a26', 0.22, 0),
    ),
  );
  return ops;
}

/** The sign band: a plain board, a thin trim, the lettering. */
function signBand(x0, w, colour, text, textColour, letterH = 28, trim = null) {
  const ops = [
    rect(
      x0,
      BAND_TOP,
      w,
      BAND_H,
      gradient(BAND_TOP, BAND_TOP + BAND_H, lighter(colour, 0.06), darker(colour, 0.08)),
    ),
  ];
  ops.push(rect(x0, BAND_TOP, w, 3.4, lighter(colour, 0.3), { alpha: 0.7 }));
  ops.push(
    rect(x0 + 8, BAND_TOP + 8, w - 16, BAND_H - 16, null, {
      stroke: trim ?? textColour,
      width: 1.6,
      alpha: 0.55,
      rx: 3,
    }),
  );
  ops.push(lettering(text, x0 + w / 2, BAND_TOP + (BAND_H - letterH) / 2, letterH, textColour));
  ops.push(
    rect(
      x0,
      BAND_TOP + BAND_H,
      w,
      12,
      gradient(BAND_TOP + BAND_H, BAND_TOP + BAND_H + 12, '#2e2a26', '#2e2a26', 0.3, 0),
    ),
  );
  return ops;
}

/** Piers either side of the glass, the riser under it, and the panes. */
function shopFront(shop, o) {
  const { x, w } = shop;
  const door = DOORS[shop.id];
  const { pier, frame, riser, panes } = o;
  const ops = [];
  ops.push(rect(x, PANE_TOP - 10, w, GROUND - PANE_TOP + 10, pier));
  ops.push(
    rect(
      x,
      PANE_TOP - 10,
      22,
      GROUND - PANE_TOP + 10,
      gradient(PANE_TOP, GROUND, lighter(pier, 0.1), pier),
    ),
  );
  ops.push(rect(x + w - 22, PANE_TOP - 10, 22, GROUND - PANE_TOP + 10, darker(pier, 0.08)));
  ops.push(rect(x, PANE_BOTTOM + 4, w, GROUND - PANE_BOTTOM - 4, riser));
  const left = { x: x + 22, w: door.x - door.w / 2 - 6 - (x + 22) };
  const right = { x: door.x + door.w / 2 + 6, w: x + w - 22 - (door.x + door.w / 2 + 6) };
  const draw = (area, inside) => {
    if (area.w < 60) return;
    ops.push(...glassPane(area.x, PANE_TOP, area.w, PANE_BOTTOM - PANE_TOP, frame, inside));
    // The panelled riser under the glass.
    for (let px = area.x + 8; px < area.x + area.w - 40; px += 96)
      ops.push(
        rect(
          px,
          PANE_BOTTOM + 12,
          Math.min(84, area.x + area.w - px - 12),
          GROUND - PANE_BOTTOM - 22,
          lighter(riser, 0.1),
          { rx: 2, alpha: 0.5 },
        ),
      );
  };
  draw(left, panes[0]);
  draw(right, panes[1]);
  ops.push(...shopDoor(door.x, door.w, frame, o.doorGlass?.[0], o.doorGlass?.[1]));
  ops.push(rect(x, GROUND - 6, w, 6, darker(riser, 0.25), { alpha: 0.5 }));
  return ops;
}

/** Two goose-neck lamps over a sign, as the navy boutique has. */
function gooseneckLamps(x0, w) {
  const ops = [];
  for (const lx of [x0 + w * 0.22, x0 + w * 0.78]) {
    ops.push(
      path(`M${lx} ${BAND_TOP - 4} Q${lx} ${BAND_TOP - 40} ${lx + 18} ${BAND_TOP - 38}`, null, {
        stroke: '#2b2f2c',
        width: 3.4,
        cap: 'round',
      }),
    );
    ops.push(
      path(
        `M${lx + 6} ${BAND_TOP - 38} L${lx + 32} ${BAND_TOP - 38} L${lx + 27} ${BAND_TOP - 26} L${lx + 11} ${BAND_TOP - 26} Z`,
        '#2b2f2c',
      ),
    );
    ops.push(glow(lx + 19, BAND_TOP + 6, 54, 36, '#ffe2a0', 0.28));
  }
  return ops;
}

// ---------------------------------------------------------------------------------------------------------------
// The five shops

const build = {
  'boutique-rose'(shop) {
    const { x, w, top } = shop;
    const ops = [
      ...panelWall(x, w, top, belt + 24, '#bdb7ab', 11, 76),
      ...roofCap(x, w, top, '#d9d4c8'),
      ...modernWindow(x + 36, belt - 200, w - 72, 150, 3, { seed: 11 }),
      ...fascia(x, w, '#b0714c'),
      ...shopFront(shop, {
        pier: '#8f5744',
        frame: '#33302f',
        riser: '#33302f',
        panes: [insideRose, insideRoseSmall],
        doorGlass: ['#a9a08a', '#5a4f46'],
      }),
      ...signBand(x, w, CREAM, 'MAISON ROSE', '#4a3430', 26, '#8a6a46'),
      ...awning(DOORS[shop.id].x - 64, 128, PANE_TOP - 4, '#5b4033'),
    ];
    // A small rose over the sign.
    ops.push(
      ball(x + 70, BAND_TOP + 29, 9, '#b04a35'),
      ball(x + 70, BAND_TOP + 29, 5, '#d9776a'),
      leaf(x + 82, BAND_TOP + 36, 8, 0.5, '#5a7a3c'),
      leaf(x + 58, BAND_TOP + 36, 8, 2.6, '#5a7a3c'),
    );
    return ops;
  },

  'cafe-luma'(shop) {
    const { x, w, top } = shop;
    return [
      ...slatWall(x, w, top, belt + 24, '#b88a5a', 21),
      ...roofCap(x, w, top, '#3a3633'),
      ...modernWindow(x + 52, belt - 200, 160, 150, 1, { seed: 21 }),
      ...modernWindow(x + w - 212, belt - 200, 160, 150, 1, { seed: 27 }),
      ...fascia(x, w, '#2f4d41'),
      ...shopFront(shop, {
        pier: '#d9c79f',
        frame: '#3f5f4e',
        riser: '#3f5f4e',
        panes: [insideCafe, insideCafe],
        doorGlass: ['#d9b27a', '#8a5a3a'],
      }),
      ...signBand(x, w, '#2f4d41', 'LUMA CAFE', '#efe4cf', 28),
      ...awning(x + 14, w - 28, PANE_TOP - 4, '#4a6b57', '#efe4cf'),
    ];
  },

  'boutique-oak'(shop) {
    const { x, w, top } = shop;
    return [
      ...renderWall(x, w, top, belt + 24, '#e9e6de', 31),
      ...roofCap(x, w, top, '#1f2d4a'),
      ...modernWindow(x + 36, belt - 200, w - 72, 150, 2, { seed: 31 }),
      ...louvres(x + 28, belt - 212, w - 56, 176, '#27395c'),
      ...fascia(x, w, '#1f2d4a'),
      ...shopFront(shop, {
        pier: '#1f2d4a',
        frame: '#1f2d4a',
        riser: '#18243d',
        panes: [insideOak, insideOak],
        doorGlass: ['#9fa9a8', '#4a5560'],
      }),
      ...signBand(x, w, '#1a2640', 'OAK & IVY', '#d9b66c', 32, '#d9b66c'),
      ...gooseneckLamps(x, w),
    ];
  },

  'decor-hearth'(shop) {
    const { x, w, top } = shop;
    return [
      ...panelWall(x, w, top, belt + 24, '#9fb39f', 41, 92),
      ...roofCap(x, w, top, '#2f4a43'),
      ...modernWindow(x + 40, belt - 206, w - 80, 156, 2, { seed: 41 }),
      ...glassRail(x + 40, belt - 124, w - 80, 74),
      ...fascia(x, w, '#2f4a43'),
      ...shopFront(shop, {
        pier: '#3d5f56',
        frame: '#2f4a43',
        riser: '#2f4a43',
        panes: [insideHearth, insideHearth],
        doorGlass: ['#c8c0a0', '#6f6a52'],
      }),
      ...signBand(x, w, '#efe9da', 'HEARTH', '#2f4a43', 30),
      ...awning(x + 14, w - 28, PANE_TOP - 4, '#c9923f'),
    ];
  },

  'restaurant-nora'(shop) {
    const { x, w, top } = shop;
    return [
      ...panelWall(x, w, top, belt + 24, '#383d40', 51, 70),
      ...roofCap(x, w, top, '#1f2321'),
      ...modernWindow(x + 36, belt - 200, w - 72, 150, 3, { seed: 51, dusk: true }),
      ...glassRail(x + 36, belt - 124, w - 72, 74),
      ...fascia(x, w, '#c9a05c'),
      ...shopFront(shop, {
        pier: '#6e352f',
        frame: '#2b2f2c',
        riser: '#2b2f2c',
        panes: [insideNora, insideNora],
        doorGlass: ['#8a6a4a', '#3c2a22'],
      }),
      ...signBand(x, w, '#232825', 'BISTRO NORA', '#efe4cf', 26, '#c9a05c'),
      ...awning(x + 14, w - 28, PANE_TOP - 4, '#7a2f3b'),
    ];
  },
};

/** The ops of one shop front, by the id from layout.js. */
export const shopOps = (shop) => build[shop.id](shop);

/** The whole row of shops, left to right. */
export function shopsPicture() {
  return SHOPS.flatMap((shop) => shopOps(shop));
}
