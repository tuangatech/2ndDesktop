// What stands on the sidewalk and the road (pure): street trees in their autumn colours, lamps with banners, the cafe's
// bistro tables and chairs, flower pots, pumpkins, a menu board, two cars and the fallen leaves. Each piece is a list of
// drawing operations (draw.js) in the picture's own coordinates; the street (street.js) puts them in layers.
import { makeRng } from '../../../shared/rng.js';
import { darker, lighter, mix } from './colour.js';
import { ball, ellipse, glow, gradient, line, path, rect, shadow } from './draw.js';

const round = (v) => +v.toFixed(1);

/** The three tones of an autumn crown: light, middle and dark. */
export const CROWNS = Object.freeze({
  gold: ['#ecc660', '#d9a43c', '#b9792c'],
  orange: ['#e0884a', '#c9632c', '#a14a28'],
  red: ['#cf6a4c', '#b04a35', '#8a3a2e'],
  olive: ['#c8c05a', '#a39c43', '#7f7b38'],
});

/** A leaf as a small pointed shape turned by `angle` (radians). */
export function leaf(x, y, size, angle, fill, extra = {}) {
  const dx = Math.cos(angle) * size;
  const dy = Math.sin(angle) * size;
  const px = -Math.sin(angle) * size * 0.46;
  const py = Math.cos(angle) * size * 0.46;
  const d = `M${round(x + dx)} ${round(y + dy)} Q${round(x + px)} ${round(y + py)} ${round(x - dx)} ${round(y - dy)} Q${round(x - px)} ${round(y - py)} ${round(x + dx)} ${round(y + dy)} Z`;
  return path(d, fill, extra);
}

/**
 * A street tree. `trunk` is drawn before the people, `crown` after them (the crown is above their heads).
 * @param {{x: number, base: number, seed: number, tones: string[], density?: number, size?: number}} o
 */
export function tree({ x, base, seed, tones, density = 1, size = 1 }) {
  const rng = makeRng(seed);
  const trunk = [];
  const crown = [];
  const forkY = base - 350 * size;
  const bark = '#5d4a3b';
  trunk.push(shadow(x, base + 2, 64 * size, 8 * size, 0.22));
  trunk.push(ellipse(x, base - 2, 40 * size, 8.5 * size, '#6b5340'));
  trunk.push(ellipse(x, base - 4, 34 * size, 6 * size, '#4a392c'));
  trunk.push(ellipse(x, base - 4, 40 * size, 8.5 * size, null, { stroke: '#3a4a43', width: 3.4 }));
  trunk.push(
    path(
      `M${round(x - 17 * size)} ${round(base - 3)} Q${round(x - 11 * size)} ${round(base - 120 * size)} ${round(x - 7 * size)} ${round(forkY)} L${round(x + 7 * size)} ${round(forkY)} Q${round(x + 10 * size)} ${round(base - 110 * size)} ${round(x + 13 * size)} ${round(base - 3)} Z`,
      bark,
    ),
  );
  trunk.push(
    path(
      `M${round(x + 3 * size)} ${round(base - 8)} Q${round(x + 5 * size)} ${round(base - 110 * size)} ${round(x + 5 * size)} ${round(forkY)} L${round(x + 7 * size)} ${round(forkY)} Q${round(x + 10 * size)} ${round(base - 110 * size)} ${round(x + 17 * size)} ${round(base - 3)} Z`,
      darker(bark, 0.3),
      { alpha: 0.45 },
    ),
  );

  const cy = base - 560 * size;
  const rx = 112 * size;
  const ry = 92 * size;
  // The branches that carry the crown, as visible as the leaves are few.
  const tips = [];
  const branches = 6;
  for (let i = 0; i < branches; i++) {
    const a = -Math.PI + (Math.PI * (i + 0.5)) / branches;
    const tx = x + Math.cos(a) * rx * rng.range(0.55, 0.85);
    const ty = cy + Math.sin(a) * ry * rng.range(0.35, 0.8) + ry * 0.2;
    tips.push([tx, ty]);
    trunk.push(
      line(
        [
          [x + (i - 2.5) * 2, forkY + 6],
          [(x + tx) / 2 + rng.range(-10, 10), (forkY + ty) / 2],
          [tx, ty],
        ],
        bark,
        10 * size,
        { cap: 'round' },
      ),
    );
    trunk.push(
      line(
        [
          [tx, ty],
          [tx + Math.cos(a) * 26 * size, ty + Math.sin(a) * 22 * size],
        ],
        bark,
        4 * size,
      ),
    );
  }

  // The crown: dark clusters underneath, the middle tone over them, light ones on the sunny side (upper left).
  const count = Math.round(21 * density);
  const spots = [];
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next());
    spots.push({
      x: x + Math.cos(a) * rx * r * 0.82,
      y: cy + Math.sin(a) * ry * r * 0.82,
      r: rng.range(30, 52) * size,
    });
  }
  spots.sort((p, q) => p.y - q.y);
  for (const p of spots)
    crown.push(ball(p.x + 5 * size, p.y + 9 * size, p.r, tones[2], { alpha: 0.9 }));
  for (const p of spots) crown.push(ball(p.x, p.y, p.r * 0.94, tones[1]));
  for (const p of spots) {
    if (rng.next() < 0.7)
      crown.push(ball(p.x - p.r * 0.22, p.y - p.r * 0.28, p.r * 0.56, tones[0], { alpha: 0.85 }));
  }
  // A few leaves of another colour, and a few that have let go.
  const spare = [tones[0], mix(tones[1], '#a9482d', 0.5), mix(tones[0], '#d9b04a', 0.5)];
  for (let i = 0; i < Math.round(22 * density); i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next());
    crown.push(
      leaf(
        x + Math.cos(a) * rx * r * 0.95,
        cy + Math.sin(a) * ry * r * 0.95,
        rng.range(8, 12) * size,
        rng.range(0, Math.PI),
        rng.pick(spare),
        { alpha: 0.9 },
      ),
    );
  }
  return { trunk, crown, tips };
}

