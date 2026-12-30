// The wood of a yard tree: a short trunk and a few scaffold limbs drawn by hand (treeSpecies.js), branches that grow
// from them towards points scattered in the crown's shape, a thickness that follows from how many ends each piece
// carries (so every fork gets thinner the way wood does), fine twigs, bark, and snow on the level limbs. Pure.
import { mix, n } from './colour.js';
import { snowy } from './palette.js';
import { birchWood } from './birchWood.js';
import { SPECIES } from './treeSpecies.js';

export const TAU = Math.PI * 2;

// ---- shapes -----------------------------------------------------------------------------------------------------
export const P = (x, y) => `${n(x)} ${n(y)}`;

/** A leaf (or a petal) as a piece of SVG path text: two curves from tip to tip, centred at (x, y), turned by `a`. */
export function oval(x, y, a, len, wid) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const at = (u, v) => P(x + u * c - v * s, y + u * s + v * c);
  const h = len / 2;
  return `M ${at(h, 0)} Q ${at(0, wid)} ${at(-h, 0)} Q ${at(0, -wid)} ${at(h, 0)} Z `;
}

export const dot = (x, y, r) =>
  `M ${P(x + r, y)} A ${n(r)} ${n(r)} 0 1 0 ${P(x - r, y)} A ${n(r)} ${n(r)} 0 1 0 ${P(x + r, y)} Z `;

/** Operations gathered by layer and paint, so a thousand leaves of one colour are one path; layers paint from low. */
export function batch() {
  const layers = new Map();
  const get = (key, make) => {
    let e = layers.get(key);
    if (!e) layers.set(key, (e = { ...make, d: '' }));
    return e;
  };
  return {
    add(layer, fill, d, alpha = 1) {
      get(`${layer}|${fill}|${alpha}`, { layer, fill, alpha }).d += d;
    },
    line(layer, stroke, width, d, alpha = 1) {
      get(`${layer}|${stroke}|${width}|${alpha}|s`, { layer, stroke, width, alpha }).d += d;
    },
    ops() {
      return [...layers.values()]
        .sort((a, b) => a.layer - b.layer)
        .map((e) => ({
          t: 'path',
          d: e.d,
          ...(e.stroke ? { stroke: e.stroke, width: e.width, cap: 'round' } : { fill: e.fill }),
          ...(e.alpha < 1 ? { alpha: e.alpha } : {}),
        }));
    },
  };
}

// Layers, from the back of the tree to the front.
export const WOOD = { back: 1000, front: 2000 };
export const LEAF = { back: 1500, front: 3000 };
export const FRUIT = 4000;
export const OVER = 4100;
export const TUFTS = 6000;
export const FALLEN = 6100;

// ---- growing the wood -------------------------------------------------------------------------------------------
const STEP = 5.2;
const REACH = 40;
const TAKEN = 7.5;

const unit2 = (x, y) => {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
};

