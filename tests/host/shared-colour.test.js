import { describe, expect, it } from 'vitest';
import {
  FOG,
  darker,
  hexNumber,
  lighter,
  mix,
  rgb01,
  rgba,
  toHex,
  toRgb,
} from '../../shared/colour.js';
import { band, gradient, n } from '../../shared/draw-ops.js';

describe('shared/colour.js', () => {
  it('goes from a hex colour to numbers and back', () => {
    expect(toRgb('#102030')).toEqual([16, 32, 48]);
    expect(toHex([16, 32, 48])).toBe('#102030');
    expect(toHex([-5, 300, 127.6])).toBe('#00ff80');
    expect(hexNumber('#ff8000')).toBe(0xff8000);
    expect(rgba('#ff8000', 0.5)).toBe('rgba(255,128,0,0.5)');
    expect(rgb01('#ff0000')).toEqual([1, 0, 0]);
  });

  it('mixes: 0 gives the first colour, 1 the second, and never pure white or pure black', () => {
    expect(mix('#102030', '#ffffff', 0)).toBe('#102030');
    expect(mix('#102030', '#ffffff', 1)).toBe('#ffffff');
    expect(lighter('#808080', 1)).toBe('#fff6e6');
    expect(darker('#808080', 1)).toBe('#2e2a26');
    expect(FOG).toBe('#dcdad0');
  });
});

describe('shared/draw-ops.js', () => {
  it('rounds to one decimal and builds the two gradient fills', () => {
    expect(n(1.26)).toBe(1.3);
    expect(gradient(0, 10, '#000000', '#ffffff').stops).toEqual([
      [0, '#000000', 1],
      [1, '#ffffff', 1],
    ]);
    expect(band(0, 10, '#123456', 0.4).stops.map(([at, , alpha]) => [at, alpha])).toEqual([
      [0, 0],
      [0.35, 0.4],
      [1, 0],
    ]);
  });
});
