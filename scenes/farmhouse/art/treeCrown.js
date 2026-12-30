// What a yard tree carries on its wood (treeWood.js) through the year: clusters of leaves, blossom, the dogwood's
// berries, buds and catkins, and what lies on the ground under it. Pure.
import { darker, lighter, mix, n } from './colour.js';
import { snowy } from './palette.js';
import { FALLEN, FRUIT, LEAF, OVER, P, TAU, TUFTS, WOOD, dot, oval } from './treeWood.js';

/** A soft shadow and a few tufts, so the trunk stands in the grass and not on it. */
export function ground(x, base, sc, season, snowCover, out, rng) {
  const asleep = season.leaf < 0.05 && !season.blossom;
  const grass = snowy(
    mix('#a39c6a', '#557d38', season.grass ?? (asleep ? 0.12 : season.turn ? 0.55 : 1)),
    snowCover,
  );
  for (let i = 0; i < 34; i++) {
    const gx = x + rng.range(-26, 26) * sc;
    const h = rng.range(3, 8) * sc;
    out.add(
      TUFTS,
      i % 2 ? grass : lighter(grass, 0.18),
      `M ${P(gx - 2, base + 5)} Q ${P(gx + rng.range(-3, 3), base + 3 - h)} ${P(gx + rng.range(-4, 4), base + 3 - h)} Q ${P(gx + 1, base + 3 - h * 0.4)} ${P(gx + 2, base + 5)} Z `,
    );
  }
  return [
    {
      t: 'glow',
      x: n(x + 8 * sc),
      y: n(base + 2),
      rx: n(78 * sc),
      ry: n(12 * sc),
      colour: '#26331d',
      alpha: 0.44,
    },
  ];
}

// ---- leaves -----------------------------------------------------------------------------------------------------
/** How much light falls on a leaf: the crown as one round mass, and the cluster it is in. */
function lightAt(crown, px, py, u, v, noise) {
  const gx = (px - crown.x) / crown.rx;
  const gy = (py - crown.y) / crown.ry;
  return -gx * 0.34 - gy * 0.62 - v * 0.5 - u * 0.24 + noise * 0.55;
}
const toneOf = (light) =>
  light < -0.5 ? 0 : light < -0.1 ? 1 : light < 0.32 ? 2 : light < 0.72 ? 3 : 4;
const shades = (c) => [darker(c, 0.38), darker(c, 0.2), c, lighter(c, 0.13), lighter(c, 0.28)];

