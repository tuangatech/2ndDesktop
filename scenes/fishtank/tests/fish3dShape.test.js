import { describe, expect, it } from 'vitest';
import { profiles } from '../view/fish3d/profiles.js';
import { PART, buildShape } from '../view/fish3d/shape.js';

const point = (array, i) => [array[i * 3], array[i * 3 + 1], array[i * 3 + 2]];

describe.each(Object.keys(profiles))('the 3D shape of the %s', (id) => {
  const shape = buildShape(profiles[id]);
  const count = shape.parts.length;

  it('has one set of finite numbers for every point, and triangles between existing points', () => {
    expect(shape.positions.length).toBe(count * 3);
    expect(shape.normals.length).toBe(count * 3);
    expect(shape.uvs.length).toBe(count * 2);
    expect(shape.flex.length).toBe(count);
    for (const array of [shape.positions, shape.normals, shape.uvs, shape.flex]) {
      expect(array.every(Number.isFinite)).toBe(true);
    }
    expect(shape.indices.length % 3).toBe(0);
    expect(shape.indices.every((i) => i < count)).toBe(true);
    for (const part of Object.values(PART)) expect(shape.parts).toContain(part);
  });

  it('is 1 long from nose to tail, and the same on both sides', () => {
    let low = Infinity;
    let high = -Infinity;
    let near = 0;
    let far = 0;
    for (let i = 0; i < count; i++) {
      const [x, , z] = point(shape.positions, i);
      low = Math.min(low, x);
      high = Math.max(high, x);
      near = Math.max(near, z);
      far = Math.min(far, z);
    }
    expect(high).toBeCloseTo(0.5, 2);
    expect(low).toBeGreaterThan(-0.56);
    expect(low).toBeLessThan(-0.45);
    expect(near).toBeCloseTo(-far, 5);
  });

  it('has normals of length 1 that point out of the body', () => {
    let inward = 0;
    for (let i = 0; i < count; i++) {
      const n = point(shape.normals, i);
      expect(Math.hypot(...n)).toBeCloseTo(1, 3);
      if (shape.parts[i] !== PART.body) continue;
      const [, y, z] = point(shape.positions, i);
      // Away from the axis of the body; the nose points forward and is not counted.
      if (Math.hypot(y, z) > 0.02 && n[1] * y + n[2] * z < -0.01) inward++;
    }
    expect(inward).toBeLessThan(count * 0.01);
  });

  it('fixes each paired fin on the near side of the body', () => {
    for (const hinge of [shape.hinges.pectoral, shape.hinges.pelvic]) {
      expect(hinge.every(Number.isFinite)).toBe(true);
      expect(hinge[2]).toBeGreaterThan(0);
    }
  });
});
