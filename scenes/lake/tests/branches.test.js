import { describe, expect, it } from 'vitest';
import { woodOf } from '../art/branches.js';
import { SPECIES, shapeOf, trunkPicture } from '../art/trees.js';

const LEAFY = ['sugar', 'red', 'dogwood', 'birch', 'ginkgo'];
const bark = { body: '#5a4636', shade: '#42332a', light: '#7a6350', line: '#3a2d25' };
const numbers = (d) => [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));

describe('the wood of a tree', () => {
  for (const id of LEAFY) {
    const { trunk } = shapeOf(id, 5);

    it(`${id}: is the same for the same seed, and finite`, () => {
      const a = woodOf(trunk, bark, 5);
      expect(woodOf(trunk, bark, 5)).toEqual(a);
      expect(woodOf(trunk, bark, 6)).not.toEqual(a);
      for (const op of a.ops) expect(numbers(op.d).every(Number.isFinite)).toBe(true);
      expect(a.ops.length).toBeLessThan(900); // a picture, not a forest of paths
    });

    it(`${id}: has every point inside its picture`, () => {
      const { ops, box } = woodOf(trunk, bark, 5);
      for (const op of ops) {
        const v = numbers(op.d);
        for (let i = 0; i < v.length; i += 2) {
          expect(v[i]).toBeGreaterThanOrEqual(box.x - 1);
          expect(v[i]).toBeLessThanOrEqual(box.x + box.width + 1);
          expect(v[i + 1]).toBeGreaterThanOrEqual(box.y - 1);
          expect(v[i + 1]).toBeLessThanOrEqual(box.y + box.height + 1);
        }
      }
    });

    it(`${id}: puts the twigs only where the crown is`, () => {
      const none = woodOf(trunk, bark, 5, () => false);
      const all = woodOf(trunk, bark, 5);
      expect(none.ops.length).toBeLessThan(all.ops.length);
      // the trunk and the limbs are there without a twig
      expect(none.ops.length).toBeGreaterThanOrEqual(trunk.limbs.length);
    });
  }

  it('narrows the trunk smoothly: no step in its width from the flare to the fork', () => {
    const { ops } = woodOf(shapeOf('sugar', 5).trunk, bark, 5);
    const v = numbers(ops[0].d); // the trunk's body: its left edge down to up, then its right edge back
    const half = v.length / 4; // [x, y] pairs: the left edge is the first `half` points
    const left = Array.from({ length: half }, (_, i) => [v[2 * i], v[2 * i + 1]]);
    const right = Array.from({ length: half }, (_, i) => [
      v[2 * (2 * half - 1 - i)],
      v[2 * (2 * half - 1 - i) + 1],
    ]);
    const widths = left.map(([x], i) => Math.abs(x - right[i][0]));
    for (let i = 1; i < widths.length; i++) {
      expect(widths[i]).toBeLessThanOrEqual(widths[i - 1] + 0.3); // never widens going up
      expect(widths[i - 1] - widths[i]).toBeLessThan(widths[0] / 3); // and never steps
    }
  });

  it('draws the trunk of every leafy species as a picture that stands on the ground', () => {
    for (const id of LEAFY) {
      const p = trunkPicture(id, 5);
      expect(p.y + p.height).toBeGreaterThanOrEqual(0);
      expect(SPECIES[id].trunk.limbs.length).toBeGreaterThan(0);
    }
  });
});
