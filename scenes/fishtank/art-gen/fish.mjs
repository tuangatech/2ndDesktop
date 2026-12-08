// The clownfish and the blue tang of the reef (DEC-120), drawn by code in full colour: overlapping lit scales, translucent
// ray fins, a dark glossy eye. Each fish is two layers with the same canvas (the game bends both along one rope):
// `tail` (the tail and the fins that sit behind the body) and `body`. Fish face right; the head tip is the right edge.
import { darker, id, lighter, rng } from './kit.mjs';

const f1 = (n) => Math.round(n * 10) / 10;
const P = (x, y) => `${f1(x)} ${f1(y)}`;

/** Overlapping scales: small ellipses lit from the top left, free edge toward the tail. Draw inside a clip. */
function scaleCoat(x0, x1, y0, y1, sz, seed) {
  const r = rng(seed);
  const g = id('sc');
  let out = `<defs><radialGradient id="${g}" cx=".3" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".5" stop-color="#fff" stop-opacity=".03"/><stop offset=".85" stop-color="#021a2e" stop-opacity=".07"/><stop offset="1" stop-color="#021a2e" stop-opacity=".16"/></radialGradient></defs>`;
  let row = 0;
  for (let x = x1; x > x0 - sz; x -= sz * 0.62) {
    for (let y = y0 + (row % 2 ? sz * 0.5 : 0); y < y1 + sz; y += sz) {
      const jx = (r.next() - 0.5) * 0.8;
      const jy = (r.next() - 0.5) * 0.8;
      out += `<ellipse cx="${f1(x + jx)}" cy="${f1(y + jy)}" rx="${f1(sz * 0.62)}" ry="${f1(sz * 0.56)}" fill="url(#${g})"/>`;
    }
    row++;
  }
  return out;
}

const eye = (x, y, r, iris) => {
  const g = id('ey');
  return `<defs><radialGradient id="${g}" cx=".5" cy=".5" r=".5"><stop offset=".5" stop-color="#050404"/><stop offset=".68" stop-color="${iris}"/><stop offset=".9" stop-color="${darker(iris, 0.5)}"/><stop offset="1" stop-color="#1a0f08"/></radialGradient></defs><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${g})"/><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="${f1(r * 0.18)}"/><ellipse cx="${f1(x + r * 0.3)}" cy="${f1(y - r * 0.34)}" rx="${f1(r * 0.28)}" ry="${f1(r * 0.2)}" fill="#fff" opacity=".9"/>`;
};

const countershade = (clip, y0, y1, dark, light) => {
  const g = id('cs');
  return `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#021a2e" stop-opacity="${dark}"/><stop offset=".4" stop-color="#021a2e" stop-opacity="0"/><stop offset=".72" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="${light}"/></linearGradient></defs><rect x="-140" y="${y0}" width="300" height="${y1 - y0}" fill="url(#${g})" clip-path="url(#${clip})"/>`;
};
const sheen = (clip, x, y, rx, ry, op) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#fff" opacity="${op}" clip-path="url(#${clip})" style="filter:blur(2.5px)"/>`;

/** A translucent ray fin: soft fill, many fine rays from the base, a thin darker edge. */
function fin(d, base, tips, color, ray, { op = 0.9, edge = null, edgeW = 1.2 } = {}) {
  const cid = id('fc');
  const gid = id('fg');
  return `<defs><clipPath id="${cid}"><path d="${d}"/></clipPath><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${darker(color, 0.12)}"/><stop offset="1" stop-color="${lighter(color, 0.2)}"/></linearGradient></defs>
<path d="${d}" fill="url(#${gid})" opacity="${op}"/>
<g clip-path="url(#${cid})" stroke="${ray}" stroke-width=".7" opacity=".55" stroke-linecap="round">${tips.map((t) => `<path d="M${P(...base)}L${P(...t)}"/>`).join('')}</g>
${edge ? `<path d="${d}" fill="none" stroke="${edge}" stroke-width="${edgeW}" stroke-linejoin="round" opacity=".9"/>` : ''}`;
}
const arcPts = (cx, cy, rx, ry, a0, a1, n) =>
  Array.from({ length: n }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / (n - 1);
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });

