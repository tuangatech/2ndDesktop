// The near corner of the lake (DEC-235): a tufted bank with flowers in drifts, and cattails behind it, in the bottom right
// corner in front of everything. Each part is a picture drawn once, in design units. The greens and the ground are drawn in
// pale shades so that a sprite's tint makes them summer green, autumn straw or winter dull (`bladeTint`); what keeps its own
// colour (the cattail heads, the flowers, the dry seed heads, the snow) has its own picture. Pure: no Pixi, no clock.
import { n } from '../../../shared/draw-ops.js';
import { clamp01 } from '../../../shared/math.js';
import { makePicture } from '../../../shared/picture/paint.js';
import { makeRng } from '../../../shared/rng.js';
import { DESIGN } from '../layout.js';
import { BLADE, bladeTint } from './bank.js';
import { tuftColour } from './palette.js';

const RESOLUTION = 1.5;

/** The line the stems of the cattails stand on, below the bottom of the design. */
export const FOOT = 1096;
/** The most the corner is lifted over a taskbar or a Dock, in design units; its ground is drawn this much deeper. */
export const MAX_LIFT = 140;

/** The clumps of cattails from the left: where each stands and how big it is, taller toward the corner. */
export const REED_CLUMPS = Object.freeze([
  { x: 1722, size: 0.62, heads: 1 },
  { x: 1782, size: 0.8, heads: 1 },
  { x: 1846, size: 0.94, heads: 2 },
  { x: 1900, size: 1.04, heads: 2 },
  { x: 1948, size: 1.12, heads: 1 },
]);

/** Pale shades, from the lightest: under a tint they become five greens (or straws). */
const PALE = [BLADE, '#c9c6ad', '#a3a18c', '#85836f', '#646354'];

const fill = (d, colour, alpha = 1) => ({ t: 'path', d, fill: colour, alpha });
const line = (d, stroke, width, alpha = 1) => ({
  t: 'path',
  d,
  stroke,
  width,
  cap: 'round',
  alpha,
});
const oval = (x, y, rx, ry, colour, alpha = 1) => ({
  t: 'ellipse',
  x: n(x),
  y: n(y),
  rx: n(rx),
  ry: n(ry),
  fill: colour,
  alpha,
});
const choose = (rng, list) => list[Math.floor(rng.next() * list.length)];

/** A tapered, curved leaf or petal from (x0, y0) to (x1, y1), bowed by `bow`, `w` wide, widest `at` along it. */
function leaf(x0, y0, x1, y1, w, bow = 0, at = 0.4) {
  const length = Math.hypot(x1 - x0, y1 - y0) || 1;
  const nx = (y0 - y1) / length;
  const ny = (x1 - x0) / length;
  const cx = x0 + (x1 - x0) * at + nx * bow;
  const cy = y0 + (y1 - y0) * at + ny * bow;
  return (
    `M${n(x0 - nx * w * 0.3)} ${n(y0 - ny * w * 0.3)}` +
    `Q${n(cx - nx * w)} ${n(cy - ny * w)} ${n(x1)} ${n(y1)}` +
    `Q${n(cx + nx * w)} ${n(cy + ny * w)} ${n(x0 + nx * w * 0.3)} ${n(y0 + ny * w * 0.3)}Z`
  );
}

// ---- The cattails -------------------------------------------------------------------------------------------------------------

/** A long blade of a cattail: it rises and arches outward, and now and then its tip is broken and hangs. */
function blade(ops, rng, x, h, lean, w, dark, light) {
  const tx = x + lean;
  const ty = FOOT - h;
  const mx = x + lean * 0.12;
  const my = FOOT - h * 0.62;
  ops.push(
    fill(
      `M${n(x - w)} ${FOOT}Q${n(mx - w * 0.9)} ${n(my)} ${n(tx)} ${n(ty)}` +
        `Q${n(mx + w * 0.9)} ${n(my + 6)} ${n(x + w)} ${FOOT}Z`,
      dark,
    ),
    line(
      `M${n(x - w * 0.35)} ${FOOT}Q${n(mx - w * 0.35)} ${n(my + 2)} ${n(tx)} ${n(ty)}`,
      light,
      1.6,
      0.75,
    ),
  );
  if (rng.next() < 0.18) {
    const side = Math.sign(lean) || 1;
    const end = [tx + side * rng.range(26, 52), ty + rng.range(24, 58)];
    ops.push(fill(leaf(tx - side, ty + 3, end[0], end[1], w * 0.55, -side * 14), dark));
  }
}

