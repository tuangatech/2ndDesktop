import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FIELD, HERD, animalsAt, depthScale } from '../game/animals.js';
import { HORSE_LIFT } from '../game/gait.js';
import { START, at, byId, ctx } from './animals-helpers.js';

describe('R6 the herd', () => {
  it('is always seven animals in three kinds: two horses (brown and beige), two cows and three sheep', () => {
    expect(HERD).toHaveLength(7);
    const count = (kind) => HERD.filter((a) => a.kind === kind).length;
    expect([count('horse'), count('cow'), count('sheep')]).toEqual([2, 2, 3]);
    expect(HERD.filter((a) => a.kind === 'horse').map((a) => a.coat)).toEqual(['brown', 'beige']);
    for (let s = 0; s < 3 * 3600; s += 97) expect(at(s)).toHaveLength(7);
    expect(new Set(at(0).map((a) => a.id)).size).toBe(7);
  });

  it('are only in the field in front of the fence, at every moment of a day, also at night and in a storm', () => {
    for (const still of [0, 1]) {
      for (let s = 0; s < 24 * 3600; s += 181) {
        for (const a of at(s, { still })) {
          expect(a.depth).toBeGreaterThanOrEqual(FIELD.depthMin);
          expect(a.depth).toBeLessThanOrEqual(FIELD.depthMax);
          expect(a.x).toBeGreaterThanOrEqual(FIELD.xMin);
          expect(a.x).toBeLessThanOrEqual(FIELD.xMax);
        }
      }
    }
  });

  it('stay out of the icon strip when the scene gives bounds', () => {
    for (let s = 0; s < 3600; s += 17) {
      for (const a of at(s, { bounds: { xMin: 0.2, xMax: 0.95 } }))
        expect(a.x).toBeGreaterThanOrEqual(0.2);
    }
  });
});

describe('R6 the horses and cows do not stand on each other on any screen shape', () => {
  // The homes are shares of the width that is on the screen (`bounds`), so the same spacing holds on 16:9, 4:3 and 21:9.
  // Half widths and heights of the pictures at scale 1, and how much of them may touch before it counts as an overlap.
  const HALF = { horse: 80, cow: 75 };
  const TALL = { horse: 120 + HORSE_LIFT, cow: 95 };
  const SHAPES = [
    { xMin: 0.186, xMax: 0.814 },
    { xMin: 0.3, xMax: 0.7 },
    { xMin: 0.12, xMax: 0.88 },
  ];
  it('a horse and a cow are almost never drawn on top of each other', () => {
    for (const bounds of SHAPES) {
      let samples = 0;
      let hits = 0;
      // A sample every five minutes: a stride of one, two or three minutes gave the same hit rates (0 and 1.5% against
      // limits of 5% and 12%), so the sweep is no looser for being five times shorter.
      for (let s = 0; s < 3 * 24 * 3600; s += 300) {
        samples++;
        const big = at(s, { bounds }).filter((a) => a.kind !== 'sheep');
        const hit = big.some((a, i) =>
          big.slice(i + 1).some((b) => {
            const dx = Math.abs(a.x - b.x) * 2100;
            const wide = (HALF[a.kind] * a.scale + HALF[b.kind] * b.scale) * 0.8;
            const front = a.depth > b.depth ? a : b;
            const dy = Math.abs(a.depth - b.depth) * 185;
            return dx < wide && dy < TALL[front.kind] * front.scale * 0.6;
          }),
        );
        if (hit) hits++;
      }
      expect(hits / samples).toBeLessThan(bounds.xMax - bounds.xMin < 0.5 ? 0.12 : 0.05); // a 4:3 window is crowded
    }
  });
});

describe('R7 near and far', () => {
  it('the size follows the depth: about 0.7 at the fence to 1.05 at the nearest they go', () => {
    expect(depthScale(0.35)).toBeCloseTo(0.85, 2); // the barn's depth: as it was
    expect(depthScale(FIELD.depthMax) / depthScale(FIELD.depthMin)).toBeGreaterThan(1.4);
    expect(depthScale(FIELD.depthMax) / depthScale(FIELD.depthMin)).toBeLessThan(1.7); // it was 2.3 before DEC-153
    for (const a of at(1234)) expect(a.scale).toBeCloseTo(depthScale(a.depth), 10);
    const all = Array.from({ length: 500 }, (_, i) => at(i * 173).map((a) => a.scale)).flat();
    expect(Math.min(...all)).toBeGreaterThanOrEqual(0.66);
    expect(Math.max(...all)).toBeLessThanOrEqual(1.1);
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(0.25); // they really use the depth
  });

  it('are listed back to front', () => {
    for (let s = 0; s < 2000; s += 53) {
      const depths = at(s).map((a) => a.depth);
      expect(depths).toEqual([...depths].sort((x, y) => x - y));
    }
  });

  it('face left or right only', () => {
    for (let s = 0; s < 5000; s += 41)
      for (const a of at(s)) expect(['left', 'right']).toContain(a.facing);
  });
});