/** The nodes of a tree of one species, in units of scale 1: the guides first, then growth into the crown. */
function skeleton(sp, rng) {
  const nodes = [];
  const push = (x, y, parent, z, guide) => {
    const node = { x, y, parent, z, guide, kids: [] };
    nodes.push(node);
    if (parent >= 0) nodes[parent].kids.push(nodes.length - 1);
    return nodes.length - 1;
  };
  sp.guides.forEach((line, g) => {
    const [sx, sy] = line[0];
    // a limb starts on the nearest wood there is; a stem from the ground starts its own
    let from = -1;
    let best = sy === 0 ? 0 : 9;
    nodes.forEach((node, i) => {
      const d = Math.hypot(node.x - sx, node.y - sy);
      if (d < best) [best, from] = [d, i];
    });
    const z = g === 0 ? 1 : rng.next() < 0.35 ? -1 : 1;
    if (from < 0) from = push(sx, sy, -1, z, true);
    for (let k = 1; k < line.length; k++) {
      const [ax, ay] = line[k - 1];
      const [bx, by] = line[k];
      const len = Math.hypot(bx - ax, by - ay);
      const steps = Math.max(1, Math.round(len / STEP));
      // a crook in the middle of each stretch, so no limb is a smooth curve (a birch stem barely has one)
      const crook = sp.crook ?? 1;
      const bow = rng.range(-0.11, 0.11) * crook;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const off =
          Math.sin(Math.PI * t) * bow * len + (s < steps ? rng.range(-0.7, 0.7) * crook : 0);
        from = push(
          ax + (bx - ax) * t - ((by - ay) / len) * off,
          ay + (by - ay) * t + ((bx - ax) / len) * off,
          from,
          z,
          true,
        );
      }
    }
  });

  const points = [];
  for (const [cx, cy, rx, ry, count] of sp.crown)
    for (let i = 0; i < count; i++) {
      const a = rng.range(0, TAU);
      const r = Math.pow(rng.next(), 0.46); // more of them near the edge: that is where the fine wood is
      points.push({
        x: cx + Math.cos(a) * r * rx,
        y: cy + Math.sin(a) * r * ry,
        near: -1,
        d: 1e9,
        gone: false,
      });
    }
  const offer = (p, i) => {
    const d = Math.hypot(p.x - nodes[i].x, p.y - nodes[i].y);
    if (d < p.d) [p.d, p.near] = [d, i];
  };
  for (const p of points) for (let i = 0; i < nodes.length; i++) if (nodes[i].y < -14) offer(p, i);

  for (let turn = 0; turn < 60; turn++) {
    const pull = new Map();
    for (const p of points) {
      if (p.gone || p.near < 0) continue;
      if (p.d < TAKEN) {
        p.gone = true;
        continue;
      }
      if (p.d > REACH) continue;
      const node = nodes[p.near];
      const e = pull.get(p.near) ?? [0, 0];
      e[0] += (p.x - node.x) / p.d;
      e[1] += (p.y - node.y) / p.d;
      pull.set(p.near, e);
    }
    if (!pull.size) break;
    const from = nodes.length;
    for (const [i, [sx, sy]] of pull) {
      const node = nodes[i];
      let [dx, dy] = unit2(sx, sy);
      [dx, dy] = unit2(
        dx + sp.trop[0] + rng.range(-sp.jitter, sp.jitter),
        dy + sp.trop[1] + rng.range(-sp.jitter, sp.jitter),
      );
      const same = node.kids.some((k) => {
        const [kx, ky] = unit2(nodes[k].x - node.x, nodes[k].y - node.y);
        return kx * dx + ky * dy > 0.86;
      });
      if (same || node.kids.length >= 3) continue;
      // wood off the main scaffold may lie behind the tree's middle
      const z = node.guide && rng.next() < 0.3 ? -1 : node.z;
      push(node.x + dx * STEP, node.y + dy * STEP, i, z, false);
    }
    if (nodes.length === from) break;
    for (const p of points) if (!p.gone) for (let i = from; i < nodes.length; i++) offer(p, i);
  }
  return nodes;
}

/** Thickness from the ends a piece of wood carries, and the branches as lines of [x, y, width]. */
function branches(sp, nodes) {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i];
    node.area = node.kids.length ? node.kids.reduce((s, k) => s + nodes[k].area, 0.06) : 1;
  }
  const most = Math.max(...nodes.filter((node) => node.parent < 0).map((node) => node.area));
  for (const node of nodes) {
    const t = Math.max(0, node.area - 1) / (most - 1);
    node.w = 0.9 + (sp.trunk - 0.9) * Math.pow(t, 0.56);
  }
  // ease the joints, keeping the crooks
  for (let pass = 0; pass < 2; pass++)
    for (const node of nodes) {
      if (node.parent < 0 || node.kids.length !== 1) continue;
      const a = nodes[node.parent];
      const b = nodes[node.kids[0]];
      node.x = (a.x + 2 * node.x + b.x) / 4;
      node.y = (a.y + 2 * node.y + b.y) / 4;
    }
  const lines = [];
  const follow = (start, first) => {
    const line = start === null ? [] : [start];
    let i = first;
    for (;;) {
      const node = nodes[i];
      line.push([node.x, node.y, node.w]);
      if (!node.kids.length) break;
      const main = node.kids.reduce((a, b) => (nodes[b].area > nodes[a].area ? b : a));
      for (const k of node.kids) if (k !== main) follow([node.x, node.y, nodes[k].w * 1.12], k);
      i = main;
    }
    if (line.length > 1) lines.push({ line, z: nodes[first].z, root: nodes[first].parent < 0 });
  };
  nodes.forEach((node, i) => node.parent < 0 && follow(null, i));
  return lines;
}