/** Clownfish (Amphiprion ocellaris): orange with three white bands edged in black. */
function clownfish() {
  const clip = id('cc');
  const g = id('cg');
  const body =
    'M58 3C57-5 48-15 34-21C18-27-2-29-20-25C-32-22-42-14-46-7C-47-3-47 3-46 7C-42 14-32 22-20 25C-2 29 18 28 34 23C48 17 57 10 58 3Z';
  const black = '#120b08';
  const bandPath = (a, b, tilt) =>
    `M${a} -40C${a + tilt} -14 ${a + tilt} 14 ${a - tilt * 0.3} 40L${b} 40C${b + tilt} 14 ${b + tilt} -14 ${b + tilt * 0.4} -40Z`;
  const band = (a, b, tilt) =>
    `<path d="${bandPath(a - 1.5, b + 1.5, tilt)}" fill="${black}"/><path d="${bandPath(a, b, tilt)}" fill="#f4f6f2"/><path d="${bandPath(a, b, tilt)}" fill="#8aa0b4" opacity=".18"/>`;
  const tail = 'M-44-5C-56-14-70-24-84-19C-90-12-90 12-84 19C-70 24-56 14-44 5Z';
  const dorsal =
    'M36-12C30-28 22-33 12-32C3-31-4-34-10-40C-20-46-34-40-42-24C-45-18-46-12-46-6L10-6Z';
  const anal = 'M-30 18C-22 30-10 36 2 35C14 34 22 30 28 20L0 12Z';
  const pelvic = 'M16 24C20 33 26 37 32 36C32 31 30 27 27 24Z';
  const pect = 'M24 5C32 3 40 9 38 19C32 20 25 15 24 5Z';
  const o = '#f47c1a';
  const ray = '#7a2a02';
  return {
    tail: `${fin(tail, [-44, 0], arcPts(-92, 0, 14, 26, -Math.PI * 0.55, Math.PI * 0.55, 18), o, ray, { edge: black, edgeW: 1.6 })}
${fin(dorsal, [-4, -26], arcPts(-4, -28, 42, 16, Math.PI * 1.04, Math.PI * 1.96, 22), o, ray, { edge: black, edgeW: 1.4 })}
${fin(anal, [4, 24], arcPts(4, 24, 18, 12, Math.PI * 0.1, Math.PI * 0.9, 10), o, ray, { edge: black, edgeW: 1.2 })}
${fin(pelvic, [22, 24], arcPts(22, 24, 8, 12, 0.2, 1.4, 6), o, ray, { edge: black, edgeW: 1.1 })}`,
    body: `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e55b0a"/><stop offset=".5" stop-color="#f27a1c"/><stop offset="1" stop-color="#f69a3c"/></linearGradient><clipPath id="${clip}"><path d="${body}"/></clipPath></defs>
<path d="${body}" fill="url(#${g})"/>
<g clip-path="url(#${clip})">${scaleCoat(-46, 58, -28, 28, 6.4, 3)}
${band(18, 31, 9)}${band(-17, -4, 4)}${band(-52, -42, -2)}</g>
${countershade(clip, -30, 28, 0.38, 0.22)}${sheen(clip, 6, -20, 42, 5, 0.38)}
<path d="M33-20C41-8 41 8 33 20" fill="none" stroke="#5a1c00" stroke-width="1.6" opacity=".5"/>
<path d="M35-19C43-8 43 8 35 19" fill="none" stroke="#ffd0a0" stroke-width="1" opacity=".35"/>
<path d="M56 4C52 7 48 8 44 8" fill="none" stroke="#5a1c00" stroke-width="1.4" opacity=".7" stroke-linecap="round"/>
${fin(pect, [25, 7], arcPts(25, 7, 14, 12, -0.4, 1.2, 8), o, ray, { op: 0.82, edge: ray, edgeW: 0.8 })}
${eye(44, -7, 4.6, '#b8801c')}`,
  };
}