/**
 * The clumps are drawn in two pictures, every other clump in each, so the two lean apart in the wind: a picture for each
 * clump would be mostly empty and cost twice the memory.
 */
export const REED_GROUPS = 2;
const clumpsOf = (group) => REED_CLUMPS.map((_, i) => i).filter((i) => i % REED_GROUPS === group);

/** A picture of a group: from the longest leaf of the first clump to past the edge of the screen. */
const groupPicture = (x, width, ops) =>
  makePicture({ x, y: 600, width, height: FOOT - 600, resolution: RESOLUTION }, ops);

/** The stalk under a cattail's head, in pale shades: it is as green or as straw as the leaves. */
function reedStalk(ops, { x, h, lean, scale }) {
  const path = (dx) =>
    `M${n(x + dx)} ${FOOT}Q${n(x + lean * 0.15 + dx)} ${n(FOOT - h * 0.6)} ${n(x + lean + dx)} ${n(FOOT - h)}`;
  ops.push(line(path(0), PALE[2], 5 * scale), line(path(-1.4), PALE[0], 1.6, 0.8));
}

/** The leaves and the stalks of one clump. */
function reedClump(ops, i) {
  const { x: cx, size } = REED_CLUMPS[i];
  const rng = makeRng(4100 + i * 13);
  for (let k = 0; k < 14; k++) {
    const shade = choose(rng, [1, 2, 3, 3, 4]);
    const x = cx + rng.range(-30, 30);
    const h = rng.range(232, 372) * size * (k < 9 ? 1 : 0.76);
    const lean = (x - cx) * 1.7 + rng.range(-62, 46);
    blade(ops, rng, x, h, lean, rng.range(4.8, 7.6), PALE[shade], PALE[shade - 1]);
  }
  for (const stem of cattailStems(i)) reedStalk(ops, stem);
}

/** The leaves and the stalks of a group of clumps (tinted by the season). */
export function reedLeavesPicture(group) {
  const ops = [];
  for (const i of clumpsOf(group)) reedClump(ops, i);
  return groupPicture(1540, 450, ops);
}

/** The cattails of clump `i`: where each stem goes, and the size of its head and of the bare spike above it. */
export function cattailStems(i) {
  const { x: cx, size, heads } = REED_CLUMPS[i];
  const rng = makeRng(5200 + i * 17);
  const scale = 0.82 + 0.22 * size;
  return Array.from({ length: heads }, (_, k) => {
    const x = cx + (heads === 1 ? 4 : k ? 18 : -20) + rng.range(-7, 7);
    const h = rng.range(226, 300) * size * (k ? 0.82 : 1);
    const lean = rng.range(-34, 22);
    return {
      x,
      h,
      lean,
      girth: 6.9 * scale,
      head: rng.range(44, 56) * scale,
      spike: rng.range(20, 36) * scale,
      scale,
    };
  });
}

/** The tip of a stem's spike: where a dragonfly perches. */
function tipOf({ x, h, lean, girth, head, spike }) {
  const slope = lean / h;
  return { x: x + lean + slope * (head + spike), y: FOOT - h - head - girth * 0.7 - spike };
}

/** The tips of the cattails that are on the screen, in design units (the last clump stands half past its edge). */
export const cattailTips = () =>
  REED_CLUMPS.flatMap((_, i) => cattailStems(i).map(tipOf)).filter((tip) => tip.x < 1900);

