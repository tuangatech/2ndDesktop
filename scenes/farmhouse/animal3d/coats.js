// The colours of the 3D animals, as the flat art had them (art/animals.js): the back, the belly, the mane and the hooves.
// Hex strings; the shader works on the same values.
export const COATS = {
  brown: { coat: '#a8643d', dark: '#7e4a2e', hair: '#5a3624', hoof: '#4a3226' },
  beige: { coat: '#dcc7a0', dark: '#b9a37c', hair: '#8a7a5c', hoof: '#6b5a44' },
};

/** A colour as three numbers from 0 to 1. */
export const rgb = (hex) => {
  const v = Number.parseInt(hex.slice(1), 16);
  return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};
