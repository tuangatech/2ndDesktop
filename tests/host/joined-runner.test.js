import { describe, expect, it } from 'vitest';
import { createJoinedRunner } from '../../app/main/joined-runner.js';

// A wait that the test opens by hand, so the order of events is exact.
function gate() {
  const waits = [];
  const wait = () => new Promise((resolve) => waits.push(resolve));
  return { wait, open: () => waits.shift()?.(), pending: () => waits.length };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

describe('createJoinedRunner', () => {
  it('runs the task once for requests that come during the wait', async () => {
    const g = gate();
    let runs = 0;
    const request = createJoinedRunner(() => void (runs += 1), { wait: g.wait });
    const all = Promise.all([request(), request(), request()]);
    await settle();
    expect(g.pending()).toBe(1);
    g.open();
    await all;
    expect(runs).toBe(1);
  });

  it('runs again for a request that comes while the task is running', async () => {
    const g = gate();
    let runs = 0;
    let release;
    const request = createJoinedRunner(
      () => {
        runs += 1;
        return runs === 1 ? new Promise((resolve) => (release = resolve)) : undefined;
      },
      { wait: g.wait },
    );
    const first = request();
    await settle();
    g.open();
    await settle();
    expect(runs).toBe(1); // the first run is under way
    const second = request();
    await settle();
    release();
    await first;
    await settle();
    g.open();
    await second;
    expect(runs).toBe(2);
  });

  it('goes on after a run that failed: the callers of it get the error, the next run still happens', async () => {
    const g = gate();
    let runs = 0;
    const request = createJoinedRunner(
      () => {
        runs += 1;
        if (runs === 1) throw new Error('the load was aborted');
      },
      { wait: g.wait },
    );
    const first = request();
    const caught = first.catch((error) => error.message);
    await settle();
    g.open();
    expect(await caught).toBe('the load was aborted');
    const second = request();
    await settle();
    g.open();
    await second;
    const third = request();
    await settle();
    g.open();
    await third;
    expect(runs).toBe(3);
  });
});
