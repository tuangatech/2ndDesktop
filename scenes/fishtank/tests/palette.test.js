import { describe, expect, it } from 'vitest';
import species from '../data/species.json';
import { hslToHex, hueShiftFor, paletteFor } from '../view/palette.js';

describe('palette', () => {
  it('converts HSL to hex', () => {
    expect(hslToHex(0, 100, 50)).toBe(0xff0000);
    expect(hslToHex(120, 100, 50)).toBe(0x00ff00);
    expect(hslToHex(240, 100, 50)).toBe(0x0000ff);
    expect(hslToHex(0, 0, 100)).toBe(0xffffff);
  });

  it('keeps the hue shift of a fish within 20 degrees and the same for the same seed', () => {
    for (let seed = 1; seed < 300; seed++) {
      const shift = hueShiftFor(seed);
      expect(Math.abs(shift)).toBeLessThanOrEqual(20);
      expect(hueShiftFor(seed)).toBe(shift);
    }
  });

  it('gives the same fish the same colors', () => {
    const angelfish = species.angelfish;
    expect(paletteFor(angelfish, 42)).toEqual(paletteFor(angelfish, 42));
  });
});
