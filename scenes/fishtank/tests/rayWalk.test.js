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
      expect(seen.high).toBeLessThanOrEqual(cfg.fleeLift);
      expect(seen.turn).toBeLessThanOrEqual(cfg.fleeTurn * DT + 1e-9);
      // Both a good share of the ten minutes; and a glide ends, so it never pushes against a side for good.
      expect(resting).toBeGreaterThan(30 * 60);
      expect(resting).toBeLessThan(30 * 540);
      expect(longest).toBeLessThan(60);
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
    expect(right.lift).toBeGreaterThan(cfg.lift);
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