/** A street lamp with a lantern and an autumn banner. */
export function lamp(x, base, { oneWay = false } = {}) {
  const iron = '#2f3f38';
  const ops = [shadow(x, base + 2, 30, 5, 0.22)];
  ops.push(rect(x - 14, base - 22, 28, 22, iron, { rx: 4 }));
  ops.push(rect(x - 9, base - 46, 18, 28, iron, { rx: 4 }));
  ops.push(rect(x - 4.5, base - 330, 9, 292, iron));
  ops.push(rect(x - 1, base - 330, 3, 292, lighter(iron, 0.25), { alpha: 0.6 }));
  ops.push(ball(x, base - 332, 7, iron));
  // The lantern: cap, glass and foot.
  const ly = base - 392;
  ops.push(path(`M${x - 16} ${ly} L${x} ${ly - 20} L${x + 16} ${ly} Z`, iron));
  ops.push(ball(x, ly - 22, 3.4, iron));
  ops.push(rect(x - 12, ly, 24, 38, '#efe0b0', { rx: 3, alpha: 0.9 }));
  ops.push(
    rect(x - 12, ly, 24, 38, gradient(ly, ly + 38, '#fff6e6', '#e6c97c', 0.55, 0.15), { rx: 3 }),
  );
  ops.push(
    line(
      [
        [x - 12, ly + 19],
        [x + 12, ly + 19],
      ],
      iron,
      2,
    ),
  );
  ops.push(
    line(
      [
        [x, ly],
        [x, ly + 38],
      ],
      iron,
      2,
    ),
  );
  ops.push(rect(x - 15, ly + 36, 30, 6, iron, { rx: 2 }));
  ops.push(glow(x, ly + 18, 54, 54, '#ffe2a0', 0.16));
  // A bracket and a banner.
  const by = base - 262;
  ops.push(
    line(
      [
        [x + 3, by],
        [x + 46, by],
      ],
      iron,
      4,
    ),
  );
  ops.push(
    line(
      [
        [x + 3, by + 20],
        [x + 30, by],
      ],
      iron,
      3,
    ),
  );
  ops.push(rect(x + 14, by + 3, 30, 90, '#c2692f', { rx: 2 }));
  ops.push(path(`M${x + 14} ${by + 93} L${x + 29} ${by + 80} L${x + 44} ${by + 93} Z`, '#c2692f'));
  ops.push(
    rect(x + 14, by + 3, 30, 90, gradient(by, by + 93, '#e0884a', '#a9482d', 0.45, 0.3), { rx: 2 }),
  );
  ops.push(leaf(x + 29, by + 44, 15, 0.9, '#efe4cf'));
  ops.push(
    line(
      [
        [x + 29, by + 44],
        [x + 22, by + 54],
      ],
      '#efe4cf',
      1.8,
    ),
  );
  if (oneWay) {
    // The traffic sign of a one-way street: a dark board with a cream arrow that points right.
    const sy = by - 62;
    ops.push(
      line(
        [
          [x + 3, sy + 10],
          [x + 8, sy + 10],
        ],
        iron,
        3,
      ),
    );
    ops.push(
      rect(x + 8, sy, 58, 22, '#26302c', { rx: 3 }),
      rect(x + 11, sy + 3, 52, 16, null, { stroke: '#efe4cf', width: 1.2, rx: 2 }),
    );
    ops.push(
      path(
        `M${x + 16} ${sy + 9} L${x + 44} ${sy + 9} L${x + 44} ${sy + 4.5} L${x + 56} ${sy + 11} L${x + 44} ${sy + 17.5} L${x + 44} ${sy + 13} L${x + 16} ${sy + 13} Z`,
        '#efe4cf',
      ),
    );
  }
  return ops;
}

