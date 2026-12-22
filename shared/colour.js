// Colour helpers for the art of a scene (pure): hex strings in, hex strings out. No pure white and no pure black
// (docs/art-style.md): the lightest and darkest mixes are a warm cream and a warm dark brown. The farm house and the shop
// street each had a copy of this file; now a new scene imports it.

/** A '#rrggbb' colour as three numbers from 0 to 255. */
export const toRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** Three numbers from 0 to 255 (rounded and held to that range) as a '#rrggbb' colour. */
export const toHex = (c) =>
  '#' +
  c
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

/** A '#rrggbb' colour as the number Pixi takes. */
export const hexNumber = (hex) => parseInt(hex.slice(1), 16);

/** '#rrggbb' and an alpha as a CSS colour. */
export function rgba(hex, alpha = 1) {
  const v = hexNumber(hex);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${alpha})`;
}

/** A colour as three numbers from 0 to 1 (what a shader takes). */
export const rgb01 = (hex) => {
  const v = Number.parseInt(hex.slice(1), 16);
  return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};

/** A mix of two colours: `t` 0 gives `a`, 1 gives `b`. */
export function mix(a, b, t) {
  const A = toRgb(a);
  const B = toRgb(b);
  return toHex(A.map((v, i) => v + (B[i] - v) * t));
}
/** The product of two colours, channel by channel (what a multiply blend does on the screen). */
export function multiply(a, b) {
  const A = toRgb(a);
  const B = toRgb(b);
  return toHex(A.map((v, i) => (v * B[i]) / 255));
}
export const darker = (c, t) => mix(c, '#2e2a26', t);
export const lighter = (c, t) => mix(c, '#fff6e6', t);
/** The haze of a far hill and of fog. */
export const FOG = '#dcdad0';
