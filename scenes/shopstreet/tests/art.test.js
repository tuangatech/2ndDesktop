import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { letteringWidth, lettering } from '../art/lettering.js';
import { walkers } from '../art/people.js';
import { streetLayers } from '../art/street.js';
import { picturesToSvg } from '../art/toSvg.js';
import { DESIGN, DOORS, LANE, LAMPS_X, LINES, PLANTING, SHOPS, TREES_X } from '../layout.js';

const OPS = new Set(['rect', 'ellipse', 'path', 'glow', 'clip']);
const HEX = /^#[0-9a-f]{6}$/;

/** Every colour string an operation uses (fills, strokes, gradient stops, glow). */
function coloursOf(op) {
  const out = [];
  const fill = (f) => {
    if (typeof f === 'string') out.push(f);
    else if (f) for (const [, c] of f.stops) out.push(c);
  };
  fill(op.fill);
  if (op.stroke) out.push(op.stroke);
  if (op.colour) out.push(op.colour);
  return out;
}

/** The box an operation covers: [left, top, right, bottom]. Path text is x y pairs (no arcs). */
function boxOf(op) {
  if (op.t === 'rect') return [op.x, op.y, op.x + op.w, op.y + op.h];
  if (op.t === 'ellipse' || op.t === 'glow')
    return [op.x - op.rx, op.y - op.ry, op.x + op.rx, op.y + op.ry];
  const nums = op.d.match(/-?\d+(?:\.\d+)?/g).map(Number);
  const xs = nums.filter((_, i) => i % 2 === 0);
  const ys = nums.filter((_, i) => i % 2 === 1);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

describe('the street layout', () => {
  it('has five shops side by side that cover the whole width', () => {
    expect(SHOPS).toHaveLength(5);
    let x = 0;
    for (const shop of SHOPS) {
      expect(shop.x).toBe(x);
      x += shop.w;
    }
    expect(x).toBe(DESIGN.width);
  });

  it('makes the floor above every shop tall (at least 250 units)', () => {
    for (const shop of SHOPS) expect(LINES.belt - shop.top).toBeGreaterThanOrEqual(250);
  });

  it('puts every door inside its shop, away from the shop edges', () => {
    for (const shop of SHOPS) {
      const door = DOORS[shop.id];
      expect(door.x - door.w / 2).toBeGreaterThan(shop.x + 22);
      expect(door.x + door.w / 2).toBeLessThan(shop.x + shop.w - 22);
    }
  });

  it('has three trees and three lamps only, and one narrow lane of road under a deep sidewalk', () => {
    expect(TREES_X).toHaveLength(3);
    expect(LAMPS_X).toHaveLength(3);
    expect(LINES.bottom - LINES.road).toBeLessThan(200);
    expect(LINES.curb - LINES.ground).toBeGreaterThanOrEqual(220);
  });

  it('keeps both walking lanes behind the planting line, so nobody walks into a tree or a lamp', () => {
    expect(LANE.far).toBeLessThan(LANE.near);
    expect(LANE.near + 50).toBeLessThan(PLANTING.lamp);
    expect(LANE.near + 50).toBeLessThan(PLANTING.tree);
    expect(PLANTING.tree).toBeLessThan(LINES.curb);
  });

  it('keeps the lamps and the trees apart', () => {
    for (const lamp of LAMPS_X)
      for (const tree of TREES_X) expect(Math.abs(lamp - tree)).toBeGreaterThan(45);
  });
});

describe('the street picture', () => {
  const layers = streetLayers();

  it('is the same every time', () => {
    expect(streetLayers()).toEqual(layers);
  });

  it('has its layers in a fixed order, back to front', () => {
    expect(layers.map((l) => l.id)).toEqual([
      'sky',
      'hills',
      'shops',
      'sidewalk',
      'road',
      'ground-leaves',
      'outside',
      'people',
      'curbside',
      'lamps',
      'trunks',
      'cars',
      'crowns',
      'falling-leaves',
    ]);
  });

  it('is made of known operations with finite numbers and plain colours, no pure white and no pure black', () => {
    for (const layer of layers) {
      expect(layer.ops.length).toBeGreaterThan(0);
      for (const op of layer.ops) {
        expect(OPS.has(op.t)).toBe(true);
        for (const key of ['x', 'y', 'w', 'h', 'rx', 'ry', 'alpha']) {
          if (op[key] !== undefined) expect(Number.isFinite(op[key])).toBe(true);
        }
        if (op.t === 'path') expect(op.d).not.toMatch(/NaN|undefined|Infinity/);
        for (const c of coloursOf(op)) {
          expect(c).toMatch(HEX);
          expect(['#000000', '#ffffff']).not.toContain(c);
        }
      }
    }
  });

  it('keeps every operation inside the design, apart from the sky and the hills and a tree at the edge', () => {
    // The sky glow and the rows of hill trees overrun the edges on purpose; the tree at the right edge is cut by it.
    const slack = {
      sky: Infinity,
      hills: Infinity,
      trunks: 120,
      crowns: 120,
      'falling-leaves': 120,
    };
    for (const layer of layers) {
      const s = slack[layer.id] ?? 10;
      for (const op of layer.ops) {
        const [l, t, r, b] = boxOf(op);
        const where = `${layer.id} ${JSON.stringify(op).slice(0, 80)}`;
        expect(l, where).toBeGreaterThanOrEqual(-s);
        expect(t, where).toBeGreaterThanOrEqual(-s);
        expect(r, where).toBeLessThanOrEqual(DESIGN.width + s);
        expect(b, where).toBeLessThanOrEqual(DESIGN.height + s);
      }
    }
  });

  it('draws the picture it drew before: one hash of the SVG', () => {
    // A change of the picture on purpose changes this hash: run `npm run street:preview`, look at the picture, and put
    // the new hash here in the same commit. A change that nobody meant shows up here.
    const hash = createHash('sha256')
      .update(picturesToSvg(layers, DESIGN))
      .digest('hex')
      .slice(0, 16);
    expect(hash).toBe('47a24f5cb8b65d0a');
  });

  it('draws as an SVG that has no broken numbers', () => {
    const svg = picturesToSvg(layers, DESIGN);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).not.toMatch(/NaN|undefined|Infinity/);
  });

  it('refuses an unknown operation', () => {
    expect(() => picturesToSvg([{ ops: [{ t: 'star' }] }], DESIGN)).toThrow(/unknown/);
  });
});