/** A round bistro table with two cups and a little vase of mums. */
export function bistroTable(x, feet) {
  const metal = '#3f5f4e';
  const top = feet - 88;
  const ops = [shadow(x, feet + 2, 50, 6, 0.22)];
  ops.push(ellipse(x, feet - 3, 24, 5, metal));
  ops.push(
    line(
      [
        [x, feet - 3],
        [x, top],
      ],
      metal,
      6,
    ),
  );
  ops.push(ellipse(x, top + 4, 45, 9, darker('#efe3c8', 0.2)));
  ops.push(ellipse(x, top, 45, 9, '#efe3c8'));
  ops.push(ellipse(x, top, 45, 9, null, { stroke: metal, width: 2.6 }));
  // Two cups on saucers, and a vase.
  for (const dx of [-20, 18]) {
    ops.push(ellipse(x + dx, top + 1, 11, 3, '#e8dcc4'));
    ops.push(
      path(
        `M${x + dx - 7} ${top - 12} L${x + dx + 7} ${top - 12} Q${x + dx + 6} ${top} ${x + dx} ${top} Q${x + dx - 6} ${top} ${x + dx - 7} ${top - 12} Z`,
        '#efe4cf',
      ),
    );
    ops.push(ellipse(x + dx, top - 12, 7, 2.2, '#6b4429'));
  }
  ops.push(rect(x - 3, top - 18, 6, 16, '#7da08c', { rx: 2 }));
  for (const [dx, dy, c] of [
    [-4, -22, '#d9902f'],
    [3, -24, '#b04a35'],
    [0, -28, '#e0b04a'],
  ])
    ops.push(ball(x + dx, top + dy, 4.6, c));
  return ops;
}

/** A bistro chair seen from the side; `facing` 1 has its back on the left. */
export function bistroChair(x, feet, facing = 1) {
  const metal = '#3f5f4e';
  const f = (dx) => x + dx * facing;
  const seat = feet - 50;
  const ops = [shadow(x, feet + 1, 26, 4, 0.18)];
  ops.push(
    line(
      [
        [f(-14), seat],
        [f(-17), feet],
      ],
      darker(metal, 0.2),
      3.2,
    ),
  );
  ops.push(
    line(
      [
        [f(15), seat],
        [f(18), feet],
      ],
      darker(metal, 0.2),
      3.2,
    ),
  );
  ops.push(
    line(
      [
        [f(-8), seat],
        [f(-11), feet],
      ],
      metal,
      3.2,
    ),
  );
  ops.push(
    line(
      [
        [f(9), seat],
        [f(12), feet],
      ],
      metal,
      3.2,
    ),
  );
  ops.push(
    path(`M${f(-18)} ${seat - 56} Q${f(-24)} ${seat - 28} ${f(-14)} ${seat}`, null, {
      stroke: metal,
      width: 4,
      cap: 'round',
    }),
  );
  ops.push(
    path(`M${f(-18)} ${seat - 56} Q${f(-8)} ${seat - 62} ${f(-6)} ${seat - 50}`, null, {
      stroke: metal,
      width: 4,
      cap: 'round',
    }),
  );
  ops.push(ellipse(x, seat, 21, 4.6, '#c9a05c'));
  ops.push(ellipse(x, seat - 1.4, 21, 3.4, '#dcb878'));
  return ops;
}