/** The velvet brown head of a cattail with its lit side, and the pale spike above it. */
function cattail(ops, rng, stem) {
  const { x, h, lean, girth: r, head, scale } = stem;
  const tx = x + lean;
  const ty = FOOT - h;
  const topX = tx + (lean / h) * head;
  const top = ty - head;
  const capsule = (dx, wide) =>
    `M${n(tx + dx - wide)} ${n(ty)}C${n(tx + dx - wide)} ${n(ty + r)} ${n(tx + dx + wide)} ${n(ty + r)} ${n(tx + dx + wide)} ${n(ty)}` +
    `L${n(topX + dx + wide)} ${n(top)}C${n(topX + dx + wide)} ${n(top - r)} ${n(topX + dx - wide)} ${n(top - r)} ${n(topX + dx - wide)} ${n(top)}Z`;
  ops.push(
    fill(capsule(0, r), '#3d2414'),
    fill(capsule(-r * 0.2, r * 0.66), '#5a361f'),
    fill(capsule(-r * 0.42, r * 0.26), '#7d5433', 0.85),
  );
  for (let k = 0; k < 40; k++) {
    const t = rng.next();
    const px = tx + (topX - tx) * t + rng.range(-r * 0.85, r * 0.85);
    ops.push(oval(px, ty - head * t, 1.1, 1.3, rng.next() < 0.5 ? '#a9774a' : '#33190d', 0.55));
  }
  const tip = tipOf(stem);
  ops.push(line(`M${n(topX)} ${n(top - r * 0.7)}L${n(tip.x)} ${n(tip.y)}`, '#b7a066', 3 * scale));
}

/** The heads of one clump, with a few dry leaves of last year. */
function cattailClump(ops, i) {
  const { x: cx, size } = REED_CLUMPS[i];
  const rng = makeRng(6300 + i * 19);
  for (let k = 0; k < 2; k++) {
    const x = cx + rng.range(-28, 28);
    const lean = (x - cx) * 1.7 + rng.range(-50, 36);
    blade(ops, rng, x, rng.range(170, 300) * size, lean, rng.range(3, 4.6), '#7b6b3d', '#b5a266');
  }
  for (const stem of cattailStems(i)) cattail(ops, rng, stem);
}

/** The heads and dry leaves of a group of clumps (their own colours). */
export function cattailPicture(group) {
  const ops = [];
  for (const i of clumpsOf(group)) cattailClump(ops, i);
  return groupPicture(1600, 390, ops);
}

// ---- The bank and its flowers ---------------------------------------------------------------------------------------------

/** The line of the bank's top. */
const TOP_LINE = [
  [1530, 1094],
  [1600, 1046],
  [1665, 1000],
  [1740, 962],
  [1820, 950],
  [1900, 926],
  [1990, 912],
];

export function bankTop(x) {
  if (x <= TOP_LINE[0][0]) return TOP_LINE[0][1];
  for (let i = 1; i < TOP_LINE.length; i++) {
    const [ax, ay] = TOP_LINE[i - 1];
    const [bx, by] = TOP_LINE[i];
    if (x <= bx) return ay + ((by - ay) * (x - ax)) / (bx - ax);
  }
  return TOP_LINE.at(-1)[1];
}

/** The drifts of flowers: [kind, x, spread, stem from, stem to, count]. */
const DRIFTS = [
  ['spike', 1742, 22, 62, 92, 4],
  ['spike', 1876, 24, 80, 108, 4],
  ['cone', 1812, 48, 66, 104, 9],
  ['cone', 1900, 26, 62, 92, 5],
  ['susan', 1718, 40, 36, 66, 9],
  ['susan', 1866, 40, 30, 62, 7],
  ['daisy', 1660, 28, 28, 50, 6],
  ['daisy', 1786, 36, 24, 46, 7],
];

/** Every flower of the bank, the back ones first: its kind, where its stem stands, where its head is (`x`, `y`) and its size. */
export function flowerPlan() {
  const rng = makeRng(23);
  const out = [];
  for (const [kind, cx, spread, low, high, count] of DRIFTS) {
    for (let i = 0; i < count; i++) {
      const x = cx + rng.range(-spread, spread);
      const foot = bankTop(x) + rng.range(8, 30);
      const h = rng.range(low, high);
      const head = { x: x + rng.range(-13, 13), y: foot - h };
      out.push({ kind, footX: x, foot, ...head, size: rng.range(0.78, 1.08) });
    }
  }
  return out.sort((a, b) => a.y + a.foot * 0.5 - (b.y + b.foot * 0.5));
}