describe('the people', () => {
  const groups = walkers(LANE);

  it('has the three groups of the concept, two walking right and one walking left', () => {
    expect(groups.map((g) => [g.id, g.dir])).toEqual([
      ['couple', 1],
      ['woman-and-dog', 1],
      ['parents-and-stroller', -1],
    ]);
  });

  it('keeps every group on the sidewalk', () => {
    for (const g of groups) {
      expect(g.x).toBeGreaterThan(0);
      expect(g.x).toBeLessThan(DESIGN.width);
    }
  });
});

describe('the lettering', () => {
  it('is wider for a longer name and scales with the height', () => {
    expect(letteringWidth('OAK & IVY', 30)).toBeGreaterThan(letteringWidth('OAK', 30));
    expect(letteringWidth('OAK', 60)).toBeCloseTo(letteringWidth('OAK', 30) * 2, 5);
  });

  it('draws one path centred on the given x', () => {
    const op = lettering('HEARTH', 500, 100, 30, '#2f4a43');
    expect(op.t).toBe('path');
    const xs = op.d
      .match(/-?\d+(?:\.\d+)?/g)
      .map(Number)
      .filter((_, i) => i % 2 === 0); // the path text is x y pairs
    const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    expect(Math.abs(mid - 500)).toBeLessThan(15);
  });
});
