import { describe, expect, it } from 'vitest';
import { buildRayShape } from '../view/fish3d/rayShape.js';
import { createRay, startle, stepRay } from '../view/rayWalk.js';
import { visual } from '../view/visualConfig.js';

const cfg = visual.ray;
const DT = 1 / 30;
const WIDTH = 480;
const turnOf = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));

describe('the walk of the stingray', () => {
  it('rests and glides, stays inside the tank and never flips round', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const ray = createRay(seed, WIDTH);
      // The extremes are collected and checked once: an expect per step is far too slow.
      const seen = { left: Infinity, right: -Infinity, low: Infinity, high: -Infinity, turn: 0 };
      let resting = 0;
      let longest = 0;
      let glide = 0;
      let yaw = ray.yaw;
      for (let i = 0; i < 30 * 600; i++) {
        stepRay(ray, DT, WIDTH);
        if (ray.mode === 'rest') resting++;
        glide = ray.mode === 'rest' ? 0 : glide + DT;
        longest = Math.max(longest, glide);
        seen.left = Math.min(seen.left, ray.x);
        seen.right = Math.max(seen.right, ray.x);
        seen.low = Math.min(seen.low, ray.lift);
        seen.high = Math.max(seen.high, ray.lift);
        seen.turn = Math.max(seen.turn, turnOf(yaw, ray.yaw));
        yaw = ray.yaw;
      }
      expect(seen.left).toBeGreaterThanOrEqual(cfg.margin);
      expect(seen.right).toBeLessThanOrEqual(WIDTH - cfg.margin);
      expect(seen.low).toBeGreaterThanOrEqual(0);
      expect(seen.high).toBeLessThanOrEqual(cfg.lift[1]);
      // It swims well up into the water, not only along the sand (DEC-122).
      expect(seen.high).toBeGreaterThan(cfg.lift[1] * 0.6);
      expect(seen.turn).toBeLessThanOrEqual(cfg.fleeTurn * DT + 1e-9);
      // Both a good share of the ten minutes; and a glide ends, so it never pushes against a side for good.
      expect(resting).toBeGreaterThan(30 * 60);
      expect(resting).toBeLessThan(30 * 540);
      expect(longest).toBeLessThan(60);
    }
  });

  it('rises and sinks while it swims, no faster than it can, and rests on the sand', () => {
    const ray = createRay(6, WIDTH);
    let last = 0;
    let way = 0;
    let reversals = 0;
    let fastest = 0;
    let highestRest = 0;
    let steepest = 0;
    let over = 0;
    for (let i = 0; i < 30 * 600; i++) {
      stepRay(ray, DT, WIDTH, 120);
      const moved = ray.lift - last;
      last = ray.lift;
      fastest = Math.max(fastest, Math.abs(moved) / DT);
      steepest = Math.max(steepest, Math.abs(ray.pitch));
      if (ray.mode === 'rest') highestRest = Math.max(highestRest, ray.lift);
      else if (Math.abs(moved) > 0.1) {
        if (way && Math.sign(moved) !== way) reversals++;
        way = Math.sign(moved);
      }
      over = Math.max(over, ray.lift);
    }
    expect(over).toBeLessThanOrEqual(120);
    expect(reversals).toBeGreaterThan(40);
    expect(fastest).toBeLessThanOrEqual(cfg.climb + 1e-6);
    expect(highestRest).toBeLessThan(1.5);
    expect(steepest).toBeGreaterThan(0.1);
    expect(steepest).toBeLessThanOrEqual(cfg.pitchMax);
  });

  it('always comes down to rest, at any frame time and when the tank gets narrower', () => {
    // Each of these once hung just above the sand, or at the side of a narrowed tank, until it was clicked.
    const cases = [
      { seed: 3, width: 569, dt: DT },
      { seed: 9, width: 240, dt: DT },
      { seed: 1, width: 569, dt: 0.1 },
      { seed: 4, width: 900, dt: DT, narrowTo: 320 },
    ];
    for (const { seed, width, dt, narrowTo } of cases) {
      const ray = createRay(seed, width);
      let glide = 0;
      let longest = 0;
      for (let i = 0; i < 1200 / dt; i++) {
        stepRay(ray, dt, narrowTo && i * dt > 40 ? narrowTo : width, 190);
        glide = ray.mode === 'rest' ? 0 : glide + dt;
        longest = Math.max(longest, glide);
      }
      expect(longest, `seed ${seed}, width ${width}, dt ${dt}`).toBeLessThan(120);
    }
  });

  it('takes off away from a click, and the other way when a side is in the way', () => {
    const run = (x, fromX) => {
      const ray = createRay(4, WIDTH);
      ray.x = x;
      startle(ray, fromX, WIDTH);
      for (let i = 0; i < 60; i++) stepRay(ray, DT, WIDTH);
      return ray;
    };
    const right = run(240, 230);
    expect(right.x).toBeGreaterThan(260);
    expect(right.lift).toBeGreaterThan(cfg.lift[0]);
    expect(run(240, 250).x).toBeLessThan(220);
    // At the left side and clicked from the right: it goes right, past the click.
    expect(run(cfg.margin, cfg.margin + 5).x).toBeGreaterThan(cfg.margin + 20);
  });

  it('is the same ray in the same tank, and copes with a very long step', () => {
    expect(createRay(9, WIDTH).x).toBe(createRay(9, WIDTH).x);
    const ray = createRay(9, WIDTH);
    for (let i = 0; i < 200; i++) stepRay(ray, 5, WIDTH);
    expect(Number.isFinite(ray.x + ray.lift + ray.yaw + ray.speed)).toBe(true);
  });
});