function tuft(ops, rng, x, y, height, count, shades, width = 2.6) {
  for (let i = 0; i < count; i++) {
    const h = height * rng.range(0.55, 1.1);
    const lean = rng.range(-height * 0.6, height * 0.6);
    const bx = x + rng.range(-6, 6);
    ops.push(fill(leaf(bx, y, bx + lean, y - h, width, -lean * 0.3, 0.55), choose(rng, shades)));
  }
}

function stone(ops, rng, x, y, rx, ry) {
  const points = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2;
    const k = rng.range(0.82, 1.15);
    return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k];
  });
  const path = (map) => 'M' + points.map((p) => map(p).map(n).join(' ')).join('L') + 'Z';
  ops.push(
    fill(
      path((p) => p),
      '#8f8f86',
    ),
  );
  ops.push(
    fill(
      path(([px, py]) => [x + (px - x) * 0.72 - rx * 0.1, y + (py - y) * 0.56 - ry * 0.3]),
      '#d9dbcb',
    ),
  );
}

/** A stem from its foot to the flower's head, with three slender leaves. */
function stalk(ops, rng, { footX: x, foot, x: hx, y: hy }) {
  const cx = x + (hx - x) * 0.15 + rng.range(-5, 5);
  const cy = foot - (foot - hy) * 0.6;
  const path = (dx) => `M${n(x + dx)} ${n(foot)}Q${n(cx + dx)} ${n(cy)} ${n(hx + dx)} ${n(hy)}`;
  ops.push(line(path(0), PALE[2], 3), line(path(-0.9), PALE[0], 1, 0.8));
  for (let i = 0; i < 3; i++) {
    const t = rng.range(0.18, 0.62);
    const px = (1 - t) ** 2 * x + 2 * t * (1 - t) * cx + t * t * hx;
    const py = (1 - t) ** 2 * foot + 2 * t * (1 - t) * cy + t * t * hy;
    const side = i % 2 ? 1 : -1;
    const tipX = px + side * rng.range(16, 27);
    const tipY = py - rng.range(-3, 13);
    ops.push(fill(leaf(px, py, tipX, tipY, 4.6, side * 3), i === 2 ? PALE[1] : PALE[2]));
  }
}

/** The bank: its ragged earth, grass, stones and the stems and leaves of the flowers (tinted by the season). */
export function bankPicture() {
  const rng = makeRng(29);
  const ops = [];
  const low = FOOT + MAX_LIFT + 10;
  const edge = Array.from({ length: 47 }, (_, i) => 1530 + i * 10)
    .map((x) => `L${x} ${n(bankTop(x) + rng.range(-3, 7))}`)
    .join('');
  ops.push(
    fill(`M1520 ${low}${edge}L2000 ${low}Z`, {
      y0: 915,
      y1: 1085,
      stops: [
        [0, '#85836f', 1],
        [1, '#3b3a31', 1],
      ],
    }),
  );
  for (let x = 1545; x < 1950; x += 7) {
    const y = bankTop(x) + rng.range(2, 12);
    tuft(ops, rng, x + rng.range(-4, 4), y, rng.range(16, 40), 6, [...PALE.slice(0, 4)]);
  }
  for (let i = 0; i < 230; i++) {
    const x = rng.range(1570, 1950);
    const y = bankTop(x) + rng.range(20, i < 190 ? 160 : 260);
    tuft(ops, rng, x, y, rng.range(18, 34), 5, [PALE[2], PALE[3], PALE[4]]);
  }
  stone(ops, rng, 1566, 1070, 30, 17);
  stone(ops, rng, 1606, 1046, 19, 12);
  stone(ops, rng, 1532, 1090, 24, 13);
  for (const [x, y] of [
    [1545, 1090],
    [1590, 1072],
    [1628, 1052],
    [1520, 1096],
  ]) {
    tuft(ops, rng, x, y, rng.range(30, 52), 8, [PALE[1], PALE[2], PALE[3]], 2.4);
  }
  // a low mass of leaves under the flowers, so no stem stands bare
  for (let i = 0; i < 330; i++) {
    const x = rng.range(1650, 1945);
    const y = bankTop(x) + rng.range(-10, 38);
    const a = rng.range(-Math.PI, 0);
    const length = rng.range(11, 21);
    const tip = [x + Math.cos(a) * length, y + Math.sin(a) * length * 0.8];
    ops.push(fill(leaf(x, y, tip[0], tip[1], rng.range(3, 5.5), 2), choose(rng, PALE.slice(1, 5))));
  }
  for (const flower of flowerPlan()) stalk(ops, rng, flower);
  for (let i = 0; i < 70; i++) {
    const x = rng.range(1590, 1950);
    const y = bankTop(x) + rng.range(30, 60);
    tuft(ops, rng, x, y, rng.range(22, 42), 5, [PALE[2], PALE[3], PALE[4]]);
  }
  return makePicture(
    { x: 1480, y: 860, width: 530, height: low - 860, resolution: RESOLUTION },
    ops,
  );
}

