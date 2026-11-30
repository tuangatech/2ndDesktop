import { describe, expect, it } from 'vitest';
import {
  INTERVAL_MS,
  MAX_AGE_MS,
  MAX_BACKOFF_MS,
  MAX_OFFSET_MS,
  RESUME_RETRY_MS,
  afterFailure,
  afterSuccess,
  backoffMs,
  decide,
  initialState,
  nextDueAt,
  parseRetryAfter,
  pickOffset,
  tableIsLive,
} from '../../app/main/weather/schedule.js';

// The schedule of the weather connector (v0.3, V7b): when a request is made. Pure, so every test gives the clock.
const MIN = 60_000;
const T0 = Date.UTC(2026, 10, 30, 12, 0, 0);
const on = { active: true, online: true };

describe('the offset of an install', () => {
  it('is a spread of 0 to 10 minutes from one number the caller draws once', () => {
    expect(pickOffset(0)).toBe(0);
    expect(pickOffset(0.5)).toBe(5 * MIN);
    expect(pickOffset(0.999999)).toBeLessThan(MAX_OFFSET_MS);
    expect(pickOffset(1)).toBeLessThan(MAX_OFFSET_MS);
    expect(pickOffset(-3)).toBe(0);
    expect(pickOffset(NaN)).toBe(0);
  });
});

describe('the backoff', () => {
  it('is 1, 2, 4, 8, 16, 32 minutes and then the hour, and nothing for no error', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 50].map((n) => backoffMs(n) / MIN)).toEqual([
      1, 2, 4, 8, 16, 32, 60, 60, 60,
    ]);
    expect(backoffMs(0)).toBe(0);
    expect(backoffMs(NaN)).toBe(0);
    expect(backoffMs(10_000)).toBe(MAX_BACKOFF_MS);
  });

  it('counts errors in a row, and one answer that works starts again', () => {
    let state = initialState(0);
    for (let n = 1; n <= 4; n++) {
      state = afterFailure(state, T0);
      expect(state.failures).toBe(n);
      expect(state.retryAt).toBe(T0 + backoffMs(n));
    }
    state = afterSuccess(state, T0 + MIN);
    expect(state).toMatchObject({ failures: 0, retryAt: null, lastOkAt: T0 + MIN });
  });

  it('an error does not count as the hour: the last good answer stays the one the hour is counted from', () => {
    const ok = afterSuccess(initialState(2 * MIN), T0);
    const failed = afterFailure(ok, T0 + 58 * MIN);
    expect(failed.lastOkAt).toBe(T0);
  });

  it('a Retry-After can make the wait longer, never shorter, and never longer than the hour', () => {
    const state = initialState(0);
    expect(afterFailure(state, T0, { retryAfterMs: 10 * MIN }).retryAt).toBe(T0 + 10 * MIN);
    expect(afterFailure(state, T0, { retryAfterMs: 1000 }).retryAt).toBe(T0 + MIN);
    expect(afterFailure(state, T0, { retryAfterMs: 99 * 60 * MIN }).retryAt).toBe(
      T0 + MAX_BACKOFF_MS,
    );
    expect(afterFailure(state, T0, { retryAfterMs: NaN }).retryAt).toBe(T0 + MIN);
  });

  it('reads a Retry-After in seconds or as a date, and nothing else', () => {
    expect(parseRetryAfter('120', T0)).toBe(120_000);
    expect(parseRetryAfter(' 5 ', T0)).toBe(5000);
    expect(parseRetryAfter(new Date(T0 + 90_000).toUTCString(), T0)).toBe(90_000);
    expect(parseRetryAfter(new Date(T0 - 90_000).toUTCString(), T0)).toBe(0);
    for (const bad of ['', 'soon', '-5', null, undefined, 12])
      expect(parseRetryAfter(bad, T0)).toBeNull();
  });
});

