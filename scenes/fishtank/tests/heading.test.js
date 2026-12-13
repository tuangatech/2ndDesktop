import { describe, expect, it } from 'vitest';
import {
  TURN,
  createHeading,
  depthScale,
  sidewaysSpeed,
  stepHeading,
} from '../view/fish3d/heading.js';

const DT = 1 / 30;
/** The size of an angle's change, the short way round. */
const change = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));

/** Seconds until a fish facing right points clearly left. */
function turnRound(seed, chasing) {
  const h = createHeading(seed, 1);
  for (let t = DT; t < 5; t += DT) {
    stepHeading(h, DT, -1, chasing, 30, 1);
    if (Math.cos(h.yaw) < -0.8) return t;
  }
  return Infinity;
}

describe('the heading of a 3D fish', () => {
  it('turns round in an arc that takes about a second, and much faster for a flake', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const calm = turnRound(seed, false);
      expect(calm).toBeGreaterThan(0.7);
      expect(calm).toBeLessThan(2);
      expect(turnRound(seed, true)).toBeLessThan(0.6);
    }
  });

  it('never jumps, and stays in the tank, over a long time of turning about', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const h = createHeading(seed, 1);
      let face = 1;
      let before = h.yaw;
      // The extremes are collected and checked once: an expect per step is far too slow for a CI machine.
      let jump = 0;
      let deep = 0;
      let finite = true;
      for (let i = 0; i < 30 * 600; i++) {
        if (i % (30 * 3) === 0) face = -face;
        const chasing = i % 900 < 150;
        stepHeading(h, DT, face, chasing, 40, 1);
        jump = Math.max(jump, change(before, h.yaw));
        deep = Math.max(deep, Math.abs(h.z));
        finite &&= Number.isFinite(h.bend + h.roll + h.yaw);
        before = h.yaw;
      }
      expect(jump).toBeLessThanOrEqual((TURN.chase.max + 0.1) * DT);
      expect(deep).toBeLessThanOrEqual(1);
      expect(finite).toBe(true);
    }
  });

  it('comes round past the viewer from the back of the tank, and behind from the front', () => {
    for (const [z, sign] of [
      [-0.8, 1],
      [0.8, -1],
    ]) {
      const h = createHeading(7, 1);
      h.z = z;
      h.goalZ = z;
      for (let i = 0; i < 15; i++) stepHeading(h, DT, -1, false, 30, 1);
      expect(Math.sign(Math.sin(h.yaw))).toBe(sign);
    }
  });

  it('turns more slowly when the fish is drowsy', () => {
    const lively = createHeading(3, 1);
    const drowsy = createHeading(3, 1);
    for (let i = 0; i < 20; i++) {
      stepHeading(lively, DT, -1, false, 30, 1);
      stepHeading(drowsy, DT, -1, false, 30, 1, 0.55);
    }
    expect(Math.cos(drowsy.yaw)).toBeGreaterThan(Math.cos(lively.yaw));
  });

  it('swims where its nose points, and uses its fins for a small wish the other way', () => {
    const h = createHeading(5, 1);
    h.yaw = 0;
    expect(sidewaysSpeed(h, 20, 1)).toBeCloseTo(20);
    // It wants to go left now and still points right: the arc carries it on for a moment.
    expect(sidewaysSpeed(h, -20, -1)).toBeCloseTo(20);
    h.yaw = Math.PI;
    expect(sidewaysSpeed(h, -20, -1)).toBeCloseTo(-20);
    // A little to the left while it keeps facing right.
    h.yaw = 0;
    expect(sidewaysSpeed(h, -3, 1)).toBe(-3);
  });

  it('gives the same fish the same depths, and a fish farther back looks a little smaller', () => {
    expect(createHeading(11, 1).z).toBe(createHeading(11, -1).z);
    expect(depthScale(-1)).toBeCloseTo(0.92);
    expect(depthScale(1)).toBeCloseTo(1.06);
  });
});
