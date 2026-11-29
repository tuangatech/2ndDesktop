// The people of the sidewalk (pure): a walker, a dog and a stroller, each a list of drawing operations (draw.js), and the
// three groups of the concept (a young couple and an old woman with a Golden Retriever walking from left to right, young
// parents with a stroller walking from right to left). The figures are flat, soft and faceless, about 175 units tall
// (a door is 214): a body is drawn as it would walk, from a phase of the stride, so a later scene can step the phase
// with the clock and walk them. Everything is built facing right in its own space (feet at 0, 0, y up is negative) and
// mapped to the sidewalk with a direction (1 right, -1 left) and a scale.
import { darker } from './colour.js';
import { ball, ellipse, line, shadow } from './draw.js';

/** Two-bone reach: where the joint (knee, elbow) is when the root at (sx, sy) reaches for (tx, ty). */
function reach(sx, sy, tx, ty, l1, l2, bend) {
  const dx = tx - sx;
  const dy = ty - sy;
  const d = Math.hypot(dx, dy) || 1e-6;
  const dc = Math.min(l1 + l2 - 0.01, Math.max(Math.abs(l1 - l2) + 0.01, d));
  const ux = dx / d;
  const uy = dy / d;
  const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  return {
    joint: [sx + ux * a - uy * h * bend, sy + uy * a + ux * h * bend],
    end: [sx + ux * dc, sy + uy * dc],
  };
}

/**
 * One walker.
 * @param {object} o
 * @param {number} o.x  where the feet are (design units)
 * @param {number} o.y  the ground line of the feet
 * @param {1|-1} [o.dir]  the way the person faces
 * @param {number} [o.s]  scale (1 is 175 units tall)
 * @param {number} [o.phase]  0 to 1, the stride
 * @param {'short'|'long'|'dress'} [o.coat]
 * @param {{x: number, y: number}} [o.nearHand]  a point the near hand holds (design units)
 * @param {{x: number, y: number}} [o.farHand]
 * @returns {{ops: object[], nearHand: {x: number, y: number}}}
 */