/** The fine wood: little shoots off the thin branches, in the species' own manner. */
function twigsOf(sp, nodes, rng) {
  const twigs = [];
  const spec = sp.twig;
  const thin = 0.9 + (sp.trunk - 0.9) * 0.22;
  const shoot = (x, y, a, len, z, order) => {
    const pts = [[x, y]];
    const steps = 3;
    for (let s = 0; s < steps; s++) {
      a += rng.range(-spec.kink, spec.kink) * (s % 2 ? 1 : -1);
      let [dx, dy] = unit2(
        Math.cos(a) + spec.trop[0] * 0.4 * (s + 1),
        Math.sin(a) + spec.trop[1] * 0.4 * (s + 1),
      );
      x += (dx * len) / steps;
      y += (dy * len) / steps;
      pts.push([x, y]);
    }
    twigs.push({ pts, z, order, a: Math.atan2(y - pts[2][1], x - pts[2][0]) });
    return pts;
  };
  nodes.forEach((node) => {
    if (node.parent < 0 || node.w > thin || node.y > -34) return;
    const p = nodes[node.parent];
    const dir = Math.atan2(node.y - p.y, node.x - p.x);
    const tip = !node.kids.length;
    const roll = rng.next();
    const side = rng.next() < 0.5 ? -1 : 1;
    if (!tip && roll > (sp.busy ?? 0.46)) return;
    for (const s of spec.opposite ? [-1, 1] : [side]) {
      const pts = shoot(
        node.x,
        node.y,
        dir + s * rng.range(...spec.angle),
        rng.range(...spec.len),
        node.z,
        1,
      );
      for (let k = 0; k < spec.spurs; k++) {
        const [qx, qy] = pts[1 + (k % 2)];
        const at = Math.atan2(pts[3][1] - pts[0][1], pts[3][0] - pts[0][0]);
        shoot(
          qx,
          qy,
          at + (k % 2 ? -1 : 1) * rng.range(0.6, 1.2),
          rng.range(...spec.len) * 0.42,
          node.z,
          2,
        );
      }
    }
    if (tip)
      shoot(node.x, node.y, dir + rng.range(-0.2, 0.2), rng.range(...spec.len) * 0.8, node.z, 1);
  });
  return twigs;
}

/** The whole tree, placed: its branches, its twigs, the places where leaves can be and the crown's middle. */
export function grow(name, x, base, sc, rng) {
  const sp = SPECIES[name];
  // a birch is grown by its own rules (birchWood.js); the other kinds grow into their crown's shape
  const wood = sp.shape ? birchWood(sp, rng) : null;
  const nodes = wood ? [] : skeleton(sp, rng);
  const lines = wood ? wood.lines : branches(sp, nodes);
  const twigs = wood ? wood.twigs : twigsOf(sp, nodes, rng);
  const at = (px, py) => [x + px * sc, base + py * sc];
  for (const branch of lines) {
    branch.line = branch.line.map(([px, py, w]) => [...at(px, py), w * sc]);
    // the trunk flares where it goes into the ground
    if (branch.root)
      for (const p of branch.line) {
        const h = (base - p[1]) / (18 * sc);
        if (h < 1) p[2] *= 1 + 0.55 * (1 - Math.max(0, h)) ** 2;
      }
  }
  const sites = [];
  for (const twig of twigs) {
    twig.pts = twig.pts.map(([px, py]) => at(px, py));
    if (wood) continue;
    sites.push({ p: twig.pts[3], z: twig.z, a: twig.a });
    if (twig.order === 1) sites.push({ p: twig.pts[1], z: twig.z, a: twig.a });
  }
  if (wood) for (const s of wood.sites) sites.push({ ...s, p: at(...s.p) });
  let top = 0;
  let bottom = -1e9;
  let wide = 0;
  for (const c of sp.crown) {
    top = Math.min(top, c[1] - c[3]);
    bottom = Math.max(bottom, c[1] + c[3]);
    wide = Math.max(wide, Math.abs(c[0]) + c[2]);
  }
  const crown = {
    x,
    y: base + ((top + bottom) / 2) * sc,
    rx: wide * sc,
    ry: ((bottom - top) / 2) * sc,
  };
  const scars = wood
    ? wood.scars.map((s) => ({ ...s, x: x + s.x * sc, y: base + s.y * sc, w: s.w * sc }))
    : [];
  const perch = wood ? at(...wood.perch) : null;
  return { sp, lines, twigs, sites, crown, x, base, scars, perch };
}

