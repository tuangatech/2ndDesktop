import { describe, expect, it } from 'vitest';
import { createPoller } from '../../app/main/poller.js';

/** Fake timers: `fire()` runs the one timer that is waiting. */
function fakeTimers() {
  let next = null;
  const cleared = [];
  return {
    setTimer: (fn, ms) => {
      next = { fn, ms };
      return next;
    },
    clearTimer: (handle) => {
      cleared.push(handle);
      if (next === handle) next = null;
    },
    waiting: () => next,
    async fire() {
      const { fn } = next;
      next = null;
      await fn();
    },
    cleared,
  };
}

describe('createPoller', () => {
  it('waits the pause, runs the check, then waits again', async () => {
    const timers = fakeTimers();
    let ticks = 0;
    const poller = createPoller({
      tick: () => (ticks += 1),
      intervalMs: 5000,
      onError: () => {},
      ...timers,
    });
    expect(timers.waiting()).toBe(null);
    poller.start();
    expect(timers.waiting().ms).toBe(5000);
    await timers.fire();
    await timers.fire();
    expect(ticks).toBe(2);
    expect(timers.waiting().ms).toBe(5000);
  });

  it('does not start a second loop when started twice', () => {
    const timers = fakeTimers();
    let sets = 0;
    const poller = createPoller({
      tick: () => {},
      intervalMs: 1,
      onError: () => {},
      setTimer: (...args) => {
        sets += 1;
        return timers.setTimer(...args);
      },
      clearTimer: timers.clearTimer,
    });
    poller.start();
    poller.start();
    expect(sets).toBe(1);
  });

  it('reports an error of a check and goes on', async () => {
    const timers = fakeTimers();
    const errors = [];
    const poller = createPoller({
      tick: () => {
        throw new Error('boom');
      },
      intervalMs: 1,
      onError: (error) => errors.push(error.message),
      ...timers,
    });
    poller.start();
    await timers.fire();
    expect(errors).toEqual(['boom']);
    expect(timers.waiting()).not.toBe(null);
  });

  it('ends the loop on stop, also when a check is running', async () => {
    const timers = fakeTimers();
    let poller;
    let ticks = 0;
    poller = createPoller({
      tick: () => {
        ticks += 1;
        poller.stop();
      },
      intervalMs: 1,
      onError: () => {},
      ...timers,
    });
    poller.start();
    await timers.fire();
    expect(ticks).toBe(1);
    expect(timers.waiting()).toBe(null);
    poller.start(); // it can be started again
    expect(timers.waiting()).not.toBe(null);
  });
});