/** Clusters of leaves on the twigs: a few sites apart from each other, each with its own colour. */
export function clusters(tree, sc, rng) {
  const gap = (tree.sp.flat ? 8.5 : 10) * sc;
  const taken = [];
  const list = [...tree.sites];
  for (let i = list.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  for (const site of list) {
    const [px, py] = site.p;
    if (taken.some((t) => Math.hypot(t.x - px, t.y - py) < gap)) continue;
    taken.push({
      x: px,
      y: py,
      z: site.z,
      a: site.a,
      r: rng.range(...(tree.sp.cluster ?? [8, 12.5])) * sc,
      order: rng.next(),
      pick: rng.next(),
      turnBy: rng.range(-0.22, 0.14),
    });
  }
  // painted from the top down: the lit top of a low cluster lies over the shadow of the one above it
  return taken.sort((a, b) => a.z - b.z || a.y - b.y);
}

export function foliage(tree, list, sc, amount, young, colourOf, out, rng) {
  const { sp, crown } = tree;
  const [len, wid] = sp.leafSize;
  const flat = sp.flat ?? 1;
  list.forEach((c) => {
    const count = Math.round((c.r / sc) * (c.r / sc) * 0.2 * sp.density);
    const tones = shades(colourOf(c));
    const band = Math.max(0, Math.min(7, Math.floor(((c.y - crown.y) / crown.ry + 1) * 4)));
    const set = c.z < 0 ? LEAF.back : LEAF.front;
    for (let i = 0; i < count; i++) {
      const a = rng.range(0, TAU);
      const rr = Math.sqrt(rng.next());
      const u = Math.cos(a) * rr;
      const v = Math.sin(a) * rr;
      const order = rng.next() * 0.7 + c.order * 0.3;
      const turn = rng.range(-1, 1);
      const size = rng.range(0.8, 1.2);
      const noise = rng.range(-1, 1);
      if (order > amount * 1.001 - 0.001) continue;
      const px = c.x + u * c.r * (flat < 1 ? 1.35 : 1);
      const py = c.y + v * c.r * flat;
      const tone = toneOf(lightAt(crown, px, py, u, v, noise));
      // a birch's leaves hang, the dogwood's lie along their tiers, the cherry's follow the twig
      const angle = sp.hanging
        ? Math.PI / 2 + turn * 0.75
        : flat < 1
          ? (u < 0 ? Math.PI : 0) + turn * 0.45 + (u < 0 ? -0.35 : 0.35)
          : c.a + turn * 1.4;
      const grown = size * young * (c.z < 0 ? 0.92 : 1);
      out.add(
        set + band * 6 + tone,
        tones[tone],
        oval(px, py, angle, len * sc * grown, wid * sc * grown),
      );
    }
  });
}

// ---- flowers, fruit, fallen things ------------------------------------------------------------------------------
function flower(out, layer, x, y, r, fill, heart, rot) {
  let d = '';
  for (let i = 0; i < 5; i++) {
    const a = rot + (i / 5) * TAU;
    d += dot(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.5);
  }
  out.add(layer, fill, d);
  if (heart) out.add(layer + 1, heart, dot(x, y, r * 0.28));
}

export function blossoms(name, tree, list, sc, amount, colours, snowCover, out, rng) {
  const { crown } = tree;
  const [a, b, c] = colours.map((col) => snowy(col, snowCover * 0.6));
  if (name === 'cherry') {
    // heavy clouds of pale blossom, the dark limbs showing between them
    const tones = [mix(a, '#7d5566', 0.42), mix(a, '#a2687c', 0.2), a, b, lighter(c, 0.3)];
    for (const cl of list) {
      const band = Math.max(0, Math.min(7, Math.floor(((cl.y - crown.y) / crown.ry + 1) * 4)));
      const set = cl.z < 0 ? LEAF.back : LEAF.front;
      for (let i = 0; i < 13; i++) {
        const ang = rng.range(0, TAU);
        const rr = Math.sqrt(rng.next());
        const u = Math.cos(ang) * rr;
        const v = Math.sin(ang) * rr;
        const r = rng.range(1.8, 2.9) * sc;
        const order = rng.next();
        const noise = rng.range(-1, 1);
        const rot = rng.range(0, TAU);
        if (order > amount) continue;
        const px = cl.x + u * cl.r * 0.9;
        const py = cl.y + v * cl.r * 0.78;
        const tone = toneOf(lightAt(crown, px, py, u, v, noise));
        flower(
          out,
          set + band * 6 + tone,
          px,
          py,
          r,
          tones[tone],
          order < 0.07 ? '#a8506c' : null,
          rot,
        );
      }
    }
    return;
  }
  // dogwood: four white bracts held flat on top of the tiers, each with its notched end
  for (const { pts, z, order: fine } of tree.twigs) {
    if (fine !== 1) continue;
    const [x, y0] = pts[3];
    const y = y0 - 1.5 * sc;
    const r = rng.range(4.4, 6.4) * sc;
    const order = rng.next();
    const rot = rng.range(-0.35, 0.35);
    const pick = rng.next();
    if (order > amount || pick > 0.72) continue;
    let under = '';
    let over = '';
    let notch = '';
    for (let p = 0; p < 4; p++) {
      const ang = rot + (p / 4) * TAU + 0.25;
      const px = x + Math.cos(ang) * r * 0.55;
      const py = y + Math.sin(ang) * r * 0.34;
      under += oval(px, py + 1.2 * sc, ang, r * 1.15, r * 0.82);
      over += oval(px, py, ang, r * 1.08, r * 0.76 * (p % 2 ? 0.8 : 1));
      notch += dot(x + Math.cos(ang) * r * 1.05, y + Math.sin(ang) * r * 0.64, r * 0.12);
    }
    const layer =
      (z < 0 ? LEAF.back : LEAF.front) +
      Math.max(0, Math.min(40, Math.round((y - crown.y) / 4 + 20))) * 5;
    out.add(layer, '#b9b8a2', under);
    out.add(layer + 1, y < crown.y ? '#fbf8ef' : '#ebe7d8', over);
    out.add(layer + 2, '#a9906a', notch);
    out.add(layer + 3, '#aab04e', dot(x, y, r * 0.19));
  }
}

/** Winter: the dogwood's flower buds, the birch's catkins. */
export function winterThings(name, tree, sc, out, rng) {
  for (const { pts, z, order } of tree.twigs) {
    const [x, y] = pts.at(-1);
    const pick = rng.next();
    if (name === 'dogwood' && order === 1) {
      if (pick < 0.6)
        out.add(z < 0 ? WOOD.back + 50 : OVER, '#8a8175', dot(x, y - 0.6 * sc, 0.95 * sc));
    } else if (tree.sp.texture === 'birch' && pick < 0.12) {
      out.line(OVER, '#8a6a48', n(1.3 * sc), `M ${P(x, y)} L ${P(x + 0.8 * sc, y + 6 * sc)} `, 0.9);
    }
  }
}

/** The dogwood's red berries, in tight clusters of three. */
export function berries(tree, sc, amount, colour, out, rng) {
  const tips = tree.sites;
  for (let i = 0; i < 34; i++) {
    const { p } = tips[rng.int(0, tips.length - 1)];
    if ((i + 0.5) / 34 > amount) continue;
    for (const [dx, dy] of [
      [0, 0],
      [3.6, 0.8],
      [1.4, 3.4],
    ]) {
      out.add(FRUIT, colour, dot(p[0] + dx * sc, p[1] + dy * sc, 1.75 * sc));
      out.add(FRUIT + 1, '#f1948a', dot(p[0] + (dx - 0.6) * sc, p[1] + (dy - 0.7) * sc, 0.65 * sc));
    }
  }
}

/** Leaves or petals lying under the tree. */
export function fallen(x, base, sc, amount, colours, size, out, rng) {
  const count = Math.round(amount);
  for (let i = 0; i < count; i++) {
    const spread = rng.range(-1, 1) * rng.next();
    const fx = x + spread * 105 * sc;
    const fy = base + rng.range(-3, 13);
    const a = rng.range(0, TAU);
    const col = colours[rng.int(0, colours.length - 1)];
    out.add(FALLEN, col, oval(fx, fy, a * 0.15, size, size * 0.45));
  }
}

/** Spring on a birch: catkins dangling among the young leaves. */
export function catkins(tree, sc, out, rng) {
  for (const { pts } of tree.twigs) {
    const [x, y] = pts.at(-1);
    if (rng.next() > 0.2) continue;
    const drop = rng.range(6, 11) * sc;
    const sway = rng.range(-1.6, 1.6) * sc;
    out.line(
      OVER,
      rng.next() < 0.5 ? '#c3b356' : '#a9a445',
      n(1.5 * sc),
      `M ${P(x, y)} Q ${P(x + sway, y + drop * 0.55)} ${P(x + sway * 0.6, y + drop)} `,
    );
  }
}