// ---- wood with volume -------------------------------------------------------------------------------------------
const LIGHT = [-0.72, -0.69]; // the sun is high on the left

const tangentAt = (line, i) => {
  const a = line[Math.max(0, i - 1)];
  const b = line[Math.min(line.length - 1, i + 1)];
  return unit2(b[0] - a[0], b[1] - a[1]);
};

/** The normals of a limb, turned so that "plus" is the side of the light. */
function sided(line) {
  const normals = line.map((_, i) => {
    const [tx, ty] = tangentAt(line, i);
    return [-ty, tx];
  });
  const lit = normals.reduce((s, [nx, ny]) => s + nx * LIGHT[0] + ny * LIGHT[1], 0) >= 0 ? 1 : -1;
  return normals.map(([nx, ny]) => [nx * lit, ny * lit]);
}

/** A band along a limb between two offsets across it (-1 to 1). */
function ribbon(line, normals, from, to) {
  const a = [];
  const b = [];
  line.forEach(([x, y, w], i) => {
    const [nx, ny] = normals[i];
    a.push([x + nx * (w / 2) * to, y + ny * (w / 2) * to]);
    b.push([x + nx * (w / 2) * from, y + ny * (w / 2) * from]);
  });
  const ring = [...a, ...b.reverse()];
  const area = ring.reduce((s, [x, y], i) => {
    const [u, v] = ring[(i + 1) % ring.length];
    return s + x * v - u * y;
  }, 0);
  if (area < 0) ring.reverse();
  return `M ${ring.map(([x, y]) => P(x, y)).join(' L ')} Z `;
}

/** A thin pointed mark from (x, y) along (dx, dy), `len` long and `thick` across. */
export const mark = (x, y, dx, dy, len, thick) =>
  `M ${P(x - (dx * len) / 2, y - (dy * len) / 2)} Q ${P(x - dy * thick, y + dx * thick)} ${P(x + (dx * len) / 2, y + (dy * len) / 2)} Q ${P(x + dy * thick, y - dx * thick)} ${P(x - (dx * len) / 2, y - (dy * len) / 2)} Z `;

function woodColours(sp, z, snowCover) {
  const back = (c) => (z < 0 ? mix(c, '#98a098', 0.24) : c);
  const c = snowy(sp.bark, snowCover * 0.25);
  const birch = sp.texture === 'birch';
  return {
    mid: back(c),
    shade: back(mix(c, birch ? '#5c6070' : '#261f29', birch ? 0.34 : 0.4)),
    light: back(mix(c, birch ? '#fffdf4' : '#c4ab8c', birch ? 0.7 : 0.38)),
    deep: back(mix(c, '#211b24', birch ? 0.62 : 0.55)),
    fine: back(snowy(sp.fine, snowCover * 0.25)),
  };
}