export function person(o) {
  const {
    x,
    y,
    dir = 1,
    s = 1,
    phase = 0,
    skin = '#efcaa5',
    hair = '#4a3426',
    hairStyle = 'short',
    top = '#5b6b7a',
    bottom = '#3e4452',
    legColour = bottom,
    shoes = '#3a2f2a',
    coat = 'short',
    scarf = null,
    hat = null,
    bag = null,
    lean = 0,
    stride = 22,
    nearHand = null,
    farHand = null,
  } = o;
  const M = (lx, ly) => [x + dir * lx * s, y + ly * s];
  const toLocal = (p) => [(p.x - x) / (dir * s), (p.y - y) / s];
  /** A rounded box from its left-top corner in the person's space: mirrored with the direction. */
  const box = (lx, ly, w, h, fill, rx = 0) => {
    const [px, py] = M(dir > 0 ? lx : lx + w, ly);
    return { t: 'rect', x: round(px), y: round(py), w: round(w * s), h: round(h * s), fill, rx };
  };
  const ops = [];
  const th = phase * Math.PI * 2;
  const hip = [0, -86];
  const shoulder = [lean, -136];

  // The stride: a foot goes forward and lifts, the other comes back.
  const foot = (a) => [stride * Math.sin(a), -Math.max(0, Math.cos(a)) * 9];
  const leg = (a, colour) => {
    const f = foot(a);
    const k = reach(hip[0], hip[1], f[0], f[1], 46, 46, -1);
    ops.push(line([M(...hip), M(...k.joint), M(...k.end)], colour, 14 * s));
    ops.push(ellipse(...M(k.end[0] + 6, k.end[1] - 3), 11 * s, 5.2 * s, shoes));
  };
  const arm = (a, colour, target) => {
    const t = target
      ? toLocal(target)
      : [-0.55 * stride * Math.sin(a) + lean, shoulder[1] + 56 - Math.abs(Math.sin(a)) * 3];
    const r = reach(shoulder[0], shoulder[1], t[0], t[1], 30, 28, 1);
    ops.push(line([M(...shoulder), M(...r.joint), M(...r.end)], colour, 10.5 * s));
    ops.push(ball(...M(...r.end), 4.6 * s, skin));
    return M(...r.end);
  };

  ops.push(shadow(x, y + 1, 30 * s, 5 * s, 0.2));
  arm(th, darker(top, 0.18), farHand);
  leg(th + Math.PI, darker(legColour, 0.2));
  leg(th, legColour);

  // The torso and its coat.
  const hem = coat === 'long' ? -48 : coat === 'dress' ? -56 : -72;
  const flare = coat === 'long' ? 24 : coat === 'dress' ? 27 : 21;
  const [sl, sr] = [shoulder[0] - 17, shoulder[0] + 17];
  const body =
    coat === 'dress'
      ? `M${sl} -132 Q${sl} -141 ${sl + 7} -141 L${sr - 7} -141 Q${sr} -141 ${sr} -132 L${13} -104 Q${flare + 6} -78 ${flare} ${hem} Q0 ${hem + 4} ${-flare} ${hem} Q${-flare - 6} -78 ${-13} -104 Z`
      : `M${sl} -132 Q${sl} -141 ${sl + 7} -141 L${sr - 7} -141 Q${sr} -141 ${sr} -132 L${flare - 2} ${hem} Q0 ${hem + 4} ${-flare + 2} ${hem} Z`;
  ops.push({ t: 'path', d: mapPath(body, M), fill: top });
  ops.push(
    line([M(shoulder[0] + 1, -140), M(0, hem + 2)], darker(top, 0.3), 1.6 * s, { alpha: 0.4 }),
  );
  if (coat !== 'dress')
    ops.push(
      line([M(-15, -98), M(15, -98)], darker(top, 0.22), 3 * s, { alpha: 0.5, cap: 'butt' }),
    );
  if (bag) {
    ops.push(line([M(shoulder[0] - 10, -138), M(8, -92)], darker(bag, 0.2), 2.4 * s));
    ops.push(box(-6, -100, 20, 18, bag, 4));
  }

  const nearTarget = nearHand ?? null;
  const hand = arm(th + Math.PI, top, nearTarget);

  // The head.
  const hx = shoulder[0] + 3;
  const hy = -159;
  ops.push(box(hx - 4, -150, 8, 12, darker(skin, 0.12)));
  if (hairStyle === 'long' || hairStyle === 'bun' || hairStyle === 'short') {
    ops.push(ellipse(...M(hx - 2.5, hy - 2.5), 13.2 * s, 13 * s, hair));
  }
  if (hairStyle === 'long') {
    ops.push({
      t: 'path',
      d: mapPath(
        `M${hx - 13} ${hy - 2} Q${hx - 17} ${hy + 22} ${hx - 9} ${hy + 36} L${hx - 1} ${hy + 30} L${hx - 1} ${hy} Z`,
        M,
      ),
      fill: hair,
    });
  }
  ops.push(ellipse(...M(hx + 2.5, hy + 1.5), 10 * s, 12 * s, skin));
  // A fringe of hair over the forehead.
  ops.push(ellipse(...M(hx + 1, hy - 8.5), 11.6 * s, 5.8 * s, hair));
  if (hairStyle === 'bun') ops.push(ball(...M(hx - 11, hy - 11), 5.4 * s, hair));
  if (hat) {
    ops.push(ellipse(...M(hx - 0.5, hy - 7), 13 * s, 9.5 * s, hat));
    ops.push(box(hx - 13.5, hy - 4, 27, 5.4, darker(hat, 0.12), 2));
  }
  if (scarf) {
    ops.push(ellipse(...M(hx - 1, -143), 12 * s, 5.4 * s, scarf));
    ops.push({
      t: 'path',
      d: mapPath(`M${hx + 3} -142 L${hx + 10} -140 L${hx + 8} -112 L${hx + 1} -114 Z`, M),
      fill: darker(scarf, 0.12),
    });
  }
  return { ops, nearHand: { x: hand[0], y: hand[1] } };
}

const round = (v) => +v.toFixed(1);

/** Maps the points of a path text (M, L, Q with plain x y pairs) from the person's space to the picture. */
function mapPath(d, M) {
  return d.replace(/(-?[\d.]+)[ ,](-?[\d.]+)/g, (_, a, b) => {
    const [px, py] = M(+a, +b);
    return `${round(px)} ${round(py)}`;
  });
}

/**
 * A Golden Retriever walking, seen from the side.
 * @returns {{ops: object[], collar: {x: number, y: number}}}
 */
