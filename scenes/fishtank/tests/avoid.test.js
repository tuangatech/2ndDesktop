// How a fish goes round the rock (DEC-123, step 4): the pure part, in front of the stone or behind it.
import { describe, expect, it } from 'vitest';
import { clearDepth } from '../view/reef3d/avoid.js';

// One ball of stone, 100 pixels across, in the middle of the tank depth.
const ball = { x: 500, y: 300, r: 50, z: 0, rz: 0.2 };
const fish = (over = {}) => ({
  x: 400,
  y: 300,
  vx: 60,
  vy: 0,
  z: 0,
  radius: 10,
  front: false,
  ...over,
});

describe('clearDepth', () => {
  it('is null when nothing is in the way', () => {
    expect(clearDepth([], fish())).toBeNull();
    // Swimming away from it, or above it.
    expect(clearDepth([ball], fish({ vx: -60 }))).toBeNull();
    expect(clearDepth([ball], fish({ y: 100 }))).toBeNull();
  });

  it('is null for a fish that is in front of or behind the stone already', () => {
    expect(clearDepth([ball], fish({ z: 0.9 }))).toBeNull();
    expect(clearDepth([ball], fish({ z: -0.9 }))).toBeNull();
  });

  it('gives a depth clear of the stone, with room, when the fish is headed into it', () => {
    const target = clearDepth([ball], fish());
    const back = ball.z - ball.rz;
    const front = ball.z + ball.rz;
    expect(target === null).toBe(false);
    expect(target <= back - 0.1 || target >= front + 0.1).toBe(true);
  });

  it('takes the front when it is chasing food, which is drawn in front', () => {
    expect(clearDepth([ball], fish({ z: -0.05, front: true }))).toBeGreaterThan(0.2);
  });

  it('is in favour of the front, but a fish just in front of the back edge goes behind', () => {
    // Close to the back edge of the blocked stretch: behind is the short way.
    expect(clearDepth([ball], fish({ z: -0.3 }))).toBeLessThan(-0.3);
    // In the middle: the front.
    expect(clearDepth([ball], fish({ z: 0.05 }))).toBeGreaterThan(0.2);
  });

  it('never asks for a depth outside the tank: with no room behind, the front', () => {
    const deep = { ...ball, z: -0.95, rz: 0.2 };
    expect(clearDepth([deep], fish({ z: -0.95 }))).toBeGreaterThan(-0.95);
    const target = clearDepth([deep], fish({ z: -0.95 }));
    expect(target).toBeLessThanOrEqual(1);
  });

  it('joins balls that touch in depth: a fish in the gap goes round both', () => {
    const near = { ...ball, x: 520, z: 0.35 };
    const target = clearDepth([ball, near], fish({ z: 0.1 }));
    expect(target).not.toBeNull();
    // Clear of the front ball and the near one together, or behind both.
    expect(target >= 0.35 + 0.2 + 0.1 || target <= -0.2 - 0.1).toBe(true);
  });

  it('looks ahead: a fish that will be in the stone in a second is told now', () => {
    expect(clearDepth([ball], fish({ x: 340, vx: 90 }))).not.toBeNull();
    expect(clearDepth([ball], fish({ x: 340, vx: 5 }))).toBeNull();
  });
});