/** The bark, on wood thick enough to show it. */
function bark(sp, line, normals, col, layer, sc, out, rng) {
  let carried = 0;
  for (let i = 1; i < line.length; i++) {
    const [x, y, w] = line[i];
    carried += Math.hypot(x - line[i - 1][0], y - line[i - 1][1]);
    const half = w / 2;
    const [tx, ty] = tangentAt(line, i);
    const [nx, ny] = normals[i];
    const at = (u) => [x + nx * half * u, y + ny * half * u];
    while (carried > 3 * sc) {
      carried -= 3 * sc;
      if (half < 2.4 * sc) continue;
      const many = Math.max(1, Math.round(half / (3.6 * sc)));
      for (let k = 0; k < many; k++) {
        const u = -0.85 + ((k + rng.next()) / many) * 1.65;
        const [ax, ay] = at(u);
        const pick = rng.next();
        const size = rng.range(0.7, 1.3);
        if (sp.texture === 'lenticels') {
          if (pick < 0.6) {
            out.add(layer, col.deep, mark(ax, ay, -ty, tx, half * 0.75 * size, 0.7 * sc), 0.7);
            out.add(
              layer,
              col.light,
              mark(ax + tx * 1.2 * sc, ay + ty * 1.2 * sc, -ty, tx, half * 0.6 * size, 0.55 * sc),
              0.75,
            );
          }
        } else {
          // short furrows crossed by breaks: square plates
          out.add(layer, col.deep, mark(ax, ay, tx, ty, 6 * size * sc, 0.9 * sc), 0.75);
          if (pick < 0.55)
            out.add(
              layer,
              col.deep,
              mark(ax + nx * 1.6 * sc, ay + ny * 1.6 * sc, -ty, tx, 3.6 * size * sc, 0.7 * sc),
              0.7,
            );
          if (u > 0)
            out.add(
              layer,
              col.light,
              mark(ax + nx * 1.4 * sc, ay + ny * 1.4 * sc, tx, ty, 4 * size * sc, 0.6 * sc),
              0.6,
            );
        }
      }
    }
  }
}

export function drawWood(tree, sc, snowCover, out, rng, snowRng) {
  const { sp, lines, twigs, base } = tree;
  // the fine wood is painted first, so every branch grows out of the thicker one over it
  for (const { pts, z, order, w: tw } of twigs) {
    const col = woodColours(sp, z, snowCover);
    const width = n((tw ?? sp.twig.width) * sc * (order === 1 || tw ? 1 : 0.68));
    const d = `M ${pts.map(([px, py]) => P(px, py)).join(' L ')} `;
    out.line(
      (z < 0 ? WOOD.back : WOOD.front) + order * -1,
      col.fine,
      width,
      d,
      order === 1 ? 0.92 : 0.68,
    );
  }
  for (const { line, z, root, tone } of lines) {
    const col = woodColours(sp, z, snowCover);
    const thick = line.reduce((m, p) => Math.max(m, p[2]), 0) / sc;
    const set = z < 0 ? WOOD.back : WOOD.front;
    const layer = set + (thick > 9 ? 40 : thick > 4 ? 30 : thick > 2 ? 20 : 10);
    const normals = sided(line);
    const tip = line[line.length - 1];
    if (sp.shape && !root) {
      // a limb of a birch: pale where it leaves the trunk, darker as it thins
      const shape = ribbon(line, normals, -1, 1) + dot(tip[0], tip[1], tip[2] / 2);
      out.add(layer, limbTone(tone, z, snowCover), shape);
      if (thick > 3.2 && tone > 0.5)
        out.add(layer + 1, col.shade, ribbon(line, normals, -1, -0.1), 0.35);
      if (snowCover > 0.1 && thick > 1.6)
        snowOn(line, base, sc, snowCover, layer + 5, out, snowRng);
      continue;
    }
    // the thinnest wood is darker than the trunk, as it looks against the sky (and a birch's is brown, not white)
    const fill =
      thick > 4
        ? col.mid
        : thick > 2 && sp.texture !== 'birch'
          ? mix(col.mid, col.fine, 0.5)
          : col.fine;
    out.add(layer, fill, ribbon(line, normals, -1, 1) + dot(tip[0], tip[1], tip[2] / 2));
    if (thick > 4) {
      out.add(layer + 1, col.shade, ribbon(line, normals, -1, -0.16));
      out.add(layer + 2, col.light, ribbon(line, normals, 0.3, 0.82), 0.9);
    } else if (thick > 2) out.add(layer + 2, col.light, ribbon(line, normals, 0.15, 0.8), 0.55);
    if (thick > 9) out.add(layer + 3, col.deep, ribbon(line, normals, -1, -0.66), 0.8);
    if (sp.shape) birchTrunk(tree, line, normals, layer + 4, sc, out, rng);
    else if (thick > 5) bark(sp, line, normals, col, layer + 4, sc, out, rng);
    if (snowCover > 0.1 && thick > 1.6) snowOn(line, base, sc, snowCover, layer + 5, out, snowRng);
  }
  if (sp.shape) birchScars(tree.scars, sc, WOOD.front + 50, out);
}