/**
 * A head of ray petals seen from a little above: `squash` how flat it looks, `droop` how far the petal tips hang, `tilt` the
 * turn of the whole head.
 */
function rays(ops, rng, x, y, { count, length, wide, droop, squash, tilt, colours }) {
  const [dark, mid, light] = colours;
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const petals = Array.from({ length: count }, (_, i) => ({
    a: (i / count) * Math.PI * 2 + rng.range(-0.14, 0.14),
    l: length * rng.range(0.82, 1.12),
  })).sort((p, q) => Math.sin(p.a) - Math.sin(q.a));
  for (const { a, l } of petals) {
    const dx = Math.cos(a) * l;
    const dy = Math.sin(a) * l * squash + droop * l;
    const tx = x + dx * cos - dy * sin;
    const ty = y + dx * sin + dy * cos;
    const back = Math.sin(a) < 0;
    const bow = -droop * 5 * Math.sign(Math.cos(a) || 1);
    ops.push(fill(leaf(x, y, tx, ty, wide, bow, 0.62), back ? dark : mid));
    const along = (t) => `${n(x + (tx - x) * t)} ${n(y + (ty - y) * t)}`;
    ops.push(line(`M${along(0.25)}L${along(0.82)}`, back ? mid : light, 1, 0.85));
  }
}

function dome(ops, rng, x, y, rx, ry, [base, mid, spark]) {
  ops.push(oval(x, y - ry * 0.35, rx, ry, base));
  ops.push(oval(x - rx * 0.2, y - ry * 0.55, rx * 0.68, ry * 0.66, mid));
  for (let i = 0; i < 22; i++) {
    const a = rng.range(0, Math.PI * 2);
    const k = Math.sqrt(rng.next()) * 0.92;
    ops.push(
      oval(x + Math.cos(a) * rx * k, y - ry * 0.35 + Math.sin(a) * ry * k, 1, 1, spark, 0.85),
    );
  }
}

