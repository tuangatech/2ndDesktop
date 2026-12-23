import { describe, expect, it } from 'vitest';
import { SHAPES, leafOutline, leafPath } from '../art/leaves.js';
import { SUMMER_TREES } from '../art/palette.js';
import { blobsOf } from '../art/clusters.js';
import { RESOLUTION, SPECIES, TREES, crownBox, crownPicture, trunkPicture } from '../art/trees.js';
import { DESIGN } from '../layout.js';
import { LAYERS } from '../index.js';

const SPECIES_IDS = Object.keys(SPECIES);
const MAPLES = SPECIES_IDS.filter((id) => SPECIES[id].crown);
const CLUSTERS = SPECIES_IDS.filter((id) => SPECIES[id].cluster);

describe('the leaf outlines', () => {
  for (const kind of SHAPES) {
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

  it('differ from one kind to another', () => {
    const all = SHAPES.map((k) => JSON.stringify(leafOutline(k)));
    expect(new Set(all).size).toBe(SHAPES.length);
    expect(SHAPES).toEqual(['sugar', 'red', 'oval', 'birch', 'fan']);
  });
});

describe('the maples’ crowns', () => {
  for (const id of MAPLES) {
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

describe('the clustered crowns', () => {
  for (const id of CLUSTERS) {
    const { cluster, colours, trunk } = SPECIES[id];

    it(`of the ${id} have leaves of their own shape and tones, inside their box`, () => {
      const picture = crownPicture(id, 5);
      const blobs = blobsOf(cluster, trunk);
      const total = blobs.reduce((sum, b) => sum + b.leaves, 0);
      const mass = cluster.mass ? blobs.length : 0;
      expect(picture.ops).toHaveLength(mass + total);
      const used = new Set(picture.ops.slice(mass).map((op) => op.fill));
      for (const tone of used) expect(colours.leaves).toContain(tone);
      expect(used.size).toBeGreaterThanOrEqual(4);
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

    it(`of the ${id} are the same for the same seed, lose the same leaves first and are small textures`, () => {
      expect(crownPicture(id, 5)).toEqual(crownPicture(id, 5));
      expect(crownPicture(id, 5).ops).not.toEqual(crownPicture(id, 6).ops);
      const mass = cluster.mass ? blobsOf(cluster, trunk).length : 0;
      const full = crownPicture(id, 5).ops.slice(mass);
      const half = crownPicture(id, 5, 0.5).ops.slice(mass);
      expect(half.length).toBeGreaterThan(full.length * 0.4);
      expect(half.length).toBeLessThan(full.length * 0.6);
      const all = new Set(full.map((op) => op.d));
      for (const op of half) expect(all.has(op.d)).toBe(true);
      expect(crownPicture(id, 5, 0).ops).toHaveLength(mass);
      const p = crownPicture(id, 5);
      expect(p.pixelWidth * p.pixelHeight * 4).toBeLessThan(1_000_000);
    });
  }

  it('make a dogwood of flat tiers, a birch of tufts and a ginkgo of clusters on its limbs', () => {
    const wide = (id) => crownBox(id).width / crownBox(id).height;
    expect(wide('dogwood')).toBeGreaterThan(1.4); // low and wide
    expect(wide('birch')).toBeLessThan(0.8); // tall and slim
    const { cluster, trunk } = SPECIES.ginkgo;
    expect(blobsOf(cluster, trunk)).toHaveLength(trunk.limbs.length * cluster.along.length + 1);
  });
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
    expect(TREES.length).toBeGreaterThanOrEqual(5);
    expect(new Set(TREES.map((t) => t.species)).size).toBe(SPECIES_IDS.length); // all five leafy trees stand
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
