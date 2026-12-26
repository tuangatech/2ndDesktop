// How a fish goes round the rock (DEC-123, step 4): the pure part, in front of the stone or behind it.
import { describe, expect, it } from 'vitest';
import { clearDepth, pathCrossesFrontStone, stoneExit, stoneForce } from '../view/reef3d/avoid.js';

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

describe('a stone that reaches the front of the tank (DEC-177)', () => {
  // A ball that fills the depth from the back to past the front.
  const wall = { x: 500, y: 300, r: 50, z: 0.3, rz: 0.9 };

  it('does not send a fish from near the front through all of it to the back', () => {
    expect(clearDepth([wall], fish({ z: 0.8 }))).toBeNull();
  });

  it('lets a fish that is already near the back go on behind it', () => {
    const target = clearDepth([wall], fish({ z: -0.5 }));
    expect(target).not.toBeNull();
    expect(target).toBeLessThan(-0.5);
  });
});

describe('stoneExit', () => {
  const at = (over = {}) => ({ x: 500, y: 300, z: 0, radius: 10, ...over });

  it('is null for a fish that is not in the stone', () => {
    expect(stoneExit([ball], at({ x: 700 }))).toBeNull();
    expect(stoneExit([ball], at({ z: 0.9 }))).toBeNull();
    expect(stoneExit([], at())).toBeNull();
  });

  it('is the way out, to the front when it is nearer to it', () => {
    const out = stoneExit([ball], at({ z: 0.1 }));
    expect(out).toBeGreaterThan(0.2);
    expect(stoneExit([ball], at({ z: -0.3 }))).toBeLessThan(-0.3);
  });

  it('is a short step at the edge of a ball and a long one in the middle', () => {
    const middle = stoneExit([ball], at({ z: 0.02 }));
    const edge = stoneExit([ball], at({ x: 500 + 55, z: 0.02 }));
    expect(edge).not.toBeNull();
    expect(Math.abs(edge - 0.02)).toBeLessThan(Math.abs(middle - 0.02) * 0.6);
  });
});

describe('stoneForce', () => {
  const at = (over = {}) => ({ x: 520, y: 300, z: 0, radius: 10, ...over });

  it('pushes away from the middle of the stone, in the plane of the screen', () => {
    const push = stoneForce([ball], at());
    expect(push.x).toBeGreaterThan(0);
    expect(Math.abs(push.y)).toBeLessThan(1e-9);
    expect(stoneForce([ball], at({ x: 480 })).x).toBeLessThan(0);
  });

  it('is nothing for a fish in front of or behind the stone, or clear of it', () => {
    expect(stoneForce([ball], at({ z: 0.9 }))).toEqual({ x: 0, y: 0 });
    expect(stoneForce([ball], at({ z: -0.9 }))).toEqual({ x: 0, y: 0 });
    expect(stoneForce([ball], at({ x: 800 }))).toEqual({ x: 0, y: 0 });
  });

  it('is never longer than 1 and is written into the object it is given', () => {
    const out = { x: 9, y: 9 };
    const many = [ball, { ...ball, x: 510 }, { ...ball, x: 530 }];
    expect(stoneForce(many, at(), out)).toBe(out);
    expect(Math.hypot(out.x, out.y)).toBeLessThanOrEqual(1 + 1e-9);
  });
});

describe('pathCrossesFrontStone', () => {
  const front = { x: 100, y: 100, z: 0.4, r: 30, rz: 0.7 };
  const back = { x: 100, y: 100, z: -0.4, r: 30, rz: 0.5 };
  const left = { x: 20, y: 100 };
  const right = { x: 180, y: 100 };

  it('is true only for a swim through stone that reaches the front', () => {
    expect(pathCrossesFrontStone([front], left, right, 5)).toBe(true);
    expect(pathCrossesFrontStone([back], left, right, 5)).toBe(false);
    expect(pathCrossesFrontStone([front], left, { x: 180, y: 20 }, 5)).toBe(false);
    // It stops short of the stone.
    expect(pathCrossesFrontStone([front], left, { x: 50, y: 100 }, 5)).toBe(false);
  });

  it('lets a fish that is already at the stone leave it', () => {
    expect(pathCrossesFrontStone([front], { x: 110, y: 100 }, right, 5)).toBe(false);
  });
});
