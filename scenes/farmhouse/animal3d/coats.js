// The colours of the 3D animals, as the flat art had them (gone since DEC-141): the back, the belly, the hair (the mane, the tail
// or the patches), the hooves and the muzzle; `patches` is 0 for none, or the way the spots of a cow lie (1 or -1, so that the
// two cows are not the same). Hex strings; the shader works on the same values.
export const COATS = {
  brown: {
    coat: '#a8643d',
    dark: '#7e4a2e',
    hair: '#5a3624',
    hoof: '#4a3226',
    muzzle: '#4e2e1c',
    patches: 0,
  },
  beige: {
    coat: '#dcc7a0',
    dark: '#b9a37c',
    hair: '#8a7a5c',
    hoof: '#6b5a44',
    muzzle: '#73654d',
    patches: 0,
  },
  'brown-white': {
    coat: '#f3eee1',
    dark: '#dcd4c0',
    hair: '#6a5444',
    hoof: '#5f5148',
    muzzle: '#e3a79b',
    patches: 1,
  },
  'tan-white': {
    coat: '#f3eee1',
    dark: '#dcd4c0',
    hair: '#b98c5a',
    hoof: '#5f5148',
    muzzle: '#e3a79b',
    patches: -1,
  },
  // A sheep (DEC-142): cream wool, a bare face and legs a shade darker, a soft grey-pink nose.
  white: {
    coat: '#f2ecdc',
    dark: '#cfc6b0',
    hair: '#d6c2a2',
    hoof: '#4a403a',
    muzzle: '#b9a196',
    patches: 0,
  },
};

/** A colour as three numbers from 0 to 1. */
export const rgb = (hex) => {
  const v = Number.parseInt(hex.slice(1), 16);
  return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};
