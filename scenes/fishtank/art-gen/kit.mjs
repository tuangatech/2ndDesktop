// Drawing kit of the reef art generator (see gen-reef-art.mjs): seeded random numbers, colour mixing and the shapes
// that are shared by the pieces. Everything here is original SVG made by code; nothing is downloaded.

let uid = 0;
export const id = (p = 'i') => `${p}${++uid}`;

export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, range: (a1, b1) => a1 + (b1 - a1) * next() };
}

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const toHex = (v) =>
  '#' +
  v
    .map((n) =>
      Math.round(Math.max(0, Math.min(255, n)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
export const mix = (a, b, t) => {
  const x = hex(a);
  const y = hex(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
};
export const lighter = (c, t = 0.3) => mix(c, '#ffffff', t);
export const darker = (c, t = 0.3) => mix(c, '#06203a', t);

export const WATER = '#1c7ba0';
const f = (c) => c;

const f1 = (n) => Math.round(n * 10) / 10;

/* ------------------------------------------------------------ corals */

function growBranch(x, y, ang, len, w, depth, r, out) {
  const x2 = x + Math.sin(ang) * len;
  const y2 = y - Math.cos(ang) * len;
  const bx = (x + x2) / 2 + (r.next() - 0.5) * len * 0.3;
  const by = (y + y2) / 2;
  out.segs.push(`M${f1(x)} ${f1(y)}Q${f1(bx)} ${f1(by)} ${f1(x2)} ${f1(y2)}`);
  out.widths.push(w);
  if (depth <= 0) {
    out.tips.push([x2, y2, w]);
    return;
  }
  const n = r.next() < 0.3 ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const a = ang + (i - (n - 1) / 2) * (0.5 + r.next() * 0.35) + (r.next() - 0.5) * 0.25;
    growBranch(x2, y2, a, len * (0.7 + r.next() * 0.14), w * 0.74, depth - 1, r, out);
  }
}

export function staghorn(x, y, s, c, seed, d = 1) {
  const r = rng(seed);
  const col = f(c, d);
  const out = { segs: [], widths: [], tips: [] };
  const trunks = 3;
  for (let i = 0; i < trunks; i++) {
    growBranch(
      x + (i - 1) * s * 0.12,
      y,
      (i - 1) * 0.42 + (r.next() - 0.5) * 0.2,
      s * 0.3,
      s * 0.085,
      4,
      r,
      out,
    );
  }
  const paths = out.segs
    .map((p, i) => `<path d="${p}" stroke-width="${f1(out.widths[i])}"/>`)
    .join('');
  const hi = out.segs
    .map(
      (p, i) =>
        `<path d="${p}" stroke-width="${f1(out.widths[i] * 0.32)}" transform="translate(${f1(-out.widths[i] * 0.18)} ${f1(-out.widths[i] * 0.12)})"/>`,
    )
    .join('');
  const tips = out.tips
    .map(
      ([tx, ty, w]) =>
        `<circle cx="${f1(tx)}" cy="${f1(ty)}" r="${f1(w * 0.75)}" fill="${lighter(col, 0.55)}"/>`,
    )
    .join('');
  return `<g fill="none" stroke-linecap="round"><g stroke="${darker(col, 0.25)}" transform="translate(${f1(s * 0.012)} ${f1(s * 0.012)})">${paths}</g><g stroke="${col}">${paths}</g><g stroke="${lighter(col, 0.45)}" opacity=".6">${hi}</g></g>${tips}`;
}

const P = (x, y) => `${f1(x)} ${f1(y)}`;

/** A closed smooth path through points (Catmull-Rom as cubic Beziers). */
export function smoothClosed(pts) {
  const n = pts.length;
  let d = `M${P(...pts[0])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${P(...c1)} ${P(...c2)} ${P(...p2)}`;
  }
  return d + 'Z';
}

/** Points of a quadratic curve. */
export const quad = (a, c, b, n = 10) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    return [
      u * u * a[0] + 2 * u * t * c[0] + t * t * b[0],
      u * u * a[1] + 2 * u * t * c[1] + t * t * b[1],
    ];
  });

/** A tapered filled stroke along sampled points, width w0 at the start and w1 at the end. */
export function taper(pts, w0, w1) {
  const L = [];
  const R = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const w = (w0 + (w1 - w0) * (i / (pts.length - 1))) / 2;
    L.push([p[0] - dy * w, p[1] + dx * w]);
    R.push([p[0] + dy * w, p[1] - dx * w]);
  });
  return `M${L.map((p) => P(...p)).join('L')}L${R.reverse()
    .map((p) => P(...p))
    .join('L')}Z`;
}

/* ------------------------------------------------------------------ sea fan (gorgonian lattice) */

