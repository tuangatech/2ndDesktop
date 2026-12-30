import { describe, expect, it } from 'vitest';
import { SHAPES, leafOutline, leafPath } from '../art/leaves.js';
import { CONIFER_COLOURS as K, SUMMER_TREES } from '../art/palette.js';
import { blobsOf } from '../art/clusters.js';
import { CONIFERS, coniferPicture } from '../art/conifers.js';
import {
  RESOLUTION,
  SPECIES,
  TREES,
  crownBox,
  crownPicture,
  shapeOf,
  treePictures,
  hasWood,
  trunkPicture,
} from '../art/trees.js';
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
    const { crown, colours } = shapeOf(id, 5); // the shape of the tree of seed 5

    it(`of the ${id} maple has its leaves, in five tones, inside its box`, () => {
      const picture = crownPicture(id, 5);
      expect(picture.ops).toHaveLength(1 + crown.leaves); // the mass and the leaves
      expect(picture.ops[0].fill).toBe(colours.mass);
      const used = new Set(picture.ops.slice(1).map((op) => op.fill));
      for (const tone of used) expect(colours.leaves).toContain(tone);
      expect(used.size).toBe(5);
      const box = crownBox(id, 5);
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
    const { cluster, colours, trunk } = shapeOf(id, 5);

    it(`of the ${id} have leaves of their own shape and tones, inside their box`, () => {
      const picture = crownPicture(id, 5);
      const blobs = blobsOf(cluster, trunk);
      const total = blobs.reduce((sum, b) => sum + b.leaves, 0);
      const mass = cluster.mass ? blobs.length : 0;
      expect(picture.ops).toHaveLength(mass + total);
      const used = new Set(picture.ops.slice(mass).map((op) => op.fill));
      for (const tone of used) expect(colours.leaves).toContain(tone);
      expect(used.size).toBeGreaterThanOrEqual(4);
      const box = crownBox(id, 5);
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
  for (const id of SPECIES_IDS.filter(hasWood)) {
    it(`of the ${id} maple stand on the ground, reach the limbs' ends and are the same for a seed`, () => {
      const p = trunkPicture(id, 5);
      expect(p.y + p.height).toBeGreaterThanOrEqual(0); // down to the ground
      expect(p.y).toBeLessThan(-shapeOf(id, 5).trunk.top);
      for (const [x, y] of shapeOf(id, 5).trunk.limbs) {
        expect(x).toBeGreaterThanOrEqual(p.x);
        expect(x).toBeLessThanOrEqual(p.x + p.width);
        expect(y).toBeGreaterThanOrEqual(p.y);
      }
      expect(trunkPicture(id, 5)).toEqual(trunkPicture(id, 5));
      expect(SUMMER_TREES.bark.body).toMatch(/^#[0-9a-f]{6}$/);
    });
  }
});

describe('the conifers', () => {
  for (const id of Object.keys(CONIFERS)) {
    it(`${id} is one picture standing on the ground, the same for a seed`, () => {
      const p = coniferPicture(id, 5);
      expect(p.ops.length).toBeGreaterThan(2);
      expect(p.y + p.height).toBeGreaterThanOrEqual(0); // reaches the ground
      expect(p.y + p.height).toBeLessThanOrEqual(4);
      expect(p.x + p.width / 2).toBeCloseTo(0, 6); // centred on the trunk's axis
      expect(p.pixelWidth * p.pixelHeight * 4).toBeLessThan(1_000_000);
      expect(coniferPicture(id, 5)).toEqual(coniferPicture(id, 5));
      expect(treePictures(id, 5)).toHaveLength(1);
    });
  }

  it('make a spruce as tall as it says, one skirt of boughs a tier, and a pine with its clumps', () => {
    for (const id of ['spruce-tall', 'spruce-mid', 'spruce-small']) {
      const p = coniferPicture(id, 5);
      expect(-p.y).toBeCloseTo(CONIFERS[id].height + 2, 6);
      // a tier is a skirt in the shade tone, with a finger at the end of each bough and a notch between (at least 8 points)
      const skirts = p.ops.filter((o) => o.t === 'path' && o.fill === K[CONIFERS[id].tone].shade);
      expect(skirts).toHaveLength(CONIFERS[id].tiers);
      for (const skirt of skirts) expect(skirt.d.match(/[ML]/g).length).toBeGreaterThanOrEqual(8);
    }
    // a pad is nineteen lobes (six dark, six body, four lit, three bright), the limbs and the trunk come before them
    const pine = coniferPicture('pine', 5);
    expect(pine.ops.filter((o) => o.t === 'ellipse')).toHaveLength(19 * CONIFERS.pine.pads.length);
    expect(treePictures('sugar', 5)).toHaveLength(2); // a leafy tree is a trunk and a crown
  });

  it('draw every path with absolute commands, as the snow copy of a tree moves only those', () => {
    for (const id of Object.keys(CONIFERS)) {
      for (const op of coniferPicture(id, 5).ops.filter((o) => o.t === 'path'))
        expect(op.d).toMatch(/^[MLQCZ0-9 .\-e]+$/);
    }
  });
});

describe('the shape of a tree', () => {
  for (const id of SPECIES_IDS) {
    it(`of a ${id} comes from its seed: the same seed, the same shape, another seed, another one`, () => {
      expect(shapeOf(id, 5)).toEqual(shapeOf(id, 5));
      expect(shapeOf(id, 5)).not.toEqual(shapeOf(id, 6));
      expect(shapeOf(id)).toBe(SPECIES[id]); // no seed: the species' own shape
      expect(crownBox(id, 5)).not.toEqual(crownBox(id, 6));
      expect(crownBox(id, 5)).toEqual(crownBox(id, 5));
    });

    it(`of a ${id} stays close to its species' (a tenth or so wider, taller, a little shifted)`, () => {
      const base = crownBox(id);
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
        const box = crownBox(id, seed);
        expect(box.width / base.width).toBeGreaterThan(0.8);
        expect(box.width / base.width).toBeLessThan(1.25);
        expect(box.height / base.height).toBeGreaterThan(0.8);
        expect(box.height / base.height).toBeLessThan(1.25);
      }
    });
  }
});

describe('the placed trees', () => {
  it('are of a known kind, in a layer of the scene, held to an edge, on a bank of the design', () => {
    expect(TREES.length).toBeGreaterThanOrEqual(16);
    const kinds = new Set(TREES.map((t) => t.species));
    for (const id of SPECIES_IDS) expect(kinds.has(id)).toBe(true); // all five leafy trees stand
    expect(kinds.has('pine') && kinds.has('spruce-tall') && kinds.has('spruce-small')).toBe(true);
    for (const tree of TREES) {
      expect(SPECIES_IDS.includes(tree.species) || tree.species in CONIFERS).toBe(true);
      expect(LAYERS).toContain(tree.layer);
      expect(['trees-back', 'trees-front']).toContain(tree.layer);
      expect(['left', 'right']).toContain(tree.anchor);
      expect(tree.x).toBeGreaterThan(0);
      expect(tree.x).toBeLessThan(DESIGN.width);
      expect(tree.sink).toBeGreaterThan(0);
      expect(tree.scale).toBeGreaterThan(0.4);
    }
    // a bank's trees stand on its own side of the picture
    for (const tree of TREES)
      expect(tree.anchor === 'left' ? tree.x < 700 : tree.x > 1180).toBe(true);
  });

  it('are not so small in front that a young tree reads as a shrub (DEC-239)', () => {
    const front = TREES.filter((t) => SPECIES_IDS.includes(t.species) && !t.behind);
    expect(front.length).toBeGreaterThan(5);
    for (const tree of front) expect(tree.scale).toBeGreaterThanOrEqual(0.65);
  });

  it('differ from their twins: a tree of a shared picture is mirrored, stretched or darkened, and no two stand alike', () => {
    for (const tree of TREES) {
      expect(tree.stretch ?? 1).toBeGreaterThan(0.85);
      expect(tree.stretch ?? 1).toBeLessThan(1.2);
      if (tree.shade !== undefined)
        for (const shift of [16, 8, 0])
          expect((tree.shade >> shift) & 0xff).toBeGreaterThanOrEqual(0xd8); // a tone, not a night
      expect(Math.abs(tree.lean ?? 0)).toBeLessThan(0.1);
    }
    // two trees of one picture never look the same
    const twins = new Map();
    for (const tree of TREES) {
      const key = `${tree.species}:${tree.seed}`;
      const look = JSON.stringify([tree.scale, tree.stretch ?? 1, !!tree.flip, tree.shade ?? 0]);
      const seen = twins.get(key) ?? [];
      expect(seen).not.toContain(look);
      twins.set(key, [...seen, look]);
    }
  });

  it('all stand on the right bank: the lake has no bank on the left, and the ginkgo, which only that bank had, is kept', () => {
    expect(TREES.every((t) => t.anchor === 'right')).toBe(true);
    expect(TREES.some((t) => t.species === 'ginkgo')).toBe(true);
    expect(new Set(TREES.map((t) => t.species))).toEqual(
      new Set([
        'spruce-tall',
        'spruce-tall-light',
        'spruce-mid',
        'spruce-small',
        'pine',
        'red',
        'sugar',
        'ginkgo',
        'birch',
        'dogwood',
        'shrub',
      ]),
    );
  });

  it('stand with their feet inside the bank: the same species and seed share one picture', () => {
    const keys = TREES.map((t) => `${t.species}:${t.seed}`);
    expect(new Set(keys).size).toBeLessThan(keys.length); // some pictures are shared
  });
});

describe('the maples’ puffs', () => {
  for (const id of MAPLES) {
    it(`of the ${id} maple are nine, in one dark mass, and share all the leaves`, () => {
      const picture = crownPicture(id, 5);
      expect(picture.ops[0].d.match(/Z/g)).toHaveLength(9); // one subpath for every puff
      const leaves = picture.ops.slice(1);
      expect(leaves).toHaveLength(shapeOf(id, 5).crown.leaves);
    });
  }
});
