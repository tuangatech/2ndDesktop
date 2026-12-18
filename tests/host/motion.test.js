import { describe, expect, it } from 'vitest';
import { REDUCED_QUERY, createMotion, frameCap } from '../../app/page/motion.js';

describe('frameCap', () => {
  it('is the lower of the mode cap and the scene fps while motion is not reduced', () => {
    expect(frameCap({ modeCap: 30, sceneFps: undefined, reduced: false })).toBe(30);
    expect(frameCap({ modeCap: 60, sceneFps: undefined, reduced: false })).toBe(60);
    expect(frameCap({ modeCap: 30, sceneFps: 15, reduced: false })).toBe(15);
    expect(frameCap({ modeCap: 30, sceneFps: 45, reduced: false })).toBe(30);
  });

  it('is two thirds while motion is reduced, never below 10 and never above the cap', () => {
    expect(frameCap({ modeCap: 30, sceneFps: undefined, reduced: true })).toBe(20); // the tank on the desktop
    expect(frameCap({ modeCap: 60, sceneFps: undefined, reduced: true })).toBe(40); // the tank in a window
    expect(frameCap({ modeCap: 30, sceneFps: 15, reduced: true })).toBe(10); // the farm house
    expect(frameCap({ modeCap: 30, sceneFps: 12, reduced: true })).toBe(10);
    expect(frameCap({ modeCap: 30, sceneFps: 6, reduced: true })).toBe(6); // a slow scene is not sped up
  });

  it('is half when the frame watchdog slowed the scene, never below 10 and never above the cap (DEC-163)', () => {
    expect(frameCap({ modeCap: 30, reduced: false, slowed: true })).toBe(15);
    expect(frameCap({ modeCap: 60, reduced: false, slowed: true })).toBe(30);
    expect(frameCap({ modeCap: 30, sceneFps: 15, reduced: false, slowed: true })).toBe(10);
    expect(frameCap({ modeCap: 30, sceneFps: 6, reduced: false, slowed: true })).toBe(6);
    expect(frameCap({ modeCap: 60, reduced: true, slowed: true })).toBe(20); // two thirds, then half
  });

  it('ignores an fps that is not a positive number', () => {
    for (const sceneFps of [0, -5, 'fast', null, Number.NaN]) {
      expect(frameCap({ modeCap: 30, sceneFps, reduced: false })).toBe(30);
    }
  });
});

describe('createMotion', () => {
  const fakeMedia = (matches) => {
    const listeners = [];
    const query = {
      matches,
      addEventListener: (type, listener) => type === 'change' && listeners.push(listener),
    };
    return {
      matchMedia: (text) => (text === REDUCED_QUERY ? query : { matches: false }),
      change: (next) => {
        query.matches = next;
        for (const listener of listeners) listener({ matches: next });
      },
    };
  };

  it('reads the system setting and hears its changes', () => {
    const media = fakeMedia(false);
    const motion = createMotion(media.matchMedia);
    const heard = [];
    motion.onChange((reduced) => heard.push(reduced));
    expect(motion.reduced()).toBe(false);
    media.change(true);
    expect(motion.reduced()).toBe(true);
    media.change(false);
    expect(heard).toEqual([true, false]);
  });

  it('is off without matchMedia', () => {
    const motion = createMotion(undefined);
    expect(motion.reduced()).toBe(false);
    expect(() => motion.onChange(() => {})).not.toThrow();
  });
});