/** Blue tang (Paracanthurus hepatus): royal blue, a black palette marking, a yellow tail. */
function blueTang() {
  const clip = id('bc');
  const g = id('bg');
  const body =
    'M-34 0C-34-30-6-42 22-34C40-28 54-12 60-1C61 1 60 3 58 4C52 12 40 28 22 34C-6 42-34 30-34 0Z';
  const tail = 'M-32-2C-42-16-54-34-72-38C-66-22-62-10-62 0C-62 10-66 22-72 38C-54 34-42 16-32 2Z';
  const dorsal = 'M-32-10C-28-38-8-50 14-48C32-46 44-36 46-20C20-26-10-24-32-10Z';
  const anal = 'M-32 10C-28 38-8 50 14 48C32 46 44 36 46 20C20 26-10 24-32 10Z';
  const palette =
    'M34-19C28-34 4-37-20-21C-30-14-36-6-34 3C-27 1-21 5-13 9C-5 13 5 11 11 7C15 5 21 7 25 13C30 8 34 0 34-8C36-12 35-15 34-19Z';
  const blue = '#2a5ad8';
  return {
    tail: `${fin(tail, [-34, 0], arcPts(-66, 0, 8, 40, -Math.PI * 0.55, Math.PI * 0.55, 20), '#ffd21c', '#9a7000', { op: 0.92 })}
${fin(dorsal, [0, -32], arcPts(4, -32, 36, 20, Math.PI * 1.04, Math.PI * 1.96, 24), blue, '#0a1a60', { op: 0.95 })}
${fin(anal, [0, 32], arcPts(4, 32, 34, 18, Math.PI * 0.04, Math.PI * 0.96, 22), blue, '#0a1a60', { op: 0.95 })}
<path d="M-30-30C-6-34 20-32 40-28" fill="none" stroke="#f2c818" stroke-width="2" opacity=".85" stroke-linecap="round"/>
<path d="M-26 30C-4 34 18 32 38 26" fill="none" stroke="#f2c818" stroke-width="2" opacity=".85" stroke-linecap="round"/>`,
    body: `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c63e8"/><stop offset=".5" stop-color="#2150c8"/><stop offset="1" stop-color="#3a78e8"/></linearGradient><clipPath id="${clip}"><path d="${body}"/></clipPath></defs>
<path d="${body}" fill="url(#${g})"/>
<g clip-path="url(#${clip})">${scaleCoat(-34, 60, -34, 34, 6.2, 7)}
<path d="${palette}" fill="#080f2c"/><path d="${palette}" fill="none" stroke="#5a92ff" stroke-width="1.2" opacity=".4"/>
<path d="M-33 4C-24 2-19 8-11 12" fill="none" stroke="#080f2c" stroke-width="3.4" stroke-linecap="round"/>
<path d="M-28-6C-22 0-14-4-8-2" fill="none" stroke="#080f2c" stroke-width="2" stroke-linecap="round" opacity=".7"/></g>
${countershade(clip, -36, 36, 0.3, 0.12)}${sheen(clip, 4, -26, 36, 5, 0.32)}
<path d="M32-22C40-8 40 8 32 24" fill="none" stroke="#0a1a60" stroke-width="1.4" opacity=".5"/>
<path d="M22 14C34 9 42 16 34 27C28 25 24 20 22 14Z" fill="#f6cf1c" opacity=".95"/>
<path d="M56 2C58 3 60 3 60 3" fill="none" stroke="#050a28" stroke-width="1.6" stroke-linecap="round"/>
${eye(43, -10, 5.2, '#b89a2c')}`,
  };
}

/** The fish of the reef: `draw()` gives one species as { tail, body }, both in the same coordinates. */
export const fishPieces = [
  {
    name: 'clownfish',
    canvas: [-94, 62, 50],
    draw: clownfish,
    note: 'full colour; tail and fins behind, body in front',
  },
  {
    name: 'bluetang',
    canvas: [-74, 63, 52],
    draw: blueTang,
    note: 'full colour; tail and fins behind, body in front',
  },
];
