// The wood of a birch (scenes/farmhouse/DESIGN.md table 4.2), grown the way the real tree grows rather than into a
// crown's shape: a tall, slightly bent trunk (or a clump of them), side limbs that leave it high up, rise and then arch
// over, and fine twigs that hang from them. Two kinds, `silver` (one leader, long hanging twigs) and `clump` (three
// stems from one root, rising limbs, a fuller crown), each a little different on every tree because the numbers
// come from the tree's seed. Pure: gives `grow` (treeWood.js) the same things the other species give it: limbs as
// lines of [x, y, width], fine twigs, the places leaves can be, and the trunk's scars. Units of a tree of scale 1.
//
// Everything below is drawn in a unit of its own, 1/K of a unit of the yard, and scaled at the end.
const K = 0.44;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const unit2 = (x, y) => {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
};
const turn = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

/** One limb or twig, grown step by step: it bends a little and, the more so towards its end, falls under its weight. */
function limb(out, rng, shape, from, depth, g) {
  const { x, y, hx, hy, len, w0 } = from;
  const step = depth >= 3 ? 3 : depth === 2 ? 4 : 5;
  const count = Math.max(3, Math.round(len / step));
  const pts = [{ x, y, w: w0, dx: hx, dy: hy }];
  const along = [];
  let [cx, cy] = [x, y];
  let [dx, dy] = unit2(hx, hy);
  const wobble = depth === 1 ? 0.07 : 0.11;
  for (let i = 1; i <= count; i++) {
    const s = i / count;
    [dx, dy] = turn(dx, dy, rng.range(-wobble, wobble));
    dy += g * 0.075 * s ** 1.3 * (depth >= 2 ? 1.5 : 1);
    [dx, dy] = unit2(dx, dy);
    cx += dx * step;
    cy += dy * step;
    const p = { x: cx, y: cy, w: Math.max(0.5, w0 * (1 - s * 0.88) ** 1.05 + 0.35), dx, dy };
    pts.push(p);
    along.push({ s, ...p });
  }
  const piece = { pts, depth, z: from.z };
  out.push(piece);
  if (depth >= 2) return;
  let side = rng.next() < 0.5 ? 1 : -1;
  let gap = 0;
  const spacing = [shape.d1, shape.d2, shape.d3][depth];
  for (const k of along) {
    gap += step;
    if (k.s < (depth === 0 ? 0.16 : 0.1) || gap < spacing * rng.range(0.8, 1.25)) continue;
    gap = 0;
    side = -side;
    const spread =
      depth === 0 ? rng.range(0.5, 1.05) : depth === 1 ? rng.range(0.55, 1.1) : rng.range(0.5, 1);
    let [ch, cv] = turn(k.dx, k.dy, side * spread);
    cv -= depth === 0 ? shape.up : 0.05;
    [ch, cv] = unit2(ch, cv);
    const size =
      depth === 0
        ? rng.range(28, 96) * (1 - k.s * 0.6) * shape.d1len
        : depth === 1
          ? rng.range(14, 56) * (1 - k.s * 0.45)
          : rng.range(7, 18);
    limb(
      out,
      rng,
      shape,
      {
        x: k.x,
        y: k.y,
        hx: ch,
        hy: cv,
        len: size,
        w0: w0 * (depth === 0 ? 0.22 : 0.34),
        z: from.z,
      },
      depth + 1,
      g * (depth === 0 ? 1.1 : 1.4),
    );
  }
  // the end of a limb carries a few twigs of its own
  if (depth === 1) {
    const k = along[along.length - 1];
    for (const a of [-0.7, 0.2, 0.9]) {
      const [ch, cv] = turn(k.dx, k.dy, a + rng.range(-0.2, 0.2));
      limb(
        out,
        rng,
        shape,
        {
          x: k.x,
          y: k.y,
          hx: ch,
          hy: cv,
          len: rng.range(14, 36),
          w0: 1.4,
          z: from.z,
        },
        2,
        g * 1.5,
      );
    }
  }
}

/** Every other point of a fine piece of wood (its ends kept): at its size nothing shows of the rest. */
const thin = (pts) => pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1);

/** The shade of a piece of wood by its width: white-grey on a thick limb, brown, then nearly black on a twig. */
const toneOf = (w) => Math.round(clamp((w - 1.6) / 7, 0, 1) * 7) / 7;

/**
 * A birch of the kind `sp.shape` describes, from the seed in `rng`.
 * @returns {{lines: object[], twigs: object[], sites: object[], scars: object[], perch: number[]}}
 */