/** The colour of a birch limb by its tone (0 a twig's, 1 the trunk's): near black, then brown-grey, then pale. */
function limbTone(tone, z, snowCover) {
  const c =
    tone > 0.55
      ? mix('#8b8279', '#dad6cc', (tone - 0.55) / 0.45)
      : mix('#352d2a', '#8b8279', tone / 0.55);
  return snowy(z < 0 ? mix(c, '#98a098', 0.24) : c, snowCover * 0.25);
}

/** A lens of dark bark across a trunk: `len` wide, sagging a little, `thick` thick. */
function lens(x, y, nx, ny, len, thick, sag) {
  const [ax, ay] = [x - (nx * len) / 2, y - (ny * len) / 2];
  const [bx, by] = [x + (nx * len) / 2, y + (ny * len) / 2];
  return `M ${P(ax, ay)} Q ${P(x, y + sag + thick)} ${P(bx, by)} Q ${P(x, y + sag - thick * 0.6)} ${P(ax, ay)} Z `;
}

/**
 * The bark of a birch trunk: black and grey lenses across it (more and darker near the foot), here and there a curl of
 * pale bark, and the cracked dark foot with flames of dark bark running up the white.
 */
function birchTrunk(tree, line, normals, layer, sc, out, rng) {
  const { base } = tree;
  let black = '';
  let dark = '';
  let grey = '';
  let pale = '';
  let carried = 0;
  const foot = 26 * sc;
  for (let i = 1; i < line.length; i++) {
    const [x, y, w] = line[i];
    carried += Math.hypot(x - line[i - 1][0], y - line[i - 1][1]);
    const near = 1 - Math.min(1, (base - y) / (330 * sc));
    const gap = (1.7 + 2.5 * (1 - near ** 1.3)) * sc * rng.range(0.6, 1.3) * 2.6;
    const half = w / 2;
    if (half < 1.3 * sc) continue;
    const [nx, ny] = normals[i];
    while (carried > gap) {
      carried -= gap;
      const many = Math.max(1, Math.round(half / (3 * sc)));
      for (let k = 0; k < many; k++) {
        if (rng.next() > 0.6 + near * 0.4) continue;
        const u = rng.range(-0.88, 0.88);
        const len = half * rng.range(0.3, 1.05) * Math.sqrt(1 - u * u * 0.8);
        const [cx, cy] = [x + nx * half * u, y + ny * half * u];
        const thick = rng.range(0.7, 1.7) * (0.8 + near * 1.1) * 0.83 * sc;
        const shape = lens(cx, cy, nx, ny, len, thick, (0.9 + rng.next()) * 0.7 * sc);
        const r = rng.next();
        if (r < 0.34 + near * 0.3) black += shape;
        else if (r < 0.8) dark += shape;
        else grey += shape;
        if (u < 0.2 && rng.next() < 0.1) {
          const [dx, dy] = [(nx * len) / 2, (ny * len) / 2];
          pale += `M ${P(cx - dx, cy - dy - 1.3 * sc)} Q ${P(cx, cy - 2.3 * sc)} ${P(cx + dx, cy + dy - 1.2 * sc)} `;
        }
      }
    }
  }
  out.add(layer, '#6a625c', dark, 0.62);
  out.add(layer, '#9b948c', grey, 0.5);
  out.add(layer + 1, '#2b2625', black, 0.88);
  if (pale) out.line(layer + 1, '#ffffff', n(0.6 * sc), pale, 0.8);
  if (line[0][1] < base - 1) return;
  // the foot: a dark band, flames of dark bark running up from it, a few cracks
  const at = (h) =>
    line.reduce((best, q) => (Math.abs(base - q[1] - h) < Math.abs(base - best[1] - h) ? q : best));
  let flames = '';
  for (let i = 0; i < 14; i++) {
    const u = rng.range(-0.95, 0.95);
    const h = foot * rng.range(0.15, 1) * (1 - Math.abs(u) * 0.35);
    const [px, , pw] = at(h);
    const [bx, , bw] = at(0);
    const wid = rng.range(1.2, 3.2) * sc;
    const x0 = bx + u * (bw / 2) * 0.96;
    const x1 = px + u * (pw / 2) * 0.9;
    const tip = x1 + rng.range(-0.6, 0.6) * sc;
    flames += `M ${P(x0 - wid, base + 1)} Q ${P(x0 - wid * 0.4, base - h * 0.5)} ${P(tip, base - h)} Q ${P(x0 + wid * 0.4, base - h * 0.5)} ${P(x0 + wid, base + 1)} Z `;
  }
  const lowest = line.filter((q) => base - q[1] < foot * 0.2);
  if (lowest.length > 1)
    out.add(
      layer + 2,
      '#3a3330',
      ribbon(lowest, normals.slice(0, lowest.length), -1.02, 1.02) + flames,
    );
  else out.add(layer + 2, '#3a3330', flames);
  let cracks = '';
  for (let i = 0; i < 16; i++) {
    const u = rng.range(-0.9, 0.9);
    const h0 = rng.range(0, foot * 0.7);
    const [px, , pw] = at(h0);
    const h = rng.range(2.5, foot * 0.5);
    const [cx, cy] = [px + u * (pw / 2), base - h0];
    const [mx, my] = [cx + rng.range(-0.6, 0.6) * sc, cy - h * 0.5];
    cracks += `M ${P(cx, cy)} L ${P(mx, my)} L ${P(mx + rng.range(-0.6, 0.6) * sc, my - h * 0.5)} `;
  }
  out.line(layer + 3, '#7a706a', n(0.5 * sc), cracks, 0.8);
}