export function dog({ x, y, dir = 1, s = 1, phase = 0 }) {
  const M = (lx, ly) => [x + dir * lx * s, y + ly * s];
  const th = phase * Math.PI * 2;
  const FUR = '#d9a441';
  const FUR_DARK = '#b7802c';
  const FUR_LIGHT = '#ebc472';
  const ops = [shadow(x, y + 1, 52 * s, 6 * s, 0.22)];
  const leg = (bx, a, colour) => {
    const fx = bx + 15 * Math.sin(a);
    const fy = -Math.max(0, Math.cos(a)) * 6;
    const r = reach(bx, -34, fx, fy, 18, 18, -1);
    ops.push(line([M(bx, -34), M(...r.joint), M(...r.end)], colour, 9 * s));
    ops.push(ellipse(...M(r.end[0] + 3, r.end[1] - 2), 6.5 * s, 3.6 * s, darker(colour, 0.1)));
  };
  // The far legs, the feathered tail, the body, the near legs.
  leg(-24, th, FUR_DARK);
  leg(24, th + Math.PI, FUR_DARK);
  ops.push({
    t: 'path',
    d: mapPath('M-30 -52 Q-62 -50 -66 -78 Q-60 -66 -52 -64 Q-62 -90 -42 -66 Z', M),
    fill: FUR_LIGHT,
  });
  ops.push({ t: 'path', d: mapPath('M-30 -50 Q-56 -52 -60 -74 Q-48 -62 -36 -58 Z', M), fill: FUR });
  ops.push(ellipse(...M(0, -50), 38 * s, 20 * s, FUR));
  ops.push(ellipse(...M(-4, -44), 32 * s, 12 * s, FUR_LIGHT, { alpha: 0.45 }));
  ops.push(ellipse(...M(28, -48), 14 * s, 18 * s, FUR_LIGHT));
  leg(-24, th + Math.PI, FUR);
  leg(24, th, FUR);
  // The neck, the head, the snout and the soft ear.
  ops.push({
    t: 'path',
    d: mapPath('M24 -64 Q36 -80 44 -76 L50 -58 Q38 -44 26 -46 Z', M),
    fill: FUR,
  });
  ops.push(ellipse(...M(46, -70), 15 * s, 13 * s, FUR));
  ops.push(ellipse(...M(59, -65), 11 * s, 7.4 * s, FUR_LIGHT));
  ops.push(ball(...M(68, -68), 3.2 * s, '#4a3426'));
  ops.push(ball(...M(50, -74), 2 * s, '#4a3426'));
  ops.push({
    t: 'path',
    d: mapPath('M38 -76 Q30 -74 31 -58 Q34 -50 40 -58 Q43 -68 44 -76 Z', M),
    fill: FUR_DARK,
  });
  ops.push(line([M(30, -57), M(40, -54)], '#b8453a', 3.4 * s, { cap: 'butt' }));
  const c = M(37, -55);
  return { ops, collar: { x: c[0], y: c[1] } };
}

/**
 * A stroller, seen from the side, with a baby in a cream blanket under the hood.
 * @returns {{ops: object[], handle: {x: number, y: number}}}
 */
export function stroller({
  x,
  y,
  dir = 1,
  s = 1,
  colour = '#34455f',
  hood = '#7e8a99',
  phase = 0,
}) {
  const M = (lx, ly) => [x + dir * lx * s, y + ly * s];
  const ops = [shadow(x + dir * 6 * s, y + 1, 56 * s, 5 * s, 0.2)];
  const spin = phase * Math.PI * 2;
  const wheel = (lx, r) => {
    const c = M(lx, -r);
    ops.push(ball(c[0], c[1], r * s, '#2f2d2b'));
    ops.push(ball(c[0], c[1], r * 0.55 * s, '#8d8a85'));
    ops.push(
      line(
        [
          [c[0] + Math.cos(spin) * r * 0.5 * s, c[1] + Math.sin(spin) * r * 0.5 * s],
          [c[0] - Math.cos(spin) * r * 0.5 * s, c[1] - Math.sin(spin) * r * 0.5 * s],
        ],
        '#5b5853',
        1.6 * s,
      ),
    );
  };
  // The frame first, then the wheels over it, then the basket, the baby and the hood.
  ops.push(line([M(-34, -96), M(-26, -52), M(-18, -17)], '#5d6168', 3.6 * s));
  ops.push(line([M(-26, -52), M(34, -46), M(40, -14)], '#5d6168', 3.6 * s));
  wheel(-20, 17);
  wheel(40, 12);
  ops.push({
    t: 'path',
    d: mapPath('M-24 -50 Q-26 -80 -16 -84 L38 -80 Q48 -66 42 -48 Q10 -40 -24 -50 Z', M),
    fill: colour,
  });
  ops.push({
    t: 'path',
    d: mapPath('M-22 -78 Q-6 -92 14 -88 L36 -80 Q10 -78 -22 -78 Z', M),
    fill: '#efe4cf',
  });
  ops.push(ball(...M(28, -88), 8 * s, '#efcaa5'));
  ops.push({
    t: 'path',
    d: mapPath('M-24 -64 Q-12 -112 28 -96 L26 -78 Q4 -90 -24 -64 Z', M),
    fill: hood,
  });
  ops.push(line([M(-24, -64), M(28, -96)], darker(hood, 0.2), 1.6 * s, { alpha: 0.5 }));
  ops.push(line([M(-40, -96), M(-30, -96)], '#2f2d2b', 5.6 * s));
  return { ops, handle: { x: M(-35, -96)[0], y: M(-35, -96)[1] } };
}