describe('when the next request is due', () => {
  it('is at once when there is no answer yet (a new install is not simulated for its first minute)', () => {
    expect(nextDueAt(initialState(7 * MIN), T0)).toBe(T0);
    expect(decide(initialState(7 * MIN), T0, on)).toEqual({ action: 'fetch' });
  });

  it('is the last answer plus the hour minus the offset, so two requests are 50 to 60 minutes apart', () => {
    for (const offset of [0, 3 * MIN, MAX_OFFSET_MS - 1]) {
      const state = afterSuccess(initialState(offset), T0);
      const due = nextDueAt(state, T0);
      expect(due).toBe(T0 + INTERVAL_MS - offset);
      expect(due - T0).toBeGreaterThanOrEqual(50 * MIN);
      expect(due - T0).toBeLessThanOrEqual(60 * MIN);
    }
  });

  it('waits until then, and fetches when it is reached', () => {
    const state = afterSuccess(initialState(4 * MIN), T0);
    const due = T0 + 56 * MIN;
    expect(decide(state, T0 + MIN, on)).toEqual({ action: 'wait', at: due });
    expect(decide(state, due - 1, on)).toEqual({ action: 'wait', at: due });
    expect(decide(state, due, on)).toEqual({ action: 'fetch' });
    expect(decide(state, due + 5 * 3600_000, on)).toEqual({ action: 'fetch' });
  });

  it('after an error waits for the backoff, and then asks again even when the hour has not come', () => {
    const state = afterFailure(afterSuccess(initialState(0), T0), T0 + 60 * MIN);
    expect(decide(state, T0 + 60 * MIN + 30_000, on)).toEqual({
      action: 'wait',
      at: T0 + 61 * MIN,
    });
    expect(decide(state, T0 + 61 * MIN, on)).toEqual({ action: 'fetch' });
    // Before the hour of the last answer is over, an error before it cannot make the request earlier than the hour.
    const early = afterFailure(afterSuccess(initialState(0), T0), T0 + 10 * MIN);
    expect(nextDueAt(early, T0 + 11 * MIN)).toBe(T0 + 60 * MIN);
  });

  it('asks nothing while no weather scene is active, however old the table is', () => {
    expect(decide(initialState(0), T0, { active: false, online: true })).toEqual({
      action: 'wait',
      at: null,
    });
    const old = afterSuccess(initialState(0), T0 - 30 * 3600_000);
    expect(decide(old, T0, { active: false, online: true })).toEqual({ action: 'wait', at: null });
  });

  it('asks nothing while the system says it is offline, and asks at once when it is back (no timer needed)', () => {
    const due = initialState(0);
    expect(decide(due, T0, { active: true, online: false })).toEqual({ action: 'wait', at: null });
    expect(decide(due, T0, { active: true, online: true })).toEqual({ action: 'fetch' });
    // Not yet due and offline: the clock still says when to look again.
    const fresh = afterSuccess(initialState(0), T0);
    expect(decide(fresh, T0 + MIN, { active: true, online: false })).toEqual({
      action: 'wait',
      at: T0 + 60 * MIN,
    });
  });

  it('a laptop that slept for hours is due at once on wake (the same rule, no special case)', () => {
    const state = afterSuccess(initialState(6 * MIN), T0);
    expect(decide(state, T0 + 9 * 3600_000, on)).toEqual({ action: 'fetch' });
  });

  it('a clock that was set back does not lock the connector out for a day', () => {
    const state = afterSuccess(initialState(0), T0 + 24 * 3600_000);
    expect(decide(state, T0, on)).toEqual({ action: 'fetch' });
    // A few minutes of difference between two clocks is no setting back.
    const near = afterSuccess(initialState(0), T0 + 2 * MIN);
    expect(decide(near, T0, on)).toEqual({ action: 'wait', at: T0 + 62 * MIN });
  });

  it('an error and a clock set back do not lock the connector out for a day either', () => {
    // Eight errors in a row put `retryAt` at the longest wait; the clock then goes back one day: that wait is still 60 minutes.
    let failed = initialState(0);
    for (let i = 0; i < 8; i++) failed = afterFailure(failed, T0);
    const back = T0 - 24 * 3600_000;
    expect(decide(failed, back, on)).toEqual({ action: 'wait', at: back + MAX_BACKOFF_MS });
    // The same after an answer from the future and an error: no answer yet and a late `retryAt` are capped alike.
    const later = afterFailure(afterSuccess(initialState(0), T0), T0 + 3600_000);
    expect(decide(later, back, on).at).toBeLessThanOrEqual(back + MAX_BACKOFF_MS);
  });

  it('does not change the state it is given', () => {
    const state = afterSuccess(initialState(MIN), T0);
    const copy = structuredClone(state);
    afterFailure(state, T0);
    afterSuccess(state, T0);
    decide(state, T0, on);
    expect(state).toEqual(copy);
  });
});

describe('old data', () => {
  it('is live for 24 hours after it arrived, and not after (a day-old forecast is never shown as live)', () => {
    expect(tableIsLive(T0, T0)).toBe(true);
    expect(tableIsLive(T0, T0 + MAX_AGE_MS)).toBe(true);
    expect(tableIsLive(T0, T0 + MAX_AGE_MS + 1)).toBe(false);
  });

  it('is not live when it says it came from the future, or when its time is no number', () => {
    expect(tableIsLive(T0 + 2 * MIN, T0)).toBe(true);
    expect(tableIsLive(T0 + 24 * 3600_000, T0)).toBe(false);
    for (const bad of [null, undefined, NaN, '5']) expect(tableIsLive(bad, T0)).toBe(false);
  });
});

describe('after a wake', () => {
  it('retries three times, after 5, 15 and 45 seconds, before the menu says "Simulated weather"', () => {
    expect([...RESUME_RETRY_MS]).toEqual([5000, 15_000, 45_000]);
    expect(Object.isFrozen(RESUME_RETRY_MS)).toBe(true);
  });
});