/** A terracotta pot of chrysanthemums. */
export function mumPot(
  x,
  feet,
  w = 52,
  colours = ['#d9902f', '#b04a35', '#e0b04a'],
  pot = '#b86a45',
) {
  const rng = makeRng(Math.round(x));
  const ops = [shadow(x, feet + 1, w * 0.8, 4.5, 0.2)];
  const h = w * 0.62;
  ops.push(
    path(
      `M${x - w / 2} ${feet - h} L${x + w / 2} ${feet - h} L${x + w / 2 - 6} ${feet} L${x - w / 2 + 6} ${feet} Z`,
      pot,
    ),
  );
  ops.push(rect(x - w / 2 - 3, feet - h - 6, w + 6, 9, lighter(pot, 0.12), { rx: 3 }));
  ops.push(ellipse(x, feet - h - 8, w / 2 + 1, 8, '#4f6b3a'));
  for (let i = 0; i < 9; i++) {
    const px = x + rng.range(-w * 0.46, w * 0.46);
    const py = feet - h - 12 - rng.range(0, w * 0.32);
    ops.push(ball(px, py, rng.range(7, 10.5), rng.pick(colours)));
    ops.push(ball(px - 1.4, py - 1.6, 3.4, lighter(rng.pick(colours), 0.35), { alpha: 0.7 }));
  }
  return ops;
}

/** A small heap of pumpkins and gourds. */
export function pumpkins(x, feet) {
  const ops = [shadow(x, feet + 1, 60, 6, 0.22)];
  const one = (px, py, r, c) => {
    ops.push(ellipse(px, py - r * 0.8, r, r * 0.82, darker(c, 0.15)));
    ops.push(ellipse(px - r * 0.45, py - r * 0.8, r * 0.58, r * 0.8, c));
    ops.push(ellipse(px + r * 0.45, py - r * 0.8, r * 0.58, r * 0.8, c));
    ops.push(ellipse(px, py - r * 0.8, r * 0.4, r * 0.82, lighter(c, 0.12)));
    ops.push(rect(px - 2.4, py - r * 1.7, 4.8, r * 0.34, '#6b7a3c', { rx: 1.5 }));
  };
  one(x - 28, feet, 21, '#d9772a');
  one(x + 22, feet, 25, '#e08a30');
  one(x - 2, feet - 26, 17, '#c9632c');
  one(x + 56, feet, 13, '#e6c25a');
  one(x - 58, feet, 13, '#b8592a');
  return ops;
}

/** An A-frame menu board with a few lines of chalk. */
export function menuBoard(x, feet, colour = '#2f3f38') {
  const ops = [shadow(x, feet + 1, 36, 4.5, 0.2)];
  ops.push(
    line(
      [
        [x - 26, feet],
        [x - 20, feet - 86],
      ],
      '#6b5340',
      4,
    ),
  );
  ops.push(
    line(
      [
        [x + 26, feet],
        [x + 20, feet - 86],
      ],
      '#6b5340',
      4,
    ),
  );
  ops.push(
    path(
      `M${x - 26} ${feet - 4} L${x - 21} ${feet - 82} L${x + 21} ${feet - 82} L${x + 26} ${feet - 4} Z`,
      colour,
    ),
  );
  ops.push(
    path(
      `M${x - 26} ${feet - 4} L${x - 21} ${feet - 82} L${x + 21} ${feet - 82} L${x + 26} ${feet - 4} Z`,
      null,
      { stroke: '#c9a05c', width: 2.6 },
    ),
  );
  for (const [dy, w] of [
    [-66, 26],
    [-54, 34],
    [-44, 22],
    [-32, 30],
    [-22, 18],
  ])
    ops.push(
      line(
        [
          [x - w / 2, feet + dy],
          [x + w / 2, feet + dy],
        ],
        '#efe4cf',
        1.8,
        { alpha: 0.8 },
      ),
    );
  return ops;
}

/** A park bench: timber slats on a dark steel frame. */
export function bench(x, feet) {
  const steel = '#2f3f38';
  const ops = [shadow(x, feet + 2, 78, 6, 0.24)];
  for (const dx of [-62, 62]) {
    ops.push(
      line(
        [
          [x + dx, feet],
          [x + dx, feet - 40],
        ],
        steel,
        5,
      ),
    );
    ops.push(
      line(
        [
          [x + dx + (dx < 0 ? -6 : 6), feet - 40],
          [x + dx + (dx < 0 ? -2 : 2), feet - 86],
        ],
        steel,
        5,
      ),
    );
  }
  for (const [dy, c] of [
    [-92, '#b88a5a'],
    [-78, '#a87a4c'],
    [-64, '#b88a5a'],
  ])
    ops.push(
      rect(x - 74, feet + dy, 148, 10, c, { rx: 3 }),
      rect(x - 74, feet + dy, 148, 2.4, lighter(c, 0.3), { alpha: 0.6 }),
    );
  ops.push(
    rect(x - 76, feet - 44, 152, 9, '#b88a5a', { rx: 3 }),
    rect(x - 76, feet - 44, 152, 2.4, lighter('#b88a5a', 0.3), { alpha: 0.6 }),
  );
  ops.push(rect(x - 76, feet - 35, 152, 8, '#2e2a26', { alpha: 0.16 }));
  return ops;
}