/** A leash: a thin sagging line from a hand to a collar. */
function leash(a, b) {
  const mx = (a.x + b.x) / 2;
  const my = Math.max(a.y, b.y) + 12;
  return {
    t: 'path',
    d: `M${round(a.x)} ${round(a.y)} Q${round(mx)} ${round(my)} ${round(b.x)} ${round(b.y)}`,
    stroke: '#7a3a2c',
    width: 1.8,
    cap: 'round',
  };
}

// The colours of the walkers: autumn clothes, no pure colours.
const COUPLE = {
  woman: {
    top: '#b8582e',
    bottom: '#4f4a52',
    legColour: '#4f4a52',
    shoes: '#6e4a34',
    hair: '#6b3f26',
    hairStyle: 'long',
    coat: 'long',
    scarf: '#e0c68a',
    skin: '#efcaa5',
  },
  man: {
    top: '#42584c',
    bottom: '#4a5a72',
    shoes: '#3a2f2a',
    hair: '#3c2a20',
    hairStyle: 'short',
    coat: 'short',
    skin: '#e3b890',
  },
};
const GRANNY = {
  top: '#7a2f3b',
  bottom: '#4a4650',
  shoes: '#3a2f2a',
  hair: '#cfccc6',
  hairStyle: 'bun',
  coat: 'long',
  scarf: '#efe4cf',
  skin: '#ecc7a4',
  bag: '#8a6240',
  lean: 5,
  stride: 15,
};
const PARENTS = {
  dad: {
    top: '#6b6a3e',
    bottom: '#3c4a62',
    shoes: '#3a2f2a',
    hair: '#4a3426',
    hairStyle: 'short',
    coat: 'short',
    hat: '#8a4a32',
    skin: '#d9a982',
  },
  mum: {
    top: '#b9915e',
    bottom: '#3e3a3c',
    legColour: '#3e3a3c',
    shoes: '#5a3e2e',
    hair: '#2f2420',
    hairStyle: 'long',
    coat: 'long',
    scarf: '#e8dcc4',
    skin: '#e3b890',
    bag: '#5a3e2e',
  },
};

/**
 * The three groups of the concept, each as a named list of drawing operations.
 * @param {{far: number, near: number}} lane  the feet lines of the two lanes of the sidewalk (the groups stand between them)
 * @returns {{id: string, dir: 1|-1, x: number, ops: object[]}[]}
 */
export function walkers(lane) {
  const groups = [];
  const K = 1.2; // they walk nearer the viewer than the shop fronts, so they are drawn a little bigger

  // 1. A young couple, left to right, hand in hand: she a step ahead and in the near lane.
  {
    const meet = { x: 247, y: lane.far - 84 * K };
    const man = person({
      ...COUPLE.man,
      x: 225,
      y: lane.far,
      dir: 1,
      s: K,
      phase: 0.1,
      nearHand: meet,
    });
    const woman = person({
      ...COUPLE.woman,
      x: 266,
      y: lane.far + 22,
      dir: 1,
      s: 1.03 * K,
      phase: 0.62,
      nearHand: meet,
    });
    groups.push({ id: 'couple', dir: 1, x: 245, ops: [...man.ops, ...woman.ops] });
  }

  // 2. An old woman with her Golden Retriever on a leash, left to right.
  {
    const d = dog({ x: 1262, y: lane.far + 36, dir: 1, s: 1.06 * K, phase: 0.2 });
    const woman = person({
      ...GRANNY,
      x: 1150,
      y: lane.far + 10,
      dir: 1,
      s: 0.93 * K,
      phase: 0.35,
      nearHand: { x: 1194, y: lane.far - 56 },
    });
    groups.push({
      id: 'woman-and-dog',
      dir: 1,
      x: 1210,
      ops: [...woman.ops, leash(woman.nearHand, d.collar), ...d.ops],
    });
  }

  // 3. Young parents with a stroller, right to left: he pushes, she walks ahead of them.
  {
    const st = stroller({ x: 1760, y: lane.far + 14, dir: -1, s: K, phase: 0.1 });
    const dad = person({
      ...PARENTS.dad,
      x: st.handle.x + 40,
      y: lane.far + 14,
      dir: -1,
      s: K,
      phase: 0.55,
      nearHand: st.handle,
      farHand: st.handle,
    });
    const mum = person({
      ...PARENTS.mum,
      x: 1668,
      y: lane.far + 36,
      dir: -1,
      s: 1.05,
      phase: 0.05,
    });
    groups.push({
      id: 'parents-and-stroller',
      dir: -1,
      x: 1750,
      ops: [...mum.ops, ...st.ops, ...dad.ops],
    });
  }
  return groups;
}