export function seaFan2(x, y, s, base, seed) {
  const r = rng(seed);
  const segs = []; // {a:[x,y], c:[x,y], b:[x,y], w, depth}
  const nodes = []; // per depth, the end points, for the cross mesh
  const grow = (px, py, ang, len, w, depth, maxDepth) => {
    const ex = px + Math.sin(ang) * len;
    const ey = py - Math.cos(ang) * len;
    const bend = (r.next() - 0.5) * len * 0.35;
    const cx = (px + ex) / 2 + Math.cos(ang) * bend;
    const cy = (py + ey) / 2 + Math.sin(ang) * bend;
    segs.push({ a: [px, py], c: [cx, cy], b: [ex, ey], w, depth });
    (nodes[depth] ||= []).push({ x: ex, y: ey, ang });
    if (depth >= maxDepth) return;
    const kids = depth < 1 ? 4 : depth < 3 ? 3 : 2;
    for (let i = 0; i < kids; i++) {
      const spread = depth < 1 ? 0.62 : depth < 3 ? 0.5 : 0.42;
      const a2 = ang + (i - (kids - 1) / 2) * spread + (r.next() - 0.5) * 0.14;
      // keep the fan flat: the angle stays inside about +-1.15 rad
      const a3 = Math.max(-1.15, Math.min(1.15, a2));
      grow(
        ex,
        ey,
        a3,
        len * (depth < 2 ? 1.5 : 0.84 + r.next() * 0.1),
        w * 0.68,
        depth + 1,
        maxDepth,
      );
    }
  };
  grow(x, y, 0, s * 0.09, s * 0.04, 0, 6);
  const col = base;
  const dark = darker(col, 0.35);
  const lite = lighter(col, 0.45);
  // the veil: fine lines between neighbours of each depth (the mesh of a real fan)
  let mesh = '';
  nodes.forEach((list, depth) => {
    if (depth < 3) return;
    const sorted = [...list].sort((p, q) => p.ang - q.ang);
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      if (Math.hypot(a.x - b.x, a.y - b.y) > s * 0.2) continue;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 - s * 0.012;
      mesh += `<path d="M${P(a.x, a.y)}Q${P(mx, my)} ${P(b.x, b.y)}"/>`;
    }
  });
  const sw = (w) => f1(Math.max(0.7, w));
  const branchPaths = (extra, scale) =>
    segs
      .map(
        (g) =>
          `<path d="M${P(...g.a)}Q${P(...g.c)} ${P(...g.b)}" stroke-width="${sw(g.w * scale)}"${extra}/>`,
      )
      .join('');
  // polyps as tiny dots along the thin branches
  let dots = '';
  segs.forEach((g) => {
    if (g.depth < 4) return;
    const n = 3;
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1);
      const u = 1 - t;
      const px = u * u * g.a[0] + 2 * u * t * g.c[0] + t * t * g.b[0];
      const py = u * u * g.a[1] + 2 * u * t * g.c[1] + t * t * g.b[1];
      dots += `<circle cx="${f1(px)}" cy="${f1(py)}" r="${f1(Math.max(0.9, s * 0.0055))}"/>`;
    }
  });
  const glow = id('fg');
  return `<defs><radialGradient id="${glow}" cx=".5" cy="1" r="1"><stop offset="0" stop-color="${col}" stop-opacity=".16"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient></defs>
<ellipse cx="${x}" cy="${f1(y - s * 0.55)}" rx="${f1(s * 0.85)}" ry="${f1(s * 0.62)}" fill="url(#${glow})" style="filter:blur(${f1(s * 0.04)}px)"/>
<g fill="none" stroke-linecap="round"><g stroke="${dark}" opacity=".55" stroke-width="${f1(Math.max(0.6, s * 0.0045))}">${mesh}</g><g stroke="${col}" opacity=".7" stroke-width="${f1(Math.max(0.7, s * 0.005))}" transform="translate(0 -1)">${mesh}</g>
<g stroke="${dark}" transform="translate(${f1(s * 0.008)} ${f1(s * 0.008)})">${branchPaths('', 1)}</g>
<g stroke="${col}">${branchPaths('', 1)}</g>
<g stroke="${lite}" opacity=".55">${branchPaths('', 0.35)}</g></g>
<g fill="${lite}" opacity=".85">${dots}</g>
<path d="M${P(x - s * 0.05, y + s * 0.02)}L${P(x - s * 0.03, y - s * 0.1)}L${P(x + s * 0.03, y - s * 0.1)}L${P(x + s * 0.06, y + s * 0.02)}Z" fill="${dark}"/>
<ellipse cx="${x}" cy="${f1(y + s * 0.015)}" rx="${f1(s * 0.11)}" ry="${f1(s * 0.03)}" fill="${darker(base, 0.55)}"/>`;
}