/** A litter bin: a green steel drum with a dark band and a lid. */
export function bin(x, feet) {
  const ops = [shadow(x, feet + 2, 30, 4.5, 0.24)];
  ops.push(
    path(
      `M${x - 18} ${feet - 70} L${x + 18} ${feet - 70} L${x + 15} ${feet} L${x - 15} ${feet} Z`,
      '#3a5a4c',
    ),
  );
  ops.push(
    path(
      `M${x + 4} ${feet - 70} L${x + 18} ${feet - 70} L${x + 15} ${feet} L${x + 6} ${feet} Z`,
      darker('#3a5a4c', 0.3),
      { alpha: 0.45 },
    ),
  );
  ops.push(
    rect(x - 20, feet - 78, 40, 10, '#2f3f38', { rx: 4 }),
    rect(x - 14, feet - 56, 28, 10, '#2e2a26', { alpha: 0.5, rx: 2 }),
  );
  ops.push(rect(x - 10, feet - 36, 20, 4, '#efe4cf', { alpha: 0.5 }));
  return ops;
}

/** A bicycle in a steel rack; it stands side on, facing right. */
export function bikeRack(x, feet) {
  const ops = [shadow(x, feet + 2, 76, 5, 0.22)];
  const wheel = (cx) => {
    ops.push(ball(cx, feet - 30, 30, null, { stroke: '#2f2d2b', width: 4.4 }));
    ops.push(ball(cx, feet - 30, 3, '#8d8a85'));
    for (let a = 0; a < 6; a++)
      ops.push(
        line(
          [
            [cx, feet - 30],
            [cx + Math.cos(a) * 28, feet - 30 + Math.sin(a) * 28],
          ],
          '#8d8a85',
          0.8,
        ),
      );
  };
  wheel(x - 40);
  wheel(x + 40);
  const frame = '#b0453a';
  ops.push(
    line(
      [
        [x - 40, feet - 30],
        [x - 8, feet - 66],
        [x + 22, feet - 66],
        [x + 40, feet - 30],
      ],
      frame,
      4.4,
    ),
  );
  ops.push(
    line(
      [
        [x - 40, feet - 30],
        [x - 2, feet - 30],
        [x + 22, feet - 66],
      ],
      frame,
      4.4,
    ),
  );
  ops.push(
    line(
      [
        [x - 8, feet - 66],
        [x - 12, feet - 76],
      ],
      '#2e2a26',
      3.4,
    ),
    line(
      [
        [x - 20, feet - 77],
        [x - 2, feet - 77],
      ],
      '#2e2a26',
      5,
    ),
  );
  ops.push(
    line(
      [
        [x + 22, feet - 66],
        [x + 34, feet - 84],
      ],
      '#8d8a85',
      3.4,
    ),
    line(
      [
        [x + 30, feet - 86],
        [x + 44, feet - 86],
      ],
      '#2e2a26',
      3.4,
    ),
  );
  ops.push(ball(x - 2, feet - 30, 5, '#8d8a85'));
  // The steel rack: two loops.
  for (const rx of [x - 12, x + 12])
    ops.push(
      path(
        `M${rx - 3} ${feet} L${rx - 3} ${feet - 40} Q${rx - 3} ${feet - 50} ${rx + 6} ${feet - 50} Q${rx + 15} ${feet - 50} ${rx + 15} ${feet - 40} L${rx + 15} ${feet}`,
        null,
        { stroke: '#5d6168', width: 3.2, cap: 'round' },
      ),
    );
  return ops;
}

/**
 * A car seen from the side. It is drawn facing right and mirrored for `dir` -1.
 * @param {{x: number, y: number, dir?: 1|-1, s?: number, body: string, suv?: boolean}} o  (x, y) the middle of the car at the ground
 */
