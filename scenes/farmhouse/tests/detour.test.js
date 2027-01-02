import { describe, expect, it } from 'vitest';
import { along, inPile, outOf, wayRound } from '../game/detour.js';

const PILE = { a: 60, b: 39 };
const straight = (from, to) => Math.hypot(to[0] - from[0], to[1] - from[1]);
/** Places all along a way, close together. */
const walk = (way) => Array.from({ length: 401 }, (_, i) => along(way, i / 400).at);

describe('the way round the pile', () => {
  it('is the straight line when that does not cross the pile', () => {
    for (const [from, to] of [
      [
        [-200, 80],
        [200, 60],
      ],
      [
        [-200, 0],
        [-61, 6],
      ],
      [
        [20, -40],
        [200, -40],
      ],
    ])
      expect(wayRound(from, to, PILE)).toEqual([from, to]);
  });

  it('goes round the pile from any side to any other, and never through it', () => {
    const places = [];
    for (let angle = 0; angle < 6.2; angle += 0.37)
      for (const far of [1.02, 1.6, 4])
        places.push([Math.cos(angle) * PILE.a * far, Math.sin(angle) * PILE.b * far]);
    // Collected and asserted once: an expect for each of a million points cost seconds.
    const through = [];
    const long = [];
    for (const from of places)
      for (const to of places) {
        const way = wayRound(from, to, PILE);
        expect(way[0]).toEqual(from);
        expect(way.at(-1)).toEqual(to);
        // a hair inside, where the curve is drawn as short straight pieces
        if (walk(way).some((p) => inPile(p, { a: 59.7, b: 38.8 }))) through.push([from, to]);
        // never more than half way round it on top of the straight line
        if (!(along(way, 1).length < straight(from, to) + Math.PI * PILE.a)) long.push([from, to]);
      }
    expect(through).toEqual([]);
    expect(long).toEqual([]);
  });

  it('passes the side that is shorter', () => {
    const front = walk(wayRound([-150, 10], [150, 10], PILE));
    expect(Math.max(...front.map((p) => p[1]))).toBeGreaterThanOrEqual(38);
    expect(Math.min(...front.map((p) => p[1]))).toBeGreaterThan(0);
  });

  it('steps out first when the pile is put down on the one that walks', () => {
    const way = wayRound([10, 5], [-150, 0], PILE);
    expect(way[0]).toEqual([10, 5]);
    expect(inPile(way[1], PILE)).toBe(false);
    expect(outOf([0, 0], PILE)).toEqual([0, 39]);
  });

  it('gives more room on one side when the oval is set forward', () => {
    const pile = { a: 60, b: 50, ahead: 11 };
    expect(inPile([0, 60], pile)).toBe(true);
    expect(inPile([0, -40], pile)).toBe(false);
    const way = walk(wayRound([-150, 30], [150, 30], pile));
    expect(Math.max(...way.map((p) => p[1]))).toBeGreaterThanOrEqual(60);
  });

  it('is measured by its length', () => {
    const way = [
      [0, 0],
      [30, 0],
      [30, 10],
    ];
    expect(along(way, 0)).toEqual({ at: [0, 0], heading: 0, length: 40 });
    expect(along(way, 0.5).at).toEqual([20, 0]);
    expect(along(way, 0.875)).toEqual({ at: [30, 5], heading: Math.PI / 2, length: 40 });
    expect(along(way, 1).at).toEqual([30, 10]);
  });
});
