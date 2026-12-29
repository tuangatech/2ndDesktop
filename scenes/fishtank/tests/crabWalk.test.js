import { describe, expect, it } from 'vitest';
import {
  crabCountFor,
  createCrab,
  isMoving,
  keepOff,
  scuttle,
  stepCrab,
} from '../view/crabWalk.js';
import { createCrabShape, legPose, LOWER, STRIDE, UPPER } from '../view/fish3d/crabShape.js';
import { DEPTH_GL, DEPTH_UNITS } from '../view/fish3d/heading.js';
import { buildReef, ROCKS } from '../view/reef3d/reefPlan.js';
import { createRay, stepRay } from '../view/rayWalk.js';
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
    const b = createCrab(7, 0, WIDTH);
    expect([b.x, b.dir, b.timer]).toEqual([a.x, a.dir, a.timer]);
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

const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('the legs of the crab (DEC-122)', () => {
  // Every pose of two whole cycles of steps, walking and coming to a stop.
  const poses = [];
  for (let amp = 0; amp <= 1; amp += 0.25)
    for (let cycle = -1; cycle <= 1; cycle += 0.01) poses.push(legPose(cycle, amp));

  it('has eight legs whose bones keep their length and whose knees point up', () => {
    expect(poses[0]).toHaveLength(8);
    let worst = 0;
    let lowestKnee = Infinity;
    for (const leg of poses.flat()) {
      worst = Math.max(worst, Math.abs(length(leg.hip, leg.knee) - UPPER));
      worst = Math.max(worst, Math.abs(length(leg.knee, leg.foot) - LOWER));
      lowestKnee = Math.min(lowestKnee, leg.knee[1] - leg.hip[1]);
    }
    expect(worst).toBeLessThan(1e-3);
    expect(lowestKnee).toBeGreaterThan(0);
  });

  it('keeps at least four feet on the sand and never one under it', () => {
    for (const legs of poses) {
      expect.soft(legs.filter((l) => l.foot[1] < 1e-9).length >= 4).toBe(true);
    }
    expect(Math.min(...poses.flat().map((l) => l.foot[1]))).toBeGreaterThanOrEqual(-1e-9);
    expect(Math.max(...poses.flat().map((l) => l.foot[1]))).toBeGreaterThan(0.08);
  });

  it('does not slide a foot that is down, whichever way it walks', () => {
    // A cycle of steps covers 4 strides of ground: the foot goes back under the body as fast as the body goes on.
    const step = 0.01;
    for (const way of [1, -1]) {
      let worst = 0;
      for (let cycle = 0; cycle < 1; cycle += step) {
        const before = legPose(cycle, 1);
        const after = legPose(cycle + way * step, 1);
        const travelled = way * step * 4 * STRIDE;
        before.forEach((leg, i) => {
          if (leg.foot[1] > 1e-9 || after[i].foot[1] > 1e-9) return;
          const slid = after[i].foot[0] + travelled - leg.foot[0];
          // At the two ends of a step the foot turns, so only whole steps on the ground count.
          if (Math.abs(after[i].foot[0] - leg.foot[0]) > 3 * STRIDE * step)
            worst = Math.max(worst, Math.abs(slid));
        });
      }
      expect(worst).toBeLessThan(1e-9);
    }
  });

  it('stands still when it does not walk', () => {
    expect(legPose(0.13, 0).map((l) => l.foot)).toEqual(legPose(0.71, 0).map((l) => l.foot));
  });

  it('has a mesh of whole triangles that is posed in place', () => {
    const shape = createCrabShape();
    const count = shape.parts.length;
    expect(shape.positions.length).toBe(count * 3);
    expect(shape.indices.every((i) => i < count)).toBe(true);
    const { positions } = shape;
    const before = positions.slice();
    shape.pose(0.3, 1, 1);
    expect(shape.positions).toBe(positions);
    expect(positions.length).toBe(before.length);
    expect(positions.every(Number.isFinite) && shape.normals.every(Number.isFinite)).toBe(true);
    expect(positions.some((v, i) => Math.abs(v - before[i]) > 0.05)).toBe(true);
  });
});