/* ------------------------------------------------------------------ detailed rock */

export function rock3(x, y, w, h, base, seed) {
  const r = rng(seed);
  const fid = id('rf');
  const gid = id('rg');
  const clip = id('rc');
  // outline: lumpy dome with a flat, slightly curved foot
  const pts = [];
  const N = 22;
  for (let i = 0; i <= N; i++) {
    const a = Math.PI + (i / N) * Math.PI;
    const k = 0.86 + r.next() * 0.2 + 0.08 * Math.sin(a * 3 + seed);
    pts.push([
      x + Math.cos(a) * w * k,
      y + Math.sin(a) * h * k * (0.55 + 0.45 * Math.abs(Math.sin(a))),
    ]);
  }
  pts[0][1] = y;
  pts[N][1] = y;
  pts.push([x + w * 0.6, y + h * 0.05]);
  pts.push([x, y + h * 0.07]);
  pts.push([x - w * 0.6, y + h * 0.05]);
  const shape = smoothClosed(pts);
  const f = 2.6 / w;
  // cracks and strata
  let cracks = '';
  for (let i = 0; i < 4; i++) {
    let cx = x + (r.next() * 2 - 1) * w * 0.6;
    let cy = y - h * (0.55 + r.next() * 0.3);
    let d = `M${P(cx, cy)}`;
    for (let k = 0; k < 6; k++) {
      cx += (r.next() - 0.5) * w * 0.12;
      cy += h * (0.08 + r.next() * 0.08);
      d += `L${P(cx, cy)}`;
    }
    cracks += `<path d="${d}"/>`;
  }
  let algae = '';
  for (let i = 0; i < 9; i++) {
    const ax = x + (r.next() * 2 - 1) * w * 0.8;
    const ay = y - r.next() * h * 0.8;
    const pink = r.next() < 0.55;
    algae += `<ellipse cx="${f1(ax)}" cy="${f1(ay)}" rx="${f1(w * (0.04 + r.next() * 0.1))}" ry="${f1(h * (0.02 + r.next() * 0.05))}" fill="${pink ? '#b98aa0' : '#6f8a5c'}" opacity="${f1(0.22 + r.next() * 0.2)}"/>`;
  }
  let barn = '';
  for (let c = 0; c < 4; c++) {
    const bx = x + (r.next() * 2 - 1) * w * 0.7;
    const by = y - r.next() * h * 0.6;
    for (let i = 0; i < 7; i++) {
      const px = bx + (r.next() - 0.5) * w * 0.12;
      const py = by + (r.next() - 0.5) * h * 0.1;
      const rr = Math.max(1.4, w * (0.008 + r.next() * 0.01));
      barn += `<circle cx="${f1(px)}" cy="${f1(py)}" r="${f1(rr)}" fill="#cfc8bc" opacity=".75"/><circle cx="${f1(px)}" cy="${f1(py)}" r="${f1(rr * 0.45)}" fill="#3a3640" opacity=".8"/>`;
    }
  }
  return `<defs>
<filter id="${fid}" filterUnits="userSpaceOnUse" x="${f1(x - w * 1.2)}" y="${f1(y - h * 1.2)}" width="${f1(w * 2.4)}" height="${f1(h * 1.5)}" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency="${(f * 2.4).toFixed(4)}" numOctaves="4" seed="${seed}" result="n1"/>
<feColorMatrix in="n1" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="a1"/>
<feTurbulence type="fractalNoise" baseFrequency="${(f * 0.35).toFixed(4)} ${(f * 2.6).toFixed(4)}" numOctaves="2" seed="${seed + 5}" result="n2"/>
<feColorMatrix in="n2" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="a2"/>
<feComposite in="a1" in2="a2" operator="arithmetic" k1="0" k2="0.55" k3="0.45" k4="0" result="height"/>
<feGaussianBlur in="height" stdDeviation="0.6" result="soft"/>
<feDiffuseLighting in="soft" surfaceScale="15" diffuseConstant="1.3" lighting-color="#ffffff" result="lit"><feDistantLight azimuth="235" elevation="50"/></feDiffuseLighting>
<feFlood flood-color="${base}" result="col"/>
<feBlend in="lit" in2="col" mode="multiply" result="shaded"/>
<feComposite in="shaded" in2="SourceAlpha" operator="in"/>
</filter>
<linearGradient id="${gid}" x1=".15" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".26"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset=".8" stop-color="#06203a" stop-opacity=".18"/><stop offset="1" stop-color="#06203a" stop-opacity=".4"/></linearGradient>
<clipPath id="${clip}"><path d="${shape}"/></clipPath></defs>
<ellipse cx="${x}" cy="${f1(y + h * 0.05)}" rx="${f1(w * 1.08)}" ry="${f1(h * 0.1)}" fill="#04263c" opacity=".3"/>
<path d="${shape}" fill="#fff" filter="url(#${fid})"/>
<g clip-path="url(#${clip})"><g style="filter:blur(${f1(Math.max(1.5, w * 0.02))}px)">${algae}</g>
<g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#1c1a24" stroke-width="${f1(Math.max(1.2, w * 0.01))}" opacity=".55">${cracks}</g><g stroke="#fff" stroke-width=".8" opacity=".2" transform="translate(1.4 0)">${cracks}</g></g>${barn}
<path d="${shape}" fill="url(#${gid})"/></g>
<path d="${shape}" fill="none" stroke="#06203a" stroke-opacity=".3" stroke-width="1.2"/>`;
}