/** The dark eyes on a birch trunk, where a limb once left it. */
function birchScars(scars, sc, layer, out) {
  let eyes = '';
  let brows = '';
  for (const { x, y, w } of scars) {
    const half = w / 2;
    const ew = Math.max(1.6 * sc, Math.min(4.6 * sc, half * 0.9));
    const eh = Math.max(0.7 * sc, Math.min(1.9 * sc, half * 0.28));
    eyes += `M ${P(x - ew, y + 0.5 * sc)} Q ${P(x, y - eh * 2.2)} ${P(x + ew, y + 0.5 * sc)} Q ${P(x, y + eh * 1.9)} ${P(x - ew, y + 0.5 * sc)} Z `;
    brows += `M ${P(x - ew * 1.1, y + 2.6 * sc)} Q ${P(x, y + eh + 3.6 * sc)} ${P(x + ew * 1.1, y + 2.6 * sc)} `;
  }
  out.add(layer, '#2b2625', eyes, 0.9);
  out.line(layer, '#2b2625', n(0.55 * sc), brows, 0.5);
}

/** Snow lies on top of the wood that runs nearly level, in broken patches; steep wood holds none. */
function snowOn(line, base, sc, cover, layer, out, rng) {
  for (let i = 1; i < line.length; i++) {
    const [ax, ay, aw] = line[i - 1];
    const [bx, by, bw] = line[i];
    const level = Math.abs(bx - ax) / (Math.hypot(bx - ax, by - ay) || 1);
    const pick = rng.next();
    if (level < 0.62 || pick > cover * 0.85 || by > base - 24 * sc) continue;
    const width = Math.max(1, Math.round(Math.min(3.2 * sc, (aw + bw) * 0.16) * 2) / 2);
    const d = `M ${P(ax, ay - aw * 0.42)} L ${P(bx, by - bw * 0.42)} `;
    out.line(layer, pick < 0.3 ? '#dfe6ee' : '#f3f6f9', width, d);
  }
}
