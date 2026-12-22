import { describe, expect, it } from 'vitest';
import { bubbleX, startBubble, stepBubble } from '../view/bubbleMotion.js';
import { visual } from '../view/visualConfig.js';

const config = visual.bubbles;
const lowest = (min) => min; // a "random" that always gives the bottom of the range

describe('bubble motion', () => {
  it('draws the speed, the wobble and the phase in a fixed order and puts the bubble at its start', () => {
    const asked = [];
    const bubble = {};
    startBubble(bubble, {
      x: 100,
      y: 300,
      diameter: 8,
      unit: 2,
      rand: (min, max) => {
        asked.push([min, max]);
        return min;
      },
    });
    expect(asked).toEqual([
      [config.riseMin, config.riseMax],
      [...config.wobbleAmplitude],
      [...config.wobbleSpeed],
      [0, Math.PI * 2],
    ]);
    expect(bubble).toMatchObject({ x0: 100, y: 300, startY: 300, diameter: 8, age: 0, popAge: -1 });
    expect(bubble.speed).toBe(config.riseMin * 2);
    expect(bubble.wobbleAmp).toBe(config.wobbleAmplitude[0] * 2);
  });

  it('rises, grows on the way up, then pops at the surface and is gone after the pop time', () => {
    const bubble = {};
    startBubble(bubble, { x: 0, y: 200, diameter: 10, unit: 1, rand: lowest });
    stepBubble(bubble, 0.1, 0);
    expect(bubble.y).toBeLessThan(200);
    expect(bubble.growth).toBeGreaterThan(1);
    expect(bubble.fade).toBe(1);
    expect(bubble.done).toBe(false);
    let guard = 0;
    while (bubble.popAge < 0 && guard++ < 10_000) stepBubble(bubble, 0.1, 0);
    expect(bubble.popAge).toBeGreaterThanOrEqual(0);
    stepBubble(bubble, config.popSeconds / 2, 0);
    expect(bubble.fade).toBeGreaterThan(0);
    expect(bubble.fade).toBeLessThan(1);
    expect(bubble.growth).toBeGreaterThan(1 + config.growth);
    stepBubble(bubble, config.popSeconds, 0);
    expect(bubble.fade).toBe(0);
    expect(bubble.done).toBe(true);
  });

  it('wobbles around where it started', () => {
    const bubble = { x0: 50, age: 0, wobbleSpeed: 1, phase: 0, wobbleAmp: 4 };
    expect(bubbleX(bubble)).toBe(50);
    bubble.age = Math.PI / 2;
    expect(bubbleX(bubble)).toBeCloseTo(54);
  });
});
