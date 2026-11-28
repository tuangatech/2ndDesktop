import { describe, expect, it } from 'vitest';
import {
  RELOAD_DELAYS_MS,
  WAIT_MS,
  createHangWatchdog,
  createPageRecovery,
} from '../../app/main/page-recovery.js';

const make = (start = 1_000_000) => {
  let time = start;
  const recovery = createPageRecovery({ defaultScene: 'fishtank', now: () => time });
  return { recovery, advance: (ms) => (time += ms) };
};

describe('createPageRecovery', () => {
  it('loads the page again after the first and the second failure, with a growing wait', () => {
    const { recovery } = make();
    expect(recovery.failed('farmhouse')).toEqual({
      action: 'reload',
      delayMs: RELOAD_DELAYS_MS[0],
      attempt: 1,
    });
    expect(recovery.failed('farmhouse')).toEqual({
      action: 'reload',
      delayMs: RELOAD_DELAYS_MS[1],
      attempt: 2,
    });
  });

  it('falls back to the bundled scene at the third failure inside ten minutes', () => {
    const { recovery, advance } = make();
    recovery.failed('farmhouse');
    advance(60_000);
    recovery.failed('farmhouse');
    advance(60_000);
    expect(recovery.failed('farmhouse')).toEqual({
      action: 'fallback',
      scene: 'fishtank',
      from: 'farmhouse',
    });
    expect(recovery.fellBack()).toEqual(['farmhouse']);
  });

  it('does not count failures that are more than ten minutes old', () => {
    const { recovery, advance } = make();
    recovery.failed('farmhouse');
    recovery.failed('farmhouse');
    advance(11 * 60_000);
    expect(recovery.failed('farmhouse').action).toBe('reload');
  });

  it('counts each scene on its own', () => {
    const { recovery } = make();
    recovery.failed('farmhouse');
    recovery.failed('farmhouse');
    expect(recovery.failed('empty').action).toBe('reload');
  });

  it('has nothing to fall back to when the bundled scene fails: it waits and tries again', () => {
    const { recovery } = make();
    recovery.failed('fishtank');
    recovery.failed('fishtank');
    expect(recovery.failed('fishtank')).toEqual({ action: 'wait', delayMs: WAIT_MS });
    expect(recovery.failed('fishtank')).toEqual({ action: 'wait', delayMs: WAIT_MS });
    expect(recovery.fellBack()).toEqual([]);
  });

  it('starts from nothing when the player chooses the scene again', () => {
    const { recovery } = make();
    recovery.failed('farmhouse');
    recovery.failed('farmhouse');
    recovery.failed('farmhouse'); // fell back
    recovery.reset('farmhouse');
    expect(recovery.fellBack()).toEqual([]);
    expect(recovery.failed('farmhouse')).toMatchObject({ action: 'reload', attempt: 1 });
  });
});

describe('createHangWatchdog', () => {
  it('says so only after enough missing answers in a row, then starts again', () => {
    const dog = createHangWatchdog({ misses: 3 });
    expect([dog.missed(), dog.missed(), dog.missed()]).toEqual([false, false, true]);
    expect(dog.missed()).toBe(false);
  });

  it('forgets the misses when the page answers', () => {
    const dog = createHangWatchdog({ misses: 3 });
    dog.missed();
    dog.missed();
    dog.answered();
    expect(dog.missed()).toBe(false);
    expect(dog.missed()).toBe(false);
    expect(dog.missed()).toBe(true);
  });
});