/** The heads in bloom: purple coneflowers, black-eyed Susans, oxeye daisies and purple spikes. */
const HEADS = {
  cone(ops, rng, x, y, s) {
    rays(ops, rng, x, y, {
      count: 12,
      length: 20 * s,
      wide: 4.6 * s,
      droop: rng.range(0.34, 0.6),
      squash: 0.34,
      tilt: rng.range(-0.3, 0.3),
      colours: ['#8c3f6d', '#c15f97', '#e59bc3'],
    });
    dome(ops, rng, x, y, 5.8 * s, 6.4 * s, ['#5f2a12', '#a5501d', '#f0a23c']);
  },
  susan(ops, rng, x, y, s) {
    rays(ops, rng, x, y, {
      count: 13,
      length: 16 * s,
      wide: 4.2 * s,
      droop: rng.range(0.04, 0.2),
      squash: rng.range(0.42, 0.66),
      tilt: rng.range(-0.4, 0.4),
      colours: ['#c9860d', '#f1b51f', '#ffe070'],
    });
    dome(ops, rng, x, y, 6 * s, 5 * s, ['#24130a', '#4a2a14', '#8a5a26']);
  },
  daisy(ops, rng, x, y, s) {
    rays(ops, rng, x, y, {
      count: 18,
      length: 13.5 * s,
      wide: 2.8 * s,
      droop: rng.range(0, 0.14),
      squash: rng.range(0.4, 0.7),
      tilt: rng.range(-0.45, 0.45),
      colours: ['#c3c8bb', '#f0efe4', '#ffffff'],
    });
    dome(ops, rng, x, y, 4.8 * s, 3.2 * s, ['#c48c12', '#f0bd2a', '#fff0a0']);
  },
  spike(ops, rng, x, y, s) {
    const length = 48 * s;
    for (let i = 0; i < 46; i++) {
      const t = rng.next();
      const side = rng.range(-1, 1);
      const px = x + side * 6.4 * s * (1 - t * 0.75);
      const py = y + 6 - t * length;
      const colour = side < -0.25 ? '#ab8fdb' : side < 0.4 ? '#8b6cc4' : '#6b4f9e';
      ops.push(fill(leaf(x + side * 1.5, py + 4, px, py - 2, 2.6 * s), colour));
    }
    ops.push(oval(x, y + 6 - length, 1.6, 3.4, '#8ba552'));
  },
};

/** The strip of the flower heads and of the dry ones. */
const headsPicture = (ops) =>
  makePicture({ x: 1590, y: 780, width: 390, height: 260, resolution: RESOLUTION }, ops);

/** The flowers of high summer; the others (daisies and purple spikes) are out from the spring. */
const SUMMER_KINDS = new Set(['cone', 'susan']);

/** @param {boolean} summer  the flowers of high summer, or those of the whole growing season */
export function flowersPicture(summer) {
  const rng = makeRng(summer ? 31 : 33);
  const ops = [];
  for (const f of flowerPlan()) {
    if (SUMMER_KINDS.has(f.kind) === summer) HEADS[f.kind](ops, rng, f.x, f.y, f.size);
  }
  return headsPicture(ops);
}

/** What is left on the stems when the flowers are over: brown cones and buttons, and tan spikes. */
export function seedsPicture() {
  const rng = makeRng(37);
  const ops = [];
  for (const { kind, x, y, size: s } of flowerPlan()) {
    if (kind === 'spike') {
      for (let i = 0; i < 22; i++) {
        const t = rng.next();
        const px = x + rng.range(-3.5, 3.5) * s * (1 - t * 0.6);
        ops.push(oval(px, y + 6 - t * 40 * s, 1.8, 2.6, choose(rng, ['#8d744a', '#a88f60'])));
      }
      continue;
    }
    const r = (kind === 'daisy' ? 3.4 : 5) * s;
    for (let i = 0; i < 4; i++) {
      const tx = x + rng.range(-r * 2, r * 2);
      ops.push(fill(leaf(x, y, tx, y + rng.range(3, r * 2.2), 1.8 * s), '#8a7448', 0.9));
    }
    dome(ops, rng, x, y, r, r * 1.1, ['#2e1d10', '#53361e', '#9a7440']);
  }
  return headsPicture(ops);
}