describe('R8 behaviour', () => {
  it('graze, wander and stand, and all of them are seen over a day; only a sheep lies down (DEC-142)', () => {
    const poses = new Set();
    for (let s = 0; s < 6 * 3600; s += 7)
      for (const a of at(s)) {
        poses.add(a.pose);
        if (a.pose === 'lie') expect(a.kind).toBe('sheep');
        expect(a.lie > 0).toBe(a.pose === 'lie');
      }
    expect([...poses].sort()).toEqual(['graze', 'lie', 'stand', 'walk']);
  });

  it('a sheep lies down now and then where it stands, gets up, and walks back to the flock (DEC-142)', () => {
    let lying = 0;
    let samples = 0;
    let spells = 0;
    const was = {};
    for (let s = 0; s < 6 * 3600; s += 2) {
      for (const a of at(s).filter((b) => b.kind === 'sheep')) {
        samples++;
        if (a.pose === 'lie') lying++;
        const down = a.lie > 0;
        if (down && !was[a.id]) spells++;
        if (down && was[a.id]) {
          // It does not move while it is down.
          expect(Math.abs(a.x - was[a.id].x)).toBeLessThan(1e-9);
        }
        was[a.id] = down ? a : null;
      }
    }
    // Every now and then: some spells an hour, a small share of the time.
    expect(spells).toBeGreaterThan(6 * 3);
    expect(lying / samples).toBeGreaterThan(0.02);
    expect(lying / samples).toBeLessThan(0.2);
  });

  it('hay gets a lying sheep up', () => {
    let seen = false;
    for (let s = 0; s < 3 * 3600 && !seen; s += 5) {
      const sheep = at(s).find((a) => a.pose === 'lie' && a.lie === 1);
      if (!sheep) continue;
      seen = true;
      const ms = START + s * 1000;
      const hay = animalsAt(ms, ctx({ hayStartedAt: ms - 5000 })).find((a) => a.id === sheep.id);
      expect(hay.lie).toBe(0);
      expect(hay.pose).not.toBe('lie');
    }
    expect(seen).toBe(true);
  });

  it('are a function of the time and the seed: the same moment gives the same herd, another seed another herd', () => {
    expect(at(5000)).toEqual(at(5000));
    expect(animalsAt(START, ctx({ seed: 1 }))).not.toEqual(animalsAt(START, ctx({ seed: 2 })));
  });

  it('a gap of any length lands in the right place at once: nothing is added up frame by frame', () => {
    const direct = at(8 * 3600);
    let frames;
    for (let s = 0; s <= 8 * 3600; s += 600) frames = at(s); // a scene that ran, sampled
    expect(frames).toEqual(at(8 * 3600));
    expect(direct).toEqual(frames);
  });

  it('move continuously and slowly: no jump in a tenth of a second, and a walk is never faster than a trot', () => {
    // Ground covered, in design units (the field is 2100 wide and 185 deep). On a 16:9 screen the animals' part of the width
    // is 1320 units, what a share of the width stands for in the rules (`NOMINAL`); a wider screen makes the same walk longer.
    const bounds = { xMin: 0.186, xMax: 0.814 };
    const ground = (a, b) => Math.hypot((a.x - b.x) * 2100, (a.depth - b.depth) * 185);
    let last = byId(at(0, { bounds }));
    let fastest = 0;
    for (let ms = 100; ms <= 20 * 60 * 1000; ms += 100) {
      const now = byId(animalsAt(START + ms, ctx({ bounds })));
      for (const id of Object.keys(now)) {
        const d = ground(now[id], last[id]);
        fastest = Math.max(fastest, d / 0.1);
      }
      last = now;
    }
    // No jump and no walk faster than a trot: design units per second; a horse walks at 30, a flock at 26.
    expect(fastest).toBeLessThan(95);
  });

  it('the three sheep stay in a loose flock', () => {
    for (let s = 0; s < 3 * 3600; s += 113) {
      const sheep = at(s).filter((a) => a.kind === 'sheep');
      const xs = sheep.map((a) => a.x);
      const ds = sheep.map((a) => a.depth);
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.3);
      expect(Math.max(...ds) - Math.min(...ds)).toBeLessThan(0.5);
    }
  });

  it('at night and in a storm they stand still: they go to resting places, and all stand (the sheep lie, DEC-142)', () => {
    for (const a of at(0, { still: 1 })) expect(a.pose).toBe(a.kind === 'sheep' ? 'lie' : 'stand');
    // a resting herd does not move through the night: the same resting places all day
    const place = (animals) => animals.map(({ id, x, depth }) => ({ id, x, depth }));
    expect(place(at(0, { still: 1 }))).toEqual(place(at(6 * 3600, { still: 1 })));
    const calm = byId(at(100, { still: 0 }));
    const resting = byId(at(100, { still: 1 }));
    expect(Object.keys(calm).some((id) => calm[id].x !== resting[id].x)).toBe(true);
  });
});

describe('the rules stay pure', () => {
  it('no file of game/ imports Pixi, the page or the host (only `shared/` and its own folder, since 2026-12-22)', () => {
    const dir = fileURLToPath(new URL('../game/', import.meta.url));
    for (const name of [
      'animals.js',
      'clockRules.js',
      'detour.js',
      'flowering.js',
      'hash.js',
      'season.js',
    ]) {
      const source = readFileSync(dir + name, 'utf8');
      const imports = [...source.matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1]);
      for (const from of imports)
        expect(from.startsWith('./') || from.startsWith('../../../shared/')).toBe(true);
      expect(source).not.toMatch(/Date\.now|new Date\(|performance\.now|Math\.random/);
    }
  });
});
