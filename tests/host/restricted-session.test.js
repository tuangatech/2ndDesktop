import { describe, expect, it } from 'vitest';
import { NO_TRACE, restrictedFetch } from '../../app/main/restricted-session.js';

function fakeSessions() {
  const made = [];
  const fromPartition = (partition) => {
    const own = {
      partition,
      fetched: [],
      setUserAgent: (...args) => (own.userAgent = args),
      webRequest: { onBeforeRequest: (filter) => (own.filter = filter) },
      fetch: async (url, init) => own.fetched.push([url, init]),
    };
    made.push(own);
    return own;
  };
  return { made, fromPartition };
}

const cancelled = (own, url) => {
  let answer;
  own.filter({ url }, (result) => (answer = result));
  return answer.cancel;
};

describe('a network session of the host', () => {
  const only = 'https://example.test/latest';
  const build = (extra = {}) => {
    const sessions = fakeSessions();
    const fetch = restrictedFetch({
      fromPartition: sessions.fromPartition,
      partition: 'update-check',
      userAgent: 'App/1.0',
      allow: (url) => url === only,
      ...extra,
    });
    return { ...sessions, fetch };
  };

  it('is made at the first request and used again', async () => {
    const { made, fetch } = build();
    expect(made).toHaveLength(0);
    await fetch(only);
    await fetch(only);
    expect(made).toHaveLength(1);
    expect(made[0].partition).toBe('update-check');
    expect(made[0].userAgent).toEqual(['App/1.0', 'en-US']);
    expect(made[0].fetched).toHaveLength(2);
  });

  it('cancels every address but its own', async () => {
    const { made, fetch } = build();
    await fetch(only);
    expect(cancelled(made[0], only)).toBe(false);
    expect(cancelled(made[0], `${only}?x=1`)).toBe(true);
    expect(cancelled(made[0], 'https://elsewhere.test/')).toBe(true);
  });

  it('lets no caller change the fixed request options', async () => {
    const { made, fetch } = build({ fixed: { redirect: 'error', credentials: 'omit' } });
    await fetch(only, { redirect: 'follow', method: 'POST' });
    expect(made[0].fetched[0][1]).toEqual({
      redirect: 'error',
      credentials: 'omit',
      method: 'POST',
    });
  });

  it('follows no redirect, caches nothing and keeps no cookies, unless its own options say otherwise', async () => {
    const { made, fetch } = build();
    await fetch(only, { redirect: 'follow', cache: 'default', credentials: 'include' });
    expect(made[0].fetched[0][1]).toEqual(NO_TRACE);
    expect(NO_TRACE).toEqual({ redirect: 'error', cache: 'no-store', credentials: 'omit' });
  });

  it('never fetches in a session whose filter could not be set', async () => {
    const sessions = fakeSessions();
    let tries = 0;
    const fetch = restrictedFetch({
      fromPartition: (name) => {
        const own = sessions.fromPartition(name);
        if ((tries += 1) === 1) {
          own.webRequest.onBeforeRequest = () => {
            throw new Error('no filter');
          };
        }
        return own;
      },
      partition: 'weather',
      userAgent: 'App/1.0',
      allow: () => true,
    });
    expect(() => fetch(only)).toThrow('no filter');
    await fetch(only);
    expect(sessions.made[0].fetched).toHaveLength(0);
    expect(sessions.made[1].fetched).toHaveLength(1);
  });
});