export function birchWood(sp, rng) {
  const shape = sp.shape;
  const flip = rng.next() < 0.5 ? -1 : 1;
  const tall = rng.range(0.94, 1.05);
  const bend = rng.range(0.7, 1.25);
  const pieces = [];
  const scars = [];
  const trunks = [];
  shape.trunks.forEach((t) => {
    const N = 72;
    const H = t.H * tall;
    const pts = [];
    const phase = t.phase + rng.range(-0.6, 0.6);
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const sway = t.sway * bend * Math.sin(u * Math.PI * 1.7 + phase) * Math.min(1, u * 2.2);
      const x = t.bx + t.lean * bend * u ** 1.4 + sway + 3 * Math.sin(u * 9 + phase * 2) * u;
      pts.push({ x: x * flip, y: -H * u, w: t.w0 * (1 - u) ** 0.62 * (1 - 0.55 * u) + t.w1, u });
    }
    trunks.push(pts);
    // the limbs along the trunk
    for (let k = 0; k < t.branches; k++) {
      const u = t.t0 + (0.97 - t.t0) * ((k + rng.range(0.1, 0.9)) / t.branches);
      const side = k % 2 ? 1 : -1;
      if (rng.next() < shape.skip) continue;
      const i = Math.min(N, Math.round(u * N));
      const p = pts[i];
      const q = pts[Math.max(0, i - 1)];
      const [tx, ty] = unit2(p.x - q.x, p.y - q.y);
      const reach = clamp(Math.sin((Math.PI * (u - 0.2)) / 0.82), 0.12, 1) ** 0.8;
      const angle = shape.angLow + (shape.angHigh - shape.angLow) * u + rng.range(-0.12, 0.12);
      const world = side * flip;
      const [hx, hy] = turn(tx, ty, world * angle);
      const len =
        (shape.len0 + shape.len1 * reach) *
        rng.range(0.8, 1.2) *
        (t.crown ?? 1) *
        shape.sideLen[side > 0 ? 1 : 0];
      const w = clamp(p.w * 0.46, 3.5, 11);
      limb(
        pieces,
        rng,
        shape,
        {
          x: p.x - ty * (p.w / 2) * world * 0.55,
          y: p.y + tx * (p.w / 2) * world * 0.55,
          hx,
          hy,
          len,
          w0: w,
          z: rng.next() < 0.3 ? -1 : 1,
        },
        0,
        shape.g,
      );
      scars.push({ x: p.x * K, y: p.y * K, w: p.w * K });
    }
  });

  const at = ([x, y]) => [x * K, y * K];
  const lines = trunks.map((pts) => ({
    line: pts.map((p) => [p.x * K, p.y * K, p.w * K]),
    z: 1,
    root: true,
  }));
  const twigs = [];
  const sites = [];
  for (const { pts, depth, z } of pieces) {
    if (depth === 0) {
      // a thick limb is painted in chunks, pale where it leaves the trunk and darker as it thins
      let start = 0;
      for (let i = 1; i <= pts.length; i++) {
        if (i < pts.length && toneOf(pts[i].w) === toneOf(pts[start].w)) continue;
        const chunk = pts.slice(Math.max(0, start - 1), Math.min(pts.length, i + 1));
        if (chunk.length >= 2)
          lines.push({
            line: chunk.map((p) => [p.x * K, p.y * K, p.w * K]),
            z,
            root: false,
            tone: toneOf(pts[start].w),
          });
        start = i;
      }
    } else if (depth === 1) {
      lines.push({
        line: thin(pts).map((p) => [p.x * K, p.y * K, p.w * K]),
        z,
        root: false,
        tone: 0.1,
      });
    } else {
      const mean = pts.reduce((s, p) => s + p.w, 0) / pts.length;
      const last = pts[pts.length - 1];
      const prev = pts[Math.max(0, pts.length - 3)];
      twigs.push({
        pts: thin(pts).map((p) => at([p.x, p.y])),
        z,
        order: depth === 2 ? 1 : 2,
        w: clamp(mean * K * 1.1, 0.34, 0.8),
        a: Math.atan2(last.y - prev.y, last.x - prev.x),
      });
    }
    // places for leaves: along the twigs, which hang
    if (depth >= 1) {
      const every = depth === 1 ? 3 : 2;
      for (let i = pts.length - 1; i > 0; i -= every) {
        if (pts[i].w > 3.4) continue;
        sites.push({ p: at([pts[i].x, pts[i].y]), z, a: Math.PI / 2 });
      }
    }
  }
  // the owl's limb: the lowest of the limbs near the trunk that runs nearly level, at a third of its length
  let perch = null;
  for (const { pts, depth } of pieces) {
    if (depth !== 0 || pts.length < 12) continue;
    const j = Math.floor(pts.length / 3);
    const slope = Math.abs(pts[j].y - pts[0].y) / (Math.abs(pts[j].x - pts[0].x) + 1);
    if (slope < 0.7 && pts[0].y < -150 && pts[0].y > -380 && (!perch || pts[j].y > perch[1]))
      perch = [pts[j].x, pts[j].y - 1.5];
  }
  perch ??= [trunks[0][40].x + 14, trunks[0][40].y];
  return { lines, twigs, sites, scars, perch: at(perch) };
}