/* ------------------------------------------------------------------ green weeds */

/** A clump of long ribbon blades (eelgrass / kelp-like). */
export function weedBlades(x, y, s, base, seed) {
  const r = rng(seed);
  const n = 9;
  let out = `<ellipse cx="${x}" cy="${f1(y + s * 0.02)}" rx="${f1(s * 0.2)}" ry="${f1(s * 0.025)}" fill="#04263c" opacity=".25"/>`;
  const blades = [];
  for (let i = 0; i < n; i++) {
    blades.push({
      bx: x + (i - (n - 1) / 2) * s * 0.035 + (r.next() - 0.5) * s * 0.03,
      h: s * (0.55 + r.next() * 0.55),
      lean: (r.next() - 0.5) * s * 0.5,
      ph: r.next() * 6,
      wob: s * (0.02 + r.next() * 0.05),
      w: s * (0.035 + r.next() * 0.02),
    });
  }
  blades.sort((a, b) => Math.abs(b.lean) - Math.abs(a.lean));
  for (const b of blades) {
    const pts = [];
    const N = 16;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      pts.push([
        b.bx + b.lean * Math.pow(t, 1.5) + Math.sin(t * 4.2 + b.ph) * b.wob * t,
        y - b.h * t,
      ]);
    }
    const gid = id('wb');
    const dark = darker(base, 0.35);
    out += `<defs><linearGradient id="${gid}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${dark}"/><stop offset=".45" stop-color="${base}"/><stop offset="1" stop-color="${lighter(base, 0.35)}"/></linearGradient></defs>`;
    out += `<path d="${taper(pts, b.w, b.w * 0.12)}" fill="url(#${gid})"/>`;
    out += `<path d="M${pts.map((p) => P(...p)).join('L')}" fill="none" stroke="${lighter(base, 0.45)}" stroke-width="${f1(Math.max(0.6, b.w * 0.12))}" opacity=".5" stroke-linecap="round"/>`;
    out += `<path d="M${pts
      .slice(2)
      .map((p) => P(p[0] - b.w * 0.3, p[1]))
      .join(
        'L',
      )}" fill="none" stroke="${darker(base, 0.4)}" stroke-width="${f1(Math.max(0.5, b.w * 0.07))}" opacity=".25"/>`;
  }
  return out;
}

/** A feathery plume weed: a curved stem with short side branchlets. */
export function weedPlume(x, y, s, base, seed) {
  const r = rng(seed);
  let out = '';
  const stems = 3;
  for (let k = 0; k < stems; k++) {
    const sx = x + (k - 1) * s * 0.1;
    const h = s * (0.65 + r.next() * 0.35);
    const lean = (r.next() - 0.5) * s * 0.35;
    const pts = quad([sx, y], [sx + lean * 0.2, y - h * 0.55], [sx + lean, y - h], 14);
    out += `<path d="${taper(pts, s * 0.025, s * 0.008)}" fill="${darker(base, 0.25)}"/>`;
    for (let i = 2; i < pts.length - 1; i++) {
      const t = i / pts.length;
      const len = s * 0.17 * (1 - t * 0.7);
      for (const sg of [-1, 1]) {
        const a = pts[i];
        const b = [a[0] + sg * len, a[1] - len * 0.35 + (r.next() - 0.5) * 4];
        const c = [a[0] + sg * len * 0.5, a[1] - len * 0.4];
        const bp = quad(a, c, b, 5);
        out += `<path d="${taper(bp, s * 0.02, s * 0.004)}" fill="${i % 2 ? base : lighter(base, 0.2)}"/>`;
      }
    }
  }
  return out;
}

/** Starts the id counter again, so every piece gets the same ids on every run. */
export const resetIds = () => {
  uid = 0;
};
