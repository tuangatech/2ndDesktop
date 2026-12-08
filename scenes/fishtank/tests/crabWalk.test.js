import { describe, expect, it } from 'vitest';
import { crabCountFor, createCrab, isMoving, scuttle, stepCrab } from '../view/crabWalk.js';
import { visual } from '../view/visualConfig.js';

const cfg = visual.crab;
const WIDTH = 480; // units
const run = (crab, seconds, width = WIDTH, dt = 1 / 30) => {
  for (let t = 0; t < seconds; t += dt) stepCrab(crab, dt, width);
};

describe('crabs', () => {
  it('a tank has one or two crabs, the same on every launch', () => {
    const counts = new Set();
    for (let seed = 1; seed < 200; seed++) {
      const n = crabCountFor(seed);
      expect([1, 2]).toContain(n);
      expect(crabCountFor(seed)).toBe(n);
      counts.add(n);
    }
    expect(counts.size).toBe(2);
  });

  it('starts inside the margins, resting, and the same for the same seed', () => {
    const a = createCrab(7, 0, WIDTH);
    const { rng: _ignored, ...plain } = a;
    const { rng: _other, ...again } = createCrab(7, 0, WIDTH);
    expect(again).toEqual(plain);
    expect(a.mode).toBe('rest');
    expect(a.x).toBeGreaterThanOrEqual(cfg.margin);
    expect(a.x).toBeLessThanOrEqual(WIDTH - cfg.margin);
  });

  it('walks in bursts of about a second and rests 2 to 8 seconds in between', () => {
    const crab = createCrab(3, 0, WIDTH);
    const bursts = [];
    const rests = [];
    let mode = crab.mode;
    let since = 0;
    const dt = 1 / 60;
    for (let t = 0; t < 400; t += dt) {
      stepCrab(crab, dt, WIDTH);
      since += dt;
      if (crab.mode !== mode) {
        (mode === 'walk' ? bursts : rests).push(since);
        mode = crab.mode;
        since = 0;
      }
    }
    expect(bursts.length).toBeGreaterThan(20);
    for (const b of bursts) {
      expect(b).toBeGreaterThanOrEqual(cfg.walkSeconds[0] - 0.05);
      expect(b).toBeLessThanOrEqual(cfg.walkSeconds[1] + 0.05);
    }
    // The first rest of a crab is short, the others are 2 to 8 seconds.
    for (const r of rests.slice(1)) {
      expect(r).toBeGreaterThanOrEqual(cfg.restSeconds[0] - 0.05);
      expect(r).toBeLessThanOrEqual(cfg.restSeconds[1] + 0.05);
    }
  });

  it('never leaves the margins, even over a long run and a narrow tank', () => {
    for (const width of [300, 480, 1200]) {
      const crab = createCrab(11, 1, width);
      for (let t = 0; t < 2000; t += 0.5) {
        stepCrab(crab, 0.5, width);
        expect(crab.x).toBeGreaterThanOrEqual(cfg.margin);
        expect(crab.x).toBeLessThanOrEqual(Math.max(cfg.margin, width - cfg.margin));
      }
    }
  });

  it('one long step (a tank that was hidden) keeps it inside the tank and finite', () => {
    const crab = createCrab(5, 0, WIDTH);
    for (let i = 0; i < 20; i++) stepCrab(crab, 600, WIDTH);
    expect(Number.isFinite(crab.x)).toBe(true);
    expect(crab.x).toBeGreaterThanOrEqual(cfg.margin);
    expect(crab.x).toBeLessThanOrEqual(WIDTH - cfg.margin);
  });

  it('a click makes it run a few steps away from the click, then rest', () => {
    const crab = createCrab(2, 0, WIDTH);
    crab.x = 200;
    scuttle(crab, 150); // the click is on its left
    expect(crab.dir).toBe(1);
    const start = crab.x;
    expect(isMoving(crab)).toBe(true);
    run(crab, cfg.scuttleSeconds * cfg.scuttleSteps + 0.2);
    expect(crab.x).toBeGreaterThan(start + 20);
    expect(crab.mode).toBe('rest');
    scuttle(crab, crab.x + 10); // a click on its right
    expect(crab.dir).toBe(-1);
  });

  it('a scuttle that reaches the wall stops there and does not run back', () => {
    const crab = createCrab(2, 0, WIDTH);
    crab.x = WIDTH - cfg.margin - 5;
    scuttle(crab, crab.x - 10);
    run(crab, 2);
    expect(crab.x).toBeLessThanOrEqual(WIDTH - cfg.margin);
    expect(crab.x).toBeGreaterThan(WIDTH - cfg.margin - 1);
    expect(crab.mode).toBe('rest');
  });

  it('is deterministic: the same seed walks the same way', () => {
    const a = createCrab(9, 0, WIDTH);
    const b = createCrab(9, 0, WIDTH);
    run(a, 120);
    run(b, 120);
    expect(a.x).toBe(b.x);
  });
});
