// Sign lettering without fonts (pure): a small stroke alphabet, each letter a few polylines in a box 4 wide and 6 high
// (y down). The art is drawn from code and never loads a font, so the signs are paths like everything else. Only the
// letters the five shop names need are here; an unknown character is a gap.
import { n } from './colour.js';

// prettier-ignore
const GLYPHS = {
  A: { w: 4, p: [[[0,6],[2,0],[4,6]],[[0.8,4],[3.2,4]]] },
  B: { w: 4, p: [[[0,0],[0,6]],[[0,0],[3,0],[4,1],[4,2],[3,3],[0,3]],[[3,3],[4,4],[4,5],[3,6],[0,6]]] },
  C: { w: 4, p: [[[4,1],[3,0],[1,0],[0,1],[0,5],[1,6],[3,6],[4,5]]] },
  D: { w: 4, p: [[[0,0],[0,6],[2.5,6],[4,4.5],[4,1.5],[2.5,0],[0,0]]] },
  E: { w: 4, p: [[[4,0],[0,0],[0,6],[4,6]],[[0,3],[3,3]]] },
  F: { w: 4, p: [[[4,0],[0,0],[0,6]],[[0,3],[3,3]]] },
  H: { w: 4, p: [[[0,0],[0,6]],[[4,0],[4,6]],[[0,3],[4,3]]] },
  I: { w: 0, p: [[[0,0],[0,6]]] },
  K: { w: 4, p: [[[0,0],[0,6]],[[4,0],[0,3.5]],[[1.5,2.5],[4,6]]] },
  L: { w: 4, p: [[[0,0],[0,6],[4,6]]] },
  M: { w: 4, p: [[[0,6],[0,0],[2,3.5],[4,0],[4,6]]] },
  N: { w: 4, p: [[[0,6],[0,0],[4,6],[4,0]]] },
  O: { w: 4, p: [[[1,0],[3,0],[4,1],[4,5],[3,6],[1,6],[0,5],[0,1],[1,0]]] },
  P: { w: 4, p: [[[0,6],[0,0],[3,0],[4,1],[4,2.2],[3,3.2],[0,3.2]]] },
  R: { w: 4, p: [[[0,6],[0,0],[3,0],[4,1],[4,2.2],[3,3.2],[0,3.2]],[[2,3.2],[4,6]]] },
  S: { w: 4, p: [[[4,1],[3,0],[1,0],[0,1],[0,2],[1,3],[3,3],[4,4],[4,5],[3,6],[1,6],[0,5]]] },
  T: { w: 4, p: [[[0,0],[4,0]],[[2,0],[2,6]]] },
  U: { w: 4, p: [[[0,0],[0,5],[1,6],[3,6],[4,5],[4,0]]] },
  V: { w: 4, p: [[[0,0],[2,6],[4,0]]] },
  W: { w: 4, p: [[[0,0],[1,6],[2,2.5],[3,6],[4,0]]] },
  Y: { w: 4, p: [[[0,0],[2,3]],[[4,0],[2,3]],[[2,3],[2,6]]] },
  '&': { w: 4, p: [[[4,6],[1,2.5],[1,1],[2,0],[3,1],[3,2],[0.5,4.5],[0.5,5.5],[1.5,6],[2.5,6],[4,4]]] },
  ' ': { w: 2, p: [] },
};

const GAP = 1.7; // between letters, in glyph units

/** The width of a text in the same units as `height`. */
export function letteringWidth(text, height) {
  const s = height / 6;
  let units = 0;
  for (const ch of text) units += (GLYPHS[ch]?.w ?? 2) + GAP;
  return (units - GAP) * s;
}

/**
 * One path operation with the letters of `text`, centred on `cx`, its top at `y`.
 * @param {string} text  capitals, spaces and '&'
 * @param {number} cx
 * @param {number} y
 * @param {number} height  the height of a capital letter
 * @param {string} colour
 * @param {{width?: number, alpha?: number}} [extra]  `width`: the stroke width (default a seventh of the height)
 */
export function lettering(text, cx, y, height, colour, extra = {}) {
  const s = height / 6;
  let x = cx - letteringWidth(text, height) / 2;
  const parts = [];
  for (const ch of text) {
    const glyph = GLYPHS[ch];
    for (const poly of glyph?.p ?? []) {
      parts.push('M' + poly.map(([gx, gy]) => `${n(x + gx * s)} ${n(y + gy * s)}`).join(' L'));
    }
    x += ((glyph?.w ?? 2) + GAP) * s;
  }
  const op = {
    t: 'path',
    d: parts.join(' '),
    stroke: colour,
    width: n(extra.width ?? height / 7),
    cap: 'round',
  };
  if (extra.alpha !== undefined) op.alpha = extra.alpha;
  return op;
}
