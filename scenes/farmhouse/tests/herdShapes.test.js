import { describe, expect, it } from 'vitest';
import { RIGS } from '../game/gait.js';
import { JOINT, apply, jointMatrices, skin } from '../animal3d/skeleton.js';
import { JOINTS as COW_JOINTS, buildCow } from '../animal3d/cowShape.js';
import { JOINTS as SHEEP_JOINTS, buildSheep } from '../animal3d/sheepShape.js';
import { COATS } from '../animal3d/coats.js';
import { has3D } from '../animal3d/Animal3D.js';

const kinds = [
  ['cow', buildCow, COW_JOINTS, [30, 100]],
  ['sheep', buildSheep, SHEEP_JOINTS, [10, 70]],
];

describe.each(kinds)('the shape of a %s', (kind, build, joints, [low, high]) => {
  const rig = RIGS[kind];
  const shape = build(rig);

  it('is a finite mesh that fits in 16-bit indices, with unit normals', () => {
    expect(shape.count).toBeGreaterThan(500);
    expect(shape.count).toBeLessThan(65535);
    for (const v of [...shape.position, ...shape.normal]) expect(Number.isFinite(v)).toBe(true);
    for (let i = 0; i < shape.count; i++) {
      const k = i * 3;
      expect(Math.hypot(shape.normal[k], shape.normal[k + 1], shape.normal[k + 2])).toBeCloseTo(
        1,
        3,
      );
    }
    for (const i of shape.index) expect(i).toBeLessThan(shape.count);
  });

  it('stands on the ground and is as tall as the flat one', () => {
    const ys = [];
    for (let i = 1; i < shape.position.length; i += 3) ys.push(shape.position[i]);
    expect(Math.min(...ys)).toBeGreaterThan(-1);
    expect(Math.min(...ys)).toBeLessThan(1.5);
    expect(Math.max(...ys)).toBeGreaterThan(low);
    expect(Math.max(...ys)).toBeLessThan(high);
  });

  it('follows the joints of the skeleton, and the neutral pose leaves it where it is', () => {
    for (const j of [...shape.ja, ...shape.jb]) expect(j).toBeLessThan(JOINT.count);
    const neutral = {
      drop: 0,
      rotation: 0,
      breath: 1,
      head: 0,
      reach: 0,
      ear: 0,
      tail: 0,
      legs: rig.legs.map((leg) => ({ hip: [leg.x, -rig.hipRest], thigh: 0, shin: 0 })),
    };
    const position = new Float32Array(shape.position);
    const normal = new Float32Array(shape.normal);
    skin(shape, jointMatrices(rig, joints, neutral), position, normal);
    for (let i = 0; i < position.length; i++) expect(position[i]).toBeCloseTo(shape.position[i], 3);
    expect(apply([1, 0, 0, 1, 0, 0], 3, 4)).toEqual([3, 4]);
  });
});

describe('the 3D herd', () => {
  it('has a shape for every kind of animal, and a coat for every animal of the herd', () => {
    for (const kind of ['horse', 'cow', 'sheep']) expect(has3D(kind)).toBe(true);
    for (const coat of ['brown', 'beige', 'brown-white', 'tan-white', 'white']) {
      expect(COATS[coat]).toBeDefined();
      expect(COATS[coat].muzzle).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(COATS['brown-white'].patches).toBe(-COATS['tan-white'].patches);
  });
});
