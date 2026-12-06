import { describe, expect, it } from 'vitest';
import { RECORD_SCHEMA, seen, startState } from '../state.js';

const ok = (data) => ({ status: 'ok', data });

describe('the record of the farm house', () => {
  it('starts from nothing when there is no record, a damaged one or a strange one', () => {
    for (const loaded of [
      undefined,
      { status: 'missing' },
      { status: 'corrupt' },
      ok(null),
      ok('x'),
      ok(5),
      ok([]),
    ]) {
      expect(startState(loaded)).toEqual({
        schema: RECORD_SCHEMA,
        opened: 1,
        lastSeenAt: null,
        lastWeather: null,
      });
    }
  });

  it('counts the starts and keeps what was saved', () => {
    const state = startState(
      ok({
        opened: 4,
        lastSeenAt: 1_700_000_000_000,
        lastWeather: 'rain',
      }),
    );
    expect(state).toEqual({
      schema: 1,
      opened: 5,
      lastSeenAt: 1_700_000_000_000,
      lastWeather: 'rain',
    });
  });

  it('never trusts the file: numbers and words are checked', () => {
    const state = startState(
      ok({
        opened: -3,
        lastSeenAt: 'yesterday',
        lastWeather: '<script>',
      }),
    );
    expect(state).toMatchObject({
      opened: 1,
      lastSeenAt: null,
      lastWeather: null,
    });
    expect(startState(ok({ opened: 1e12 })).opened).toBe(1);
    expect(startState(ok({ lastSeenAt: 1e30 })).lastSeenAt).toBeNull();
  });

  it('forgets the fields of the old Fast mode (DEC-108): a record that has them starts as if it had none', () => {
    const state = startState(
      ok({ opened: 2, seasonMode: 'fast', fastStartedAt: 1_699_000_000_000 }),
    );
    expect(state).toEqual({ schema: 1, opened: 3, lastSeenAt: null, lastWeather: null });
  });

  it('keeps what was seen', () => {
    expect(seen(startState(undefined), 1_700_000_100_000.7, 'fog')).toMatchObject({
      lastSeenAt: 1_700_000_100_000,
      lastWeather: 'fog',
    });
  });

  it('is plain data that JSON keeps, and has no animal in it (no names, no positions, R6)', () => {
    const state = seen(startState(undefined), 10, 'clear');
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
    expect(Object.keys(state).sort()).toEqual(['lastSeenAt', 'lastWeather', 'opened', 'schema']);
  });
});