describe('the stingray on the sand (DEC-228)', () => {
  /** Runs until `done`, at most `seconds`; returns every puff it raised on the way. */
  const until = (ray, done, seconds = 600) => {
    const puffs = [];
    for (let i = 0; i < seconds / DT && !done(ray); i++) {
      stepRay(ray, DT, WIDTH);
      if (ray.puff) puffs.push(ray.puff);
    }
    expect(done(ray)).toBeTruthy();
    return puffs;
  };

  it('noses along the sand, slowly, its nose down, raising a puff now and then', () => {
    const ray = createRay(6, WIDTH);
    until(ray, (r) => r.mode === 'root');
    const from = ray.x;
    let highest = 0;
    let lowestNose = 0;
    let puffs = 0;
    let seconds = 0;
    while (ray.mode === 'root') {
      stepRay(ray, DT, WIDTH);
      seconds += DT;
      highest = Math.max(highest, ray.lift);
      lowestNose = Math.min(lowestNose, ray.pitch);
      if (ray.puff === 'nose') puffs++;
    }
    expect(ray.mode).toBe('rest');
    expect(seconds).toBeGreaterThanOrEqual(cfg.rootSeconds[0]);
    expect(highest).toBeLessThan(1.5);
    expect(lowestNose).toBeLessThan(-0.1);
    expect(puffs).toBeGreaterThanOrEqual(4);
    expect(Math.abs(ray.x - from)).toBeLessThanOrEqual(cfg.rootSpeed * seconds + 1);
  });

  it('digs itself in, lies still under the sand, and shakes it off as it swims away', () => {
    const ray = createRay(6, WIDTH);
    until(ray, (r) => r.mode === 'bury');
    const dug = until(ray, (r) => r.sunk === 1);
    expect(dug.filter((puff) => puff === 'dig').length).toBeGreaterThanOrEqual(4);
    const at = ray.x;
    until(ray, (r) => r.time > cfg.digSeconds + 4);
    const still = ray.phase;
    until(ray, (r) => r.time > cfg.digSeconds + 6);
    expect(ray).toMatchObject({ mode: 'bury', sunk: 1, phase: still });
    expect(ray.x).toBeCloseTo(at, 3);
    const out = until(ray, (r) => r.mode === 'glide');
    expect(out).toEqual(['shake']);
    until(ray, (r) => r.sunk === 0, 2);
  });

  it('never stays buried after a click', () => {
    // Clicked at the start of the digging, half way down and long after.
    for (const after of [0.2, cfg.digSeconds / 2, cfg.digSeconds + 5]) {
      const ray = createRay(6, WIDTH);
      until(ray, (r) => r.mode === 'bury' && r.time > after);
      const sunk = ray.sunk;
      startle(ray, ray.x - 5, WIDTH);
      const puffs = [];
      for (let i = 0; i < 2 / DT; i++) {
        stepRay(ray, DT, WIDTH);
        if (ray.puff) puffs.push(ray.puff);
      }
      expect(ray.sunk, `clicked after ${after} s`).toBe(0);
      expect(ray.mode).not.toBe('bury');
      expect(puffs).toEqual(sunk > 0.2 ? ['shake'] : []);
    }
  });

  it('does it now and then, with plain swimming in between, and both kinds come', () => {
    const starts = [];
    for (let seed = 1; seed <= 5; seed++) {
      const ray = createRay(seed, WIDTH);
      let plain = 0;
      let mode = ray.mode;
      for (let i = 0; i < 1800 / DT; i++) {
        stepRay(ray, DT, WIDTH);
        if (ray.mode !== mode && (ray.mode === 'root' || ray.mode === 'bury')) {
          starts.push({ mode: ray.mode, plain });
          plain = 0;
        }
        mode = ray.mode;
        if (mode === 'rest' || mode === 'glide') plain += DT;
      }
    }
    for (const { plain } of starts) expect(plain).toBeGreaterThanOrEqual(cfg.activityFirst[0] - 1);
    expect(starts.filter((s) => s.mode === 'root').length).toBeGreaterThan(20);
    expect(starts.filter((s) => s.mode === 'bury').length).toBeGreaterThan(20);
  });
});

describe('the shape of the stingray', () => {
  it('is a disc about 1 long with a long tail, of finite numbers and whole triangles', () => {
    const shape = buildRayShape();
    const count = shape.parts.length;
    expect(shape.positions.length).toBe(count * 3);
    expect(shape.positions.every(Number.isFinite)).toBe(true);
    expect(shape.normals.every(Number.isFinite)).toBe(true);
    expect(shape.indices.every((i) => i < count)).toBe(true);
    const xs = [...shape.positions].filter((_, i) => i % 3 === 0);
    expect(Math.max(...xs)).toBeGreaterThan(0.49);
    expect(Math.min(...xs)).toBeLessThan(-1.15);
  });
});