describe('a crab and the stingray', () => {
  it('has room to get away from it on every side of the tank', () => {
    expect(cfg.margin).toBeGreaterThanOrEqual(visual.ray.margin + cfg.rayGap);
  });

  it('scuttles off when it is in the way, and only then', () => {
    const crab = createCrab(3, 0, WIDTH);
    keepOff(crab, crab.x + cfg.rayGap, WIDTH);
    expect(crab.mode).toBe('rest');
    keepOff(crab, crab.x + 10, WIDTH);
    expect([crab.mode, crab.dir]).toEqual(['scuttle', -1]);
  });

  it('runs past the stingray when it is trapped against a side', () => {
    const crab = createCrab(3, 0, WIDTH);
    for (const [at, rayX, way] of [
      [cfg.margin, cfg.margin + 20, 1],
      [WIDTH - cfg.margin, WIDTH - cfg.margin - 20, -1],
    ]) {
      crab.mode = 'rest';
      crab.x = at;
      for (let i = 0; i < 30 * 4; i++) {
        keepOff(crab, rayX, WIDTH);
        stepCrab(crab, 1 / 30, WIDTH);
      }
      expect((crab.x - rayX) * way).toBeGreaterThanOrEqual(cfg.rayGap);
    }
  });

  // A portrait screen or a tall window: the stingray can rest where neither side has room for a crab.
  it('does not turn back and forth under the stingray on a narrow tank', () => {
    for (const width of [180, 230]) {
      for (let rayX = 44; rayX <= width - 44; rayX += 4) {
        const crab = createCrab(3, 0, width);
        let turns = 0;
        let starts = 0;
        let { dir, mode } = crab;
        for (let i = 0; i < 30 * 16; i++) {
          keepOff(crab, rayX, width);
          if (crab.mode === 'scuttle' && mode !== 'scuttle') starts++;
          if (crab.mode === 'scuttle' && crab.dir !== dir) turns++;
          dir = crab.dir;
          stepCrab(crab, 1 / 30, width);
          mode = crab.mode;
        }
        expect(turns, `turns, ${width} wide, ray at ${rayX}`).toBeLessThanOrEqual(5);
        expect(starts, `starts, ${width} wide, ray at ${rayX}`).toBeLessThanOrEqual(8);
      }
    }
  });

  it('is hardly ever under a low stingray over a long watch', () => {
    const dt = 1 / 30;
    for (const [seed, width] of [
      [1, 569],
      [2, 480],
      [3, 427],
    ]) {
      const ray = createRay(seed, width);
      const crab = createCrab(seed, 0, width);
      let near = 0;
      let longest = 0;
      let since = 0;
      const steps = 20 * 60 * 30;
      for (let i = 0; i < steps; i++) {
        const low = ray.lift < cfg.rayLift;
        if (low) keepOff(crab, ray.x, width);
        stepCrab(crab, dt, width);
        stepRay(ray, dt, width, 200);
        // Overlapping: the two half widths are 22 (disc) and 12 (legs).
        const under = ray.lift < cfg.rayLift && Math.abs(crab.x - ray.x) < 34;
        since = under ? since + dt : 0;
        if (under) near++;
        longest = Math.max(longest, since);
      }
      expect(near / steps).toBeLessThan(0.03);
      expect(longest).toBeLessThan(3);
    }
  });
});

describe('the stingray and the crabs before the rock', () => {
  it('are nearer the viewer than everything that grows on it', () => {
    // The nearest the rock can come: its largest size (Reef3D's factor) times its farthest point to the front.
    const factor = (246.4 * 0.84) / ROCKS.main.height;
    let front = 0;
    for (const seed of [1, 7919, 123456]) {
      const reef = buildReef(seed);
      for (const rock of [reef.main, reef.side])
        for (let i = 2; i < rock.positions.length; i += 3)
          front = Math.max(front, rock.positions[i]);
    }
    const nearest = (-front * factor * DEPTH_GL) / DEPTH_UNITS;
    // Each has a thickness of its own in depth: 0.015 the stingray, 0.01 a crab.
    expect(cfg.beforeRock.depth + 0.01).toBeLessThan(nearest);
    expect(visual.ray.depthBeforeRock + 0.015).toBeLessThan(cfg.beforeRock.depth - 0.01);
  });
});
