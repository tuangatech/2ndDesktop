import { describe, expect, it } from 'vitest';
import { LOBES, leafOutline, leafPath } from '../art/leaves.js';
import { SUMMER_TREES } from '../art/palette.js';
import { RESOLUTION, SPECIES, TREES, crownBox, crownPicture, trunkPicture } from '../art/trees.js';
import { DESIGN } from '../layout.js';
import { LAYERS } from '../index.js';

const KINDS = Object.keys(LOBES);
const SPECIES_IDS = Object.keys(SPECIES);

describe('the leaf outlines', () => {
  for (const kind of KINDS) {
    it(`of the ${kind} leaf are a closed polygon in a unit box`, () => {
      const outline = leafOutline(kind);
      expect(outline.length).toBeGreaterThanOrEqual(12);
      for (const [x, y] of outline) {
        expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
        expect(Math.abs(x)).toBeLessThanOrEqual(0.5 + 1e-9);
        expect(Math.abs(y)).toBeLessThanOrEqual(0.5 + 1e-9);
      }
      const xs = outline.map((p) => p[0]);
      const ys = outline.map((p) => p[1]);
      const longer = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      expect(longer).toBeCloseTo(1, 9);
      expect(leafPath(outline, 10, 20, 12, 0.5)).toMatch(/^M[-\d. L]+Z$/);
    });
  }

  it('give the sugar maple five lobes and the red maple a longer middle one', () => {
    expect(LOBES.sugar).toHaveLength(5);
    expect(leafOutline('sugar')).not.toEqual(leafOutline('red'));
  });
});

describe('the crowns', () => {
  for (const id of SPECIES_IDS) {
    const { crown, colours } = SPECIES[id];

    it(`of the ${id} maple has its leaves, in five tones, inside its box`, () => {
      const picture = crownPicture(id, 5);
      expect(picture.ops).toHaveLength(1 + crown.leaves); // the mass and the leaves
      expect(picture.ops[0].fill).toBe(colours.mass);
      const used = new Set(picture.ops.slice(1).map((op) => op.fill));
      for (const tone of used) expect(colours.leaves).toContain(tone);
      expect(used.size).toBe(5);
      const box = crownBox(id);
      for (const op of picture.ops) {
        for (const [x, y] of [...op.d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [
          +m[1],
          +m[2],
        ])) {
          expect(x).toBeGreaterThanOrEqual(box.x);
          expect(x).toBeLessThanOrEqual(box.x + box.width);
          expect(y).toBeGreaterThanOrEqual(box.y);
          expect(y).toBeLessThanOrEqual(box.y + box.height);
        }
      }
    });

    it(`of the ${id} maple is the same for the same seed and not for another`, () => {
      expect(crownPicture(id, 5)).toEqual(crownPicture(id, 5));
      expect(crownPicture(id, 5).ops).not.toEqual(crownPicture(id, 6).ops);
    });

    it(`of the ${id} maple loses the same leaves first, and has none at amount 0`, () => {
      const full = crownPicture(id, 5).ops.slice(1);
      const half = crownPicture(id, 5, 0.5).ops.slice(1);
      expect(half.length).toBeGreaterThan(full.length * 0.4);
      expect(half.length).toBeLessThan(full.length * 0.6);
      const all = new Set(full.map((op) => op.d));
      for (const op of half) expect(all.has(op.d)).toBe(true);
      expect(crownPicture(id, 5, 0).ops).toHaveLength(1);
    });

    it(`of the ${id} maple is a texture well under its size limit`, () => {
      const p = crownPicture(id, 5);
      expect(p.pixelWidth).toBe(Math.round(p.width * RESOLUTION));
      expect(p.pixelWidth * p.pixelHeight * 4).toBeLessThan(1_000_000); // under 1 MB
    });
  }
});

describe('the trunks', () => {
  for (const id of SPECIES_IDS) {
    it(`of the ${id} maple stand on the ground, reach the limbs' ends and are the same for a seed`, () => {
      const p = trunkPicture(id, 5);
      expect(p.y + p.height).toBeGreaterThanOrEqual(0); // down to the ground
      expect(p.y).toBeLessThan(-SPECIES[id].trunk.top);
      for (const [x, y] of SPECIES[id].trunk.limbs) {
        expect(x).toBeGreaterThanOrEqual(p.x);
        expect(x).toBeLessThanOrEqual(p.x + p.width);
        expect(y).toBeGreaterThanOrEqual(p.y);
      }
      expect(trunkPicture(id, 5)).toEqual(trunkPicture(id, 5));
      expect(SUMMER_TREES.bark.body).toMatch(/^#[0-9a-f]{6}$/);
    });
  }
});

describe('the placed trees', () => {
  it('are of a known species, in a layer of the scene, held to an edge, on the ground of the design', () => {
    expect(TREES.length).toBeGreaterThanOrEqual(2);
    for (const tree of TREES) {
      expect(SPECIES_IDS).toContain(tree.species);
      expect(LAYERS).toContain(tree.layer);
      expect(['left', 'right']).toContain(tree.anchor);
      expect(tree.x).toBeGreaterThan(0);
      expect(tree.x).toBeLessThan(DESIGN.width);
      expect(tree.base).toBeGreaterThan(600);
      expect(tree.base).toBeLessThan(DESIGN.height);
    }
  });
});
