// The crab of the reef (DEC-120), drawn by code: a mottled shell with fine granules, eight jointed walking legs with
// spines and hairs, two small arms, stalked eyes and two claws held low and forward (a crab that walks never raises
// them). Seen from above and a little in front; it walks sideways, so one picture serves both directions.
// The drawing is scaled to tank units (about 40 units wide) with its feet on y = 0.
import { id, quad, rng, smoothClosed, taper } from './kit.mjs';

const f1 = (n) => Math.round(n * 10) / 10;
const P = (x, y) => `${f1(x)} ${f1(y)}`;

function crab() {
  const r = rng(11);
  const g = id('cg');
  const gl = id('cl');
  const edge = '#4a1a0c';
  const shellA = '#b8532e';
  const shellB = '#7a2f18';
  const seg = (pts, w0, w1, c) =>
    `<path d="${taper(pts, w0, w1)}" fill="${c}" stroke="${edge}" stroke-width=".8"/>`;
  const leg = (sgn, k) => {
    const sc = 1 - k * 0.07;
    const x0 = sgn * (34 - k * 2.5);
    const y0 = 5 + k * 3.5;
    const knee = [sgn * (56 + k * 5), y0 - 15 - (k % 2) * 2];
    const mid = [sgn * (76 + k * 6.5), y0 + 3];
    const tip = [sgn * (84 + k * 9), 40];
    const p1 = quad([x0, y0], [x0 + sgn * 12, y0 - 18], knee, 6);
    const p2 = quad(knee, [knee[0] + sgn * 14, knee[1] - 1], mid, 6);
    const p3 = quad(mid, [mid[0] + sgn * 3, mid[1] + 16], tip, 7);
    let spines = '';
    for (let i = 1; i < 5; i++)
      spines += `<path d="M${P(p2[i][0], p2[i][1] - 3)}l${sgn * 1.5} -4" stroke="#3a1409" stroke-width="1" stroke-linecap="round"/>`;
    let hairs = '';
    for (let i = 1; i < 6; i++)
      hairs += `<path d="M${P(...p3[i])}l${sgn * 3} ${f1(-1.5 + i * 0.2)}" stroke="#2a0e06" stroke-width=".6" opacity=".6"/>`;
    return `${seg(p1, 9 * sc, 7 * sc, '#8f3a1e')}${seg(p2, 7 * sc, 6 * sc, '#a24526')}${seg(p3, 6 * sc, 1.2, '#7a2f18')}<path d="M${P(...p2[1])}L${P(...p2[5])}" stroke="#e89a70" stroke-width="1.1" opacity=".35"/>${spines}${hairs}<ellipse cx="${knee[0]}" cy="${knee[1]}" rx="4" ry="3.3" fill="#a24526" stroke="${edge}" stroke-width=".8"/><ellipse cx="${mid[0]}" cy="${mid[1]}" rx="3.3" ry="2.8" fill="#a24526" stroke="${edge}" stroke-width=".8"/><path d="M${P(...p3[5])}L${P(...tip)}" stroke="#241008" stroke-width="1.8" stroke-linecap="round"/>`;
  };
  const legs = [-1, 1].map((s) => [3, 2, 1, 0].map((k) => leg(s, k)).join('')).join('');
  const arm = (sgn) => {
    const pts = quad([sgn * 30, 4], [sgn * 52, 2], [sgn * 60, 22], 8);
    return `${seg(pts, 10, 9, '#8f3a1e')}<circle cx="${sgn * 58}" cy="12" r="4.6" fill="#a24526" stroke="${edge}" stroke-width=".8"/>`;
  };
  // the claw in its own frame: pointing +x, about 42 long
  const hand = (sgn, k) => {
    let tub = '';
    for (let i = 0; i < 9; i++)
      tub += `<circle cx="${f1(r.range(-2, 26))}" cy="${f1(r.range(-9, 9))}" r="${f1(0.8 + r.next() * 1.1)}"/>`;
    return `<g transform="translate(${sgn * 56} 28) scale(${sgn * k} ${k}) rotate(-18)">
<path d="M-6-13C6-16 20-13 30-7L42-2C39 0 32 0 29 2L42 8C34 14 12 16-2 12C-10 8-10-6-6-13Z" fill="url(#${gl})" stroke="${edge}" stroke-width="1.2" stroke-linejoin="round" transform="scale(-1 1)"/>
<g transform="scale(-1 1)"><g fill="#e9a07a" opacity=".3">${tub}</g>
<path d="M33-4L42-2L37 0Z" fill="#241008"/><path d="M33 5L42 8L34 9Z" fill="#241008"/>
<path d="M-2-10C8-13 20-11 28-6" fill="none" stroke="#f0a888" stroke-width="1.6" opacity=".4" stroke-linecap="round"/>
<path d="M30 1l1.6 2.2l1.6 -2.2M34 1l1.6 2.2l1.6 -2.2" fill="#e9d8c0" stroke="none"/></g></g>`;
  };
  const carapace = (() => {
    const pts = [];
    const N = 80;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const front = Math.sin(a) < 0 ? 1 : 0;
      const tooth = front * 0.05 * Math.max(0, Math.sin(a * 9 + 0.4));
      pts.push([Math.cos(a) * 44 * (1 + tooth), Math.sin(a) * 23 * (1 + tooth * 0.7)]);
    }
    return smoothClosed(pts);
  })();
  let blotches = '';
  for (let i = 0; i < 26; i++) {
    const a = r.next() * Math.PI * 2;
    const d = Math.sqrt(r.next()) * 0.85;
    blotches += `<ellipse cx="${f1(Math.cos(a) * 42 * d)}" cy="${f1(Math.sin(a) * 21 * d)}" rx="${f1(2 + r.next() * 5)}" ry="${f1(1.5 + r.next() * 3.5)}" fill="${r.next() < 0.5 ? '#e0a070' : '#3a1409'}" opacity="${f1(0.1 + r.next() * 0.18)}"/>`;
  }
  let gran = '';
  for (let i = 0; i < 130; i++) {
    const a = r.next() * Math.PI * 2;
    const d = Math.sqrt(r.next()) * 0.9;
    gran += `<circle cx="${f1(Math.cos(a) * 42 * d)}" cy="${f1(Math.sin(a) * 21 * d)}" r="${f1(0.6 + r.next() * 0.9)}"/>`;
  }
  return `<g transform="scale(0.5) translate(0 -41)"><defs><radialGradient id="${g}" cx=".38" cy=".25" r=".9"><stop offset="0" stop-color="#d9743e"/><stop offset=".5" stop-color="${shellA}"/><stop offset="1" stop-color="${shellB}"/></radialGradient><linearGradient id="${gl}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cf6a38"/><stop offset=".6" stop-color="${shellA}"/><stop offset="1" stop-color="${shellB}"/></linearGradient><clipPath id="cp${g}"><path d="${carapace}"/></clipPath></defs>
<ellipse cx="0" cy="40" rx="100" ry="7" fill="#2a1e0a" opacity=".26"/>
${legs}${arm(-1)}${arm(1)}
<path d="M-8-20L-9-29" stroke="#6a2814" stroke-width="2.6" stroke-linecap="round"/><path d="M8-20L9-29" stroke="#6a2814" stroke-width="2.6" stroke-linecap="round"/>
<path d="${carapace}" fill="url(#${g})" stroke="${edge}" stroke-width="1.6" stroke-linejoin="round"/>
<g clip-path="url(#cp${g})">${blotches}<g fill="#f0b08a" opacity=".3">${gran}</g>
<path d="M-28-4C-12 3 12 3 28-4" fill="none" stroke="#3a1409" stroke-width="1.6" opacity=".45"/>
<path d="M-6-16L-6 8M6-16L6 8" stroke="#3a1409" stroke-width="1.3" opacity=".3"/>
<ellipse cx="-8" cy="-12" rx="28" ry="5.5" fill="#fff" opacity=".18" style="filter:blur(2.5px)"/>
<path d="M-44 8C-20 28 20 28 44 8L44 30L-44 30Z" fill="#2a0c04" opacity=".35"/></g>
<circle cx="-9" cy="-29" r="4" fill="#0a0605" stroke="#3a1409" stroke-width="1.3"/><circle cx="-8" cy="-30.2" r="1.1" fill="#fff" opacity=".9"/>
<circle cx="9" cy="-29" r="4" fill="#0a0605" stroke="#3a1409" stroke-width="1.3"/><circle cx="10" cy="-30.2" r="1.1" fill="#fff" opacity=".9"/>
${hand(-1, 0.86)}${hand(1, 1)}</g>`;
}

export const crabPieces = [
  { name: 'crab', group: 'crab', note: 'scenery, walks sideways on the sand', draw: crab },
];
