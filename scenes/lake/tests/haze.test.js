// The haze of the back trees (art/haze.js): the same shapes, paler and cooler colours.
import { describe, expect, it } from 'vitest';
import { toRgb } from '../../../shared/colour.js';
import { HAZE, hazeOf, hazePicture } from '../art/haze.js';
import { TREES, treePictures } from '../art/trees.js';

const lightness = (hex) => toRgb(hex).reduce((a, b) => a + b, 0);

describe('the haze of the back trees', () => {
  it('is none in front, a little on the back layer and most on the second row', () => {
    const front = TREES.find((t) => t.layer === 'trees-front' && !t.behind);
    const back = TREES.find((t) => t.layer === 'trees-back' && !t.behind);
    const row = TREES.find((t) => t.behind);
    expect(hazeOf(front)).toBe(0);
    expect(hazeOf(back)).toBeGreaterThan(0);
    expect(hazeOf(row)).toBeGreaterThan(hazeOf(back));
    expect(hazeOf({ ...front, haze: 0.5 })).toBe(0.5);
  });

  it('leaves the shapes and moves the colours toward the haze', () => {
    const [picture] = treePictures('spruce-small', 52);
    const hazy = hazePicture(picture, 0.4);
    expect(hazy.ops).toHaveLength(picture.ops.length);
    expect(hazy.ops.map((op) => op.d ?? op.x)).toEqual(picture.ops.map((op) => op.d ?? op.x));
    expect(hazy.width).toBe(picture.width);
    const away = (hex) => toRgb(hex).reduce((sum, v, i) => sum + Math.abs(v - toRgb(HAZE)[i]), 0);
    for (const [i, op] of picture.ops.entries())
      if (typeof op.fill === 'string') expect(away(hazy.ops[i].fill)).toBeLessThan(away(op.fill));
    expect(lightness(hazy.ops[3].fill)).toBeGreaterThan(lightness(picture.ops[3].fill));
  });

  it('is no change at amount 0 and the haze itself at amount 1', () => {
    const [picture] = treePictures('spruce-small', 52);
    expect(hazePicture(picture, 0)).toBe(picture);
    for (const op of hazePicture(picture, 1).ops) if (op.fill) expect(op.fill).toBe(HAZE);
  });
});
