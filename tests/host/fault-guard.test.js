import { describe, expect, it } from 'vitest';
import { FAULT_LIMIT, createFaultGuard } from '../../app/page/faultGuard.js';

const boom = () => {
  throw new Error('boom');
};

function guard() {
  const seen = { reports: [], fails: 0 };
  const run = createFaultGuard({
    report: (error) => seen.reports.push(error.message),
    fail: () => seen.fails++,
  });
  return { run, seen };
}

describe('the guard of a scene call that runs every frame', () => {
  it('lets one bad frame pass: it is written once and the next frames run', () => {
    const { run, seen } = guard();
    let frames = 0;
    run(boom);
    run(() => frames++);
    run(boom);
    expect(frames).toBe(1);
    expect(seen).toEqual({ reports: ['boom'], fails: 0 });
  });

  it('gives the scene up after too many failures in a row, once, and stops calling it', () => {
    const { run, seen } = guard();
    for (let i = 0; i < FAULT_LIMIT - 1; i++) run(boom);
    expect(seen.fails).toBe(0);
    run(boom);
    run(boom);
    let called = false;
    run(() => (called = true));
    expect(seen).toEqual({ reports: ['boom'], fails: 1 });
    expect(called).toBe(false);
  });

  it('counts only failures in a row', () => {
    const { run, seen } = guard();
    for (let i = 0; i < 3 * FAULT_LIMIT; i++) run(i % 2 ? () => {} : boom);
    expect(seen.fails).toBe(0);
  });
});