export function car({ x, y, dir = 1, s = 1, body, suv = false }) {
  const M = (lx, ly) => [x + dir * lx * s, y + ly * s];
  const P = (d) =>
    d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, a, b) => {
      const [px, py] = M(+a, +b);
      return `${round(px)} ${round(py)}`;
    });
  const roof = suv ? -118 : -104;
  const ops = [shadow(x, y + 2, 190 * s, 11 * s, 0.3)];
  // The body: a long low shape and a cabin on top.
  ops.push(
    path(
      P(
        `M-166 -34 Q-170 -62 -150 -66 L-96 -70 L-64 ${roof + 4} Q-56 ${roof} -40 ${roof} L66 ${roof} Q84 ${roof} 98 -72 L150 -62 Q170 -58 170 -36 Q170 -22 154 -22 L-152 -22 Q-166 -22 -166 -34 Z`,
      ),
      body,
    ),
  );
  ops.push(
    path(
      P(`M-166 -34 Q-170 -62 -150 -66 L-96 -70 L150 -62 Q170 -58 170 -36 L170 -40 L-166 -40 Z`),
      lighter(body, 0.14),
      { alpha: 0.55 },
    ),
  );
  ops.push(
    path(
      P(`M-160 -30 L164 -30 L164 -22 Q150 -20 -150 -20 Q-160 -22 -160 -30 Z`),
      darker(body, 0.3),
      { alpha: 0.5 },
    ),
  );
  // The windows and the pillars between them.
  const glass = gradient(y + roof * s, y - 66 * s, '#b8cbd0', '#667f8a');
  ops.push(path(P(`M-70 -72 L-48 ${roof + 8} L-6 ${roof + 8} L-6 -72 Z`), glass));
  ops.push(path(P(`M2 -72 L2 ${roof + 8} L62 ${roof + 8} Q76 ${roof + 8} 88 -72 Z`), glass));
  ops.push(
    path(
      P(`M-70 -72 L-48 ${roof + 8} L-6 ${roof + 8} L-6 -72 Z`),
      gradient(y + roof * s, y - 66 * s, '#fff6e6', '#fff6e6', 0.25, 0),
      {},
    ),
  );
  // Lights, the door line and the handle.
  ops.push(ellipse(...M(160, -50), 7 * s, 5.4 * s, '#f3e6bf'));
  ops.push(ellipse(...M(-164, -48), 4.6 * s, 6 * s, '#b0453a'));
  ops.push(
    path(P('M-6 -72 L-6 -26'), null, { stroke: darker(body, 0.35), width: 1.6 * s, alpha: 0.7 }),
  );
  ops.push(
    rect(...M(dir > 0 ? -14 : -14 - 10, -62), 10 * s, 2.6 * s, darker(body, 0.4), { rx: 1 }),
  );
  // The wheels.
  for (const wx of [-102, 104]) {
    const c = M(wx, -26);
    ops.push(ball(c[0], c[1], 31 * s, darker(body, 0.5), { alpha: 0.9 }));
    ops.push(ball(c[0], c[1], 26 * s, '#2f2d2b'));
    ops.push(ball(c[0], c[1], 15 * s, '#a9a69f'));
    ops.push(ball(c[0], c[1], 6 * s, '#6f6c66'));
  }
  return ops;
}

/** Leaves on the ground: a scatter over a stretch, with drifts under the trees. */
export function groundLeaves({ seed, x0, x1, y0, y1, count, palette }) {
  const rng = makeRng(seed);
  const ops = [];
  for (let i = 0; i < count; i++) {
    const py = rng.range(y0, y1);
    const k = (py - y0) / (y1 - y0);
    ops.push(
      leaf(
        rng.range(x0, x1),
        py,
        rng.range(4.5, 7.5) * (0.8 + k * 0.5),
        rng.range(0, Math.PI),
        rng.pick(palette),
        { alpha: 0.85 },
      ),
    );
  }
  return ops;
}

/** A drift of leaves heaped at the foot of a tree or a lamp. */
export function leafDrift({ seed, x, y, rx, count, palette }) {
  const rng = makeRng(seed);
  const ops = [];
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next());
    ops.push(
      leaf(
        x + Math.cos(a) * rx * r,
        y + Math.sin(a) * rx * 0.2 * r,
        rng.range(5, 8),
        rng.range(0, Math.PI),
        rng.pick(palette),
        { alpha: 0.9 },
      ),
    );
  }
  return ops;
}