/** A blanket of snow over the bank with dry grass standing through it, and a cap on every dry head. */
export function snowPicture() {
  const rng = makeRng(41);
  const ops = [];
  const low = FOOT + MAX_LIFT + 10;
  let edge = `M1545 ${n(bankTop(1545) + 6)}`;
  for (let x = 1545; x < 2000; x += 26) {
    const end = x + 26;
    edge += `Q${x + 13} ${n(bankTop(x + 13) - rng.range(0, 9))} ${end} ${n(bankTop(end) + rng.range(2, 8))}`;
  }
  ops.push(
    fill(`${edge}L2000 ${low}L1500 ${low}Z`, {
      y0: 915,
      y1: 1110,
      stops: [
        [0, '#f4f8fb', 1],
        [0.5, '#d8e3ee', 0.96],
        [1, '#aebccd', 0.92],
      ],
    }),
  );
  for (let i = 0; i < 26; i++) {
    const x = rng.range(1590, 1960);
    const y = bankTop(x) + rng.range(28, 140);
    const colour = i % 2 ? '#8fa3bd' : '#ffffff';
    ops.push({
      t: 'glow',
      x: n(x),
      y: n(y),
      rx: rng.range(24, 52),
      ry: rng.range(7, 14),
      colour,
      alpha: 0.5,
    });
  }
  for (let i = 0; i < 130; i++) {
    const x = rng.range(1565, 1960);
    const y = bankTop(x) + rng.range(8, 175);
    tuft(ops, rng, x, y, rng.range(10, 24), rng.int(2, 4), ['#6e6040', '#8a7a4e', '#a8966a'], 1.8);
  }
  for (const f of flowerPlan()) {
    if (f.kind !== 'spike') ops.push(oval(f.x, f.y - 6 * f.size, 4.5 * f.size, 2.4, '#f4f8fb'));
  }
  return makePicture(
    { x: 1490, y: 780, width: 520, height: low - 780, resolution: RESOLUTION },
    ops,
  );
}

/**
 * Where a butterfly can land in the corner: the heads of the flowers that are out, those that are on the screen.
 * @param {{flowers: number, summer: number}} look  `cornerLook`
 */
export const cornerSpots = ({ flowers, summer }) =>
  flowerPlan()
    .filter((f) => (SUMMER_KINDS.has(f.kind) ? summer : flowers) > 0.6 && f.x < 1895)
    .map(({ x, y }) => ({ x, y }));

/**
 * Whether a point of the screen is on the corner, on its bank or among the flowers (or dry heads) that stand on it: no stone
 * is thrown there (DEC-226: a click on a bank does nothing). The cattails above are not: they stand up out of the water.
 * @param {number} x  design units from the left of the screen
 * @param {number} y  design units from the top of the design
 * @param {number} width  the screen's width in design units
 * @param {number} [lift]  how far the corner stands up from the bottom (`liftOf`)
 */
export function onCorner(x, y, width, lift = 0) {
  const at = x - (width - DESIGN.width);
  if (at < 1525) return false;
  const top = flowerPlan().reduce(
    (high, f) => (Math.abs(at - f.x) <= 24 ? Math.min(high, f.y - 16) : high),
    bankTop(at) - 8,
  );
  return y + lift >= top;
}

// ---- The year and the screen --------------------------------------------------------------------------------------------------

/**
 * How the corner looks in the year: the tints of the reeds and of the bank, and how much of the flowers, of the dry heads and
 * of the snow shows (0 to 1). The flowers are out while the land grows and until the autumn turns it (about April to early
 * October in the north); those of high summer come when the spring's blossom is over (`bloom`, about June).
 * @param {{grow: number, turn: number, bloom?: number, snow?: number}} season
 */
export function cornerLook({ grow, turn, bloom = 0, snow = 0 }) {
  const flowers = clamp01(grow * (1 - turn));
  return {
    reed: bladeTint(tuftColour('reed', { grow, turn })),
    bank: bladeTint(tuftColour('tall', { grow, turn })),
    flowers,
    summer: flowers * clamp01(1 - bloom),
    seeds: clamp01(1 - flowers),
    snow: clamp01(snow),
  };
}

/**
 * How far the corner is lifted so that a taskbar or a Dock does not hide its flowers, in design units.
 * @param {number} bottom  `host.safeArea.get().bottom`, CSS pixels
 * @param {number} scale  pixels a design unit (`fit().scale`)
 */
export const liftOf = (bottom, scale) =>
  Number.isFinite(bottom) && scale > 0 ? Math.min(MAX_LIFT, Math.max(0, bottom / scale)) : 0;
