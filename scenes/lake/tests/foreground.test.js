import { describe, expect, it } from 'vitest';
import { FRONT_KINDS, bladeTint, frontPicture } from '../art/bank.js';
import { CLUMPS } from '../foregroundView.js';
import { DESIGN, place } from '../layout.js';
import { LAYERS } from '../index.js';

// The near reeds (DEC-209): big dark clumps in the bottom right corner, in front of everything.
describe('the near reeds', () => {
  it('are a layer of their own in front of the litter and the animals, behind the falling things', () => {
    expect(LAYERS.indexOf('foreground')).toBe(LAYERS.indexOf('litter') + 1);
    expect(LAYERS.indexOf('foreground')).toBeLessThan(LAYERS.indexOf('falling'));
  });

  it('stand in the right corner over the water only, left of nothing the bank covers', () => {
    for (const [x] of CLUMPS) {
      expect(x).toBeGreaterThan(1500);
      expect(x).toBeLessThanOrEqual(DESIGN.width + 60);
    }
    // sorted from the left, and never more than a quarter of the width
    expect(CLUMPS.map(([x]) => x)).toEqual([...CLUMPS.map(([x]) => x)].sort((a, b) => a - b));
    expect(DESIGN.width - CLUMPS[0][0]).toBeLessThan(DESIGN.width / 4);
  });

  it('are held to the right edge: a wider screen moves nothing relative to it', () => {
    for (const [x] of CLUMPS) {
      for (const width of [1440, 1920, 2520]) {
        expect(width - place('right', x, width)).toBe(DESIGN.width - x);
      }
    }
  });

  it('draw the same picture from the same seed, in the pale blade colour with brown cattail heads', () => {
    for (const [, kind, variant] of CLUMPS) {
      const a = frontPicture(kind, variant);
      expect(frontPicture(kind, variant)).toEqual(a);
      const fills = a.ops.map((op) => op.fill);
      expect(fills).toContain('#f0ecd0');
      expect(fills.includes('#6b4b34')).toBe(kind === 'reed');
    }
  });

  it('are tall: a reed clump rises well above the water, tall grass lower than a reed', () => {
    for (const [, kind, variant, scale] of CLUMPS) {
      const picture = frontPicture(kind, variant);
      const high = -picture.y * scale;
      expect(high).toBeGreaterThan(kind === 'reed' ? 120 : 70);
      expect(high).toBeLessThan(DESIGN.height * 0.4);
    }
    expect(FRONT_KINDS.tall.height[1]).toBeLessThan(FRONT_KINDS.reed.height[0]);
  });

  it('tint to a dark colour: a tint only darkens, every channel is held to 255', () => {
    const tint = bladeTint('#0d140a');
    expect((tint >> 16) & 255).toBeLessThan(30);
    expect(bladeTint('#ffffff')).toBe(0xffffff);
  });
});
