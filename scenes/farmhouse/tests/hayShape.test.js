import { describe, expect, it } from 'vitest';
import { HEAPS, buildHay, heapHeight } from '../animal3d/hayShape.js';

describe('the 3D hay (DEC-129)', () => {
  const hay = buildHay();

  it('is a closed, finite mesh of a few thousand vertices that fits in 16-bit indices', () => {
    expect(hay.count).toBeGreaterThan(1000);
    expect(hay.count).toBeLessThan(65535);
    expect(hay.position.every(Number.isFinite)).toBe(true);
    expect(hay.normal.every(Number.isFinite)).toBe(true);
    expect(Math.max(...hay.index)).toBeLessThan(hay.count);
  });

  it('has no zero normal and unit normals', () => {
    for (let i = 0; i < hay.count; i++) {
      const length = Math.hypot(hay.normal[i * 3], hay.normal[i * 3 + 1], hay.normal[i * 3 + 2]);
      expect(length).toBeGreaterThan(0.99);
      expect(length).toBeLessThan(1.01);
    }
  });

  it('lies on the ground: nothing sinks below it, and the heaps are about as wide as the flat hay (128)', () => {
    let low = Infinity;
    let left = Infinity;
    let right = -Infinity;
    for (let i = 0; i < hay.count; i++) {
      low = Math.min(low, hay.position[i * 3 + 1]);
      left = Math.min(left, hay.position[i * 3]);
      right = Math.max(right, hay.position[i * 3]);
    }
    expect(low).toBeGreaterThan(-0.5);
    expect(right - left).toBeGreaterThan(100);
    expect(right - left).toBeLessThan(150);
  });

  it('is the same every time, and another seed scatters the straws differently', () => {
    expect(Array.from(buildHay().position)).toEqual(Array.from(hay.position));
    expect(Array.from(buildHay(3).position)).not.toEqual(Array.from(hay.position));
  });

  it('heapHeight is the top of the heaps and 0 outside them', () => {
    for (const m of HEAPS) expect(heapHeight(m.x, m.z)).toBeCloseTo(m.h, 5);
    expect(heapHeight(500, 0)).toBe(0);
  });
});
