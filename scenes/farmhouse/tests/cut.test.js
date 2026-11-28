import { describe, expect, it } from 'vitest';
import { clipRect, visibleParts } from '../game/cut.js';

const area = (list) => list.reduce((sum, r) => sum + r.w * r.h, 0);

describe('visibleParts', () => {
  const r = { x: 10, y: 20, w: 40, h: 44 };

  it('gives the whole rectangle when nothing stands in front', () => {
    expect(visibleParts(r, [])).toEqual([r]);
    expect(visibleParts(r, [{ x: 200, y: 200, w: 5, h: 5 }])).toEqual([r]);
  });

  it('leaves out a band across the top and a rail across the middle', () => {
    const parts = visibleParts(r, [
      { x: 0, y: 0, w: 100, h: 28 }, // the roof's edge: down to y 28
      { x: 0, y: 40, w: 100, h: 5 }, // a rail
    ]);
    expect(parts).toEqual([
      { x: 10, y: 28, w: 40, h: 12 },
      { x: 10, y: 45, w: 40, h: 19 },
    ]);
  });

  it('leaves out a column and the balusters, and the free area is the rectangle minus the obstacles', () => {
    const obstacles = [
      { x: 20, y: 0, w: 4, h: 100 }, // a column
      { x: 30, y: 30, w: 3, h: 10 }, // a baluster
      { x: 22, y: 50, w: 10, h: 4 }, // overlaps the column: counted once
    ];
    const parts = visibleParts(r, obstacles);
    expect(area(parts)).toBeCloseTo(40 * 44 - 4 * 44 - 3 * 10 - 8 * 4, 6);
    // No two parts overlap, and none is inside an obstacle.
    for (const a of parts) {
      for (const o of obstacles) expect(clipRect(a, o)).toBeNull();
      for (const b of parts) if (a !== b) expect(clipRect(a, b)).toBeNull();
    }
  });

  it('gives nothing when it is all covered, and joins the bands that have the same free spans', () => {
    expect(visibleParts(r, [{ x: 0, y: 0, w: 100, h: 100 }])).toEqual([]);
    // A column made of two obstacles one on the other leaves one piece each side of it, not two.
    const parts = visibleParts(r, [
      { x: 20, y: 30, w: 4, h: 4 },
      { x: 20, y: 34, w: 4, h: 4 },
    ]);
    expect(parts).toEqual([
      { x: 10, y: 20, w: 40, h: 10 },
      { x: 10, y: 30, w: 10, h: 8 },
      { x: 24, y: 30, w: 26, h: 8 },
      { x: 10, y: 38, w: 40, h: 26 },
    ]);
  });
});

describe('clipRect', () => {
  it('is the overlap, or null', () => {
    expect(clipRect({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 })).toEqual({
      x: 5,
      y: 5,
      w: 5,
      h: 5,
    });
    expect(clipRect({ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 5, w: 10, h: 10 })).toBeNull();
  });
});
