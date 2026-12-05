import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyCache } from '../../app/main/weather/cache.js';
import {
  OFFLINE_CHECK_MS,
  TIMEOUT_MS,
  createWeatherConnector,
  readCapped,
} from '../../app/main/weather/connector.js';
import { MAX_BYTES } from '../../app/main/weather/parse.js';
import { kindOfCode } from '../../app/main/weather/wmo.js';
import { RESUME_RETRY_MS } from '../../app/main/weather/schedule.js';

// The connector of the weather (v0.3, V7c) with a fake provider and fake timers: no test touches the network.
const MIN = 60_000;
const SEC = 1000;
const fixture = fs.readFileSync(
  new URL('./fixtures/open-meteo-reykjavik-24h.json', import.meta.url),
  'utf8',
);
const reykjavik = { latitude: 64.1, longitude: -21.9, name: 'Reykjavik' };
const oslo = { latitude: 59.9, longitude: 10.7, name: 'Oslo' };
const START = Date.parse('2026-11-30T12:20:00Z');

/** A cache in memory with the interface of `createWeatherCache`. */
function memoryCache(initial = emptyCache()) {
  let stored = structuredClone(initial);
  return {
    load: () => structuredClone(stored),
    save: vi.fn((state) => {
      stored = structuredClone(state);
    }),
    flush: vi.fn(),
    get stored() {
      return stored;
    },
  };
}

/** Builds a connector and the things a test pushes on. `replies` are used in order, the last one for ever after. */
function setup({
  replies = [() => new Response(fixture)],
  context = {},
  cache = memoryCache(),
} = {}) {
  const ctx = { active: true, allowed: true, place: reykjavik, ...context };
  const env = { online: true, ctx, cache, urls: [], logs: [], changes: [], logChanges: [] };
  let call = 0;
  const fetch = vi.fn((url, { signal }) => {
    env.urls.push(url);
    const reply = replies[Math.min(call++, replies.length - 1)];
    return reply(signal);
  });
  env.fetch = fetch;
  env.connector = createWeatherConnector({
    cache,
    fetch,
    isOnline: () => env.online,
    getContext: () => ctx,
    onChange: (rows, log) => {
      env.changes.push(rows);
      env.logChanges.push(log);
    },
    now: () => Date.now(),
    random: () => 0.5, // an offset of 5 minutes
    log: (message) => env.logs.push(message),
  });
  return env;
}

const ok = () => new Response(fixture);
const status =
  (code, headers = {}) =>
  () =>
    new Response('', { status: code, headers });
const never = (signal) =>
  new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('aborted')));
  });
const advance = (ms) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers({ now: START });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the first request', () => {
  it('is made at once, asks for the rounded place and the seed of the past, and gives the world its table', async () => {
    const env = setup();
    env.connector.start();
    await advance(0);
    expect(env.fetch).toHaveBeenCalledTimes(1);
    expect(env.urls[0]).toContain('latitude=64.1&longitude=-21.9');
    expect(env.urls[0]).toContain('past_hours=72');
    expect(env.urls[0]).not.toContain('Reykjavik');
    const rows = env.connector.rows();
    expect(rows).toHaveLength(24);
    expect(env.changes.at(-1)).toBe(rows);
    expect(env.cache.stored).toMatchObject({ fetchedAt: START, place: { latitude: 64.1 } });
    expect(env.cache.stored.log).toHaveLength(24);
    env.connector.stop();
  });

  it('is not made without a scene that reads the weather, the consent or a place, and is made when they come', async () => {
    for (const missing of [{ active: false }, { allowed: false }, { place: null }]) {
      const env = setup({ context: missing });
      env.connector.start();
      await advance(10 * MIN);
      expect(env.fetch).not.toHaveBeenCalled();
      expect(env.connector.rows()).toBeNull();
      Object.assign(env.ctx, { active: true, allowed: true, place: reykjavik });
      env.connector.poke();
      await advance(0);
      expect(env.fetch).toHaveBeenCalledTimes(1);
      env.connector.stop();
    }
  });

  it('shows nothing the player has not allowed: turning it off makes the world simulated at once, and no request is made', async () => {
    const env = setup();
    env.connector.start();
    await advance(0);
    expect(env.connector.rows()).toHaveLength(24);
    expect(env.connector.snowLog()).not.toBeNull();
    env.ctx.allowed = false;
    env.connector.poke();
    expect(env.connector.rows()).toBeNull();
    expect(env.connector.snowLog()).toBeNull();
    expect(env.changes.at(-1)).toBeNull();
    expect(env.logChanges.at(-1)).toBeNull();
    await advance(2 * 60 * MIN);
    expect(env.fetch).toHaveBeenCalledTimes(1);
    // Allowed again: the table of the cache is shown again while it is live, without a new request.
    env.ctx.allowed = true;
    env.connector.poke();
    expect(env.connector.rows()).toHaveLength(24);
    env.connector.stop();
  });

  it('waits for the network, looking again every 30 seconds, and then asks', async () => {
    const env = setup();
    env.online = false;
    env.connector.start();
    await advance(OFFLINE_CHECK_MS * 3);
    expect(env.fetch).not.toHaveBeenCalled();
    env.online = true;
    await advance(OFFLINE_CHECK_MS);
    expect(env.fetch).toHaveBeenCalledTimes(1);
    env.connector.stop();
  });

  it('picks the offset once, saves it, and does not draw it again on the next start', async () => {
    const cache = memoryCache();
    const first = setup({ cache });
    first.connector.start();
    await advance(0);
    expect(cache.stored.offsetMs).toBe(5 * MIN);
    first.connector.stop();
    const second = setup({ cache });
    second.connector.start();
    await advance(0);
    expect(cache.stored.offsetMs).toBe(5 * MIN);
    // A table that is only 20 minutes old: no request at the start.
    expect(second.fetch).not.toHaveBeenCalled();
    second.connector.stop();
  });
});

describe('the log of the snow', () => {
  it('is given to the world as hours with a kind, for this place only, and the same array until it changes', async () => {
    const env = setup();
    env.connector.start();
    expect(env.connector.snowLog()).toBeNull();
    await advance(0);
    const log = env.connector.snowLog();
    expect(log).toHaveLength(24);
    expect(Object.keys(log[0]).sort()).toEqual(['kind', 'ms', 'precipMmH', 'tempC']);
    expect(log.map((row) => row.kind)).toEqual(
      JSON.parse(fixture).hourly.weather_code.map((code) => kindOfCode(code)),
    );
    expect(env.connector.snowLog()).toBe(log);
    // The place is told with the log to the world: both change together.
    expect(env.changes.at(-1)).toBe(env.connector.rows());
    expect(env.logChanges.at(-1)).toBe(log);
    env.ctx.place = oslo;
    expect(env.connector.snowLog()).toBeNull();
    env.connector.stop();
  });

  it('is a new array with each answer, which the world is told', async () => {
    const env = setup();
    env.connector.start();
    await advance(0);
    const first = env.connector.snowLog();
    await advance(56 * MIN);
    expect(env.fetch).toHaveBeenCalledTimes(2);
    expect(env.connector.snowLog()).not.toBe(first);
    expect(env.logChanges.at(-1)).toBe(env.connector.snowLog());
    env.connector.stop();
  });
});

describe('the hour', () => {
  it('counts from the last good answer minus the offset, and only while a scene is active', async () => {
    const env = setup();
    env.connector.start();
    await advance(0);
    await advance(54 * MIN);
    expect(env.fetch).toHaveBeenCalledTimes(1);
    await advance(2 * MIN);
    expect(env.fetch).toHaveBeenCalledTimes(2);
    // Another scene: the time passes and nothing is asked.
    env.ctx.active = false;
    env.connector.poke();
    await advance(5 * 60 * MIN);
    expect(env.fetch).toHaveBeenCalledTimes(2);
    // The scene is chosen again: the table is old, the request is made at once.
    env.ctx.active = true;
    env.connector.poke();
    await advance(0);
    expect(env.fetch).toHaveBeenCalledTimes(3);
    env.connector.stop();
  });

  it('makes one request at a time', async () => {
    const env = setup({ replies: [never] });
    env.connector.start();
    await advance(0);
    env.connector.poke();
    env.connector.resumed();
    await advance(SEC);
    expect(env.fetch).toHaveBeenCalledTimes(1);
    env.connector.stop();
  });
});

describe('errors', () => {
  it('back off 1, 2, 4 minutes, and the world stays simulated', async () => {
    const env = setup({ replies: [status(500)] });
    env.connector.start();
    await advance(0);
    expect(env.fetch).toHaveBeenCalledTimes(1);
    await advance(MIN - 1);
    expect(env.fetch).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(env.fetch).toHaveBeenCalledTimes(2);
    await advance(2 * MIN);
    expect(env.fetch).toHaveBeenCalledTimes(3);
    await advance(4 * MIN);
    expect(env.fetch).toHaveBeenCalledTimes(4);
    expect(env.connector.rows()).toBeNull();
    expect(env.logs.at(-1)).toContain('status 500');
    env.connector.stop();
  });

  it('wait as long as a Retry-After says, and never less than the backoff', async () => {
    const env = setup({ replies: [status(429, { 'retry-after': '600' }), ok] });
    env.connector.start();
    await advance(9 * MIN);
    expect(env.fetch).toHaveBeenCalledTimes(1);
    await advance(MIN);
    expect(env.fetch).toHaveBeenCalledTimes(2);
    expect(env.connector.rows()).toHaveLength(24);
    env.connector.stop();
  });

  it('are an answer for another place, a text that is not JSON, and an answer that is too long', async () => {
    const elsewhere = JSON.stringify({ ...JSON.parse(fixture), latitude: 10, longitude: 10 });
    const long = () => new Response('x', { headers: { 'content-length': String(MAX_BYTES + 1) } });
    for (const reply of [() => new Response(elsewhere), () => new Response('<html>'), long]) {
      const env = setup({ replies: [reply] });
      env.connector.start();
      await advance(0);
      expect(env.fetch).toHaveBeenCalledTimes(1);
      expect(env.connector.rows()).toBeNull();
      expect(env.cache.stored.fetchedAt).toBeNull();
      expect(env.logs).toHaveLength(1);
      env.connector.stop();
    }
  });

  it('include a request that takes more than 10 seconds: it is given up', async () => {
    const env = setup({ replies: [never, ok] });
    env.connector.start();
    await advance(TIMEOUT_MS - 1);
    expect(env.logs).toHaveLength(0);
    await advance(1);
    expect(env.logs.at(-1)).toContain('timed out');
    await advance(MIN);
    expect(env.fetch).toHaveBeenCalledTimes(2);
    expect(env.connector.rows()).toHaveLength(24);
    env.connector.stop();
  });

  it('are never written with the place, the address or the answer', async () => {
    const env = setup({ replies: [status(503), () => new Response('{"latitude":64.1,"x":')] });
    env.connector.start();
    await advance(5 * MIN);
    const text = env.logs.join('\n');
    expect(env.logs.length).toBeGreaterThan(0);
    for (const secret of ['64.1', '21.9', 'open-meteo', 'https://', 'Reykjavik']) {
      expect(text).not.toContain(secret);
    }
    env.connector.stop();
  });
});

describe('after a wake', () => {
  it('retries after 5, 15 and 45 seconds without counting errors, and takes the answer that comes', async () => {
    const env = setup({
      replies: [
        () => Promise.reject(new TypeError('network')),
        ...[1, 2].map(() => status(502)),
        ok,
      ],
    });
    env.connector.start();
    env.connector.resumed();
    await advance(0);
    expect(env.fetch).toHaveBeenCalledTimes(1);
    await advance(RESUME_RETRY_MS[0]);
    expect(env.fetch).toHaveBeenCalledTimes(2);
    await advance(RESUME_RETRY_MS[1]);
    expect(env.fetch).toHaveBeenCalledTimes(3);
    await advance(RESUME_RETRY_MS[2]);
    expect(env.fetch).toHaveBeenCalledTimes(4);
    expect(env.connector.rows()).toHaveLength(24);
    env.connector.stop();
  });

  it('counts the error after the three quick retries, and the first backoff is one minute', async () => {
    const env = setup({ replies: [status(500)] });
    env.connector.start();
    env.connector.resumed();
    await advance(0);
    for (const wait of RESUME_RETRY_MS) await advance(wait);
    expect(env.fetch).toHaveBeenCalledTimes(4);
    await advance(MIN - 1);
    expect(env.fetch).toHaveBeenCalledTimes(4);
    await advance(1);
    expect(env.fetch).toHaveBeenCalledTimes(5);
    env.connector.stop();
  });

  it('does not forgive a Retry-After: the provider asked for more time, so the wait is its', async () => {
    const env = setup({ replies: [status(429, { 'retry-after': '600' }), ok] });
    env.connector.start();
    env.connector.resumed();
    await advance(0);
    await advance(RESUME_RETRY_MS[0]);
    expect(env.fetch).toHaveBeenCalledTimes(1);
    await advance(10 * MIN);
    expect(env.fetch).toHaveBeenCalledTimes(2);
    env.connector.stop();
  });

  it('forgives errors only for two minutes: a wake that found nothing due does not forgive the next hour', async () => {
    const env = setup({ replies: [ok, status(500)] });
    env.connector.start();
    await advance(0);
    // An hour on, the request is due and fails (an error that counts); the computer sleeps and wakes 10 s later.
    await advance(55 * MIN + SEC);
    expect(env.fetch).toHaveBeenCalledTimes(2);
    await advance(10 * SEC);
    env.connector.resumed();
    // Nothing is due (the backoff has a minute to go). The wake window ends, and the next error counts as the second one.
    await advance(50 * SEC);
    expect(env.fetch).toHaveBeenCalledTimes(3);
    expect(env.logs.at(-1)).toContain('error 2');
    expect(env.logs.join(' ')).not.toContain('after the wake');
    env.connector.stop();
  });

  it('keeps the quick retries when a second wake event comes (resume, then unlock-screen a few seconds later)', async () => {
    const env = setup({ replies: [status(500)] });
    env.connector.start();
    env.connector.resumed();
    await advance(SEC);
    env.connector.resumed(); // no request is on its way: the chain of the first event goes on
    await advance(RESUME_RETRY_MS[0]);
    expect(env.fetch).toHaveBeenCalledTimes(2);
    expect(env.logs.at(-1)).toContain('retry 2 after the wake');
    await advance(RESUME_RETRY_MS[1]);
    expect(env.fetch).toHaveBeenCalledTimes(3);
    expect(env.logs.at(-1)).toContain('retry 3 after the wake');
    env.connector.stop();
  });

  it('asks at once when the table is old, and not at all when it is fresh', async () => {
    const env = setup();
    env.connector.start();
    await advance(0);
    await advance(20 * MIN);
    env.connector.resumed();
    await advance(0);
    expect(env.fetch).toHaveBeenCalledTimes(1);
    // The computer sleeps for two hours: the clock moves and no timer fires.
    vi.setSystemTime(Date.now() + 2 * 60 * MIN);
    env.connector.resumed();
    await advance(0);
    expect(env.fetch).toHaveBeenCalledTimes(2);
    env.connector.stop();
  });
});

describe('the place', () => {
  it('another place drops the table and asks again at once', async () => {
    const env = setup();
    env.connector.start();
    await advance(0);
    expect(env.connector.rows()).toHaveLength(24);
    env.ctx.place = oslo;
    env.connector.poke();
    expect(env.connector.rows()).toBeNull();
    await advance(0);
    // The fixture is Reykjavik's, so the answer for Oslo is refused and the world stays simulated.
    expect(env.fetch).toHaveBeenCalledTimes(2);
    expect(env.urls[1]).toContain('latitude=59.9&longitude=10.7');
    expect(env.connector.rows()).toBeNull();
    env.connector.stop();
  });

  it('an answer that arrives after the place was changed is thrown away', async () => {
    let release;
    const slow = () =>
      new Promise((resolve) => {
        release = () => resolve(new Response(fixture));
      });
    const env = setup({ replies: [slow, ok] });
    env.connector.start();
    await advance(0);
    env.ctx.place = oslo;
    release();
    await advance(0);
    expect(env.cache.stored.fetchedAt).toBeNull();
    expect(env.connector.rows()).toBeNull();
    env.connector.stop();
  });
});

describe('the yes taken back while a request is on its way', () => {
  it('gives the request up, counts no error, and asks again at once when it is allowed again', async () => {
    let signal;
    const env = setup({
      replies: [
        (given) => {
          signal = given;
          return never(given);
        },
        ok,
      ],
    });
    env.connector.start();
    await advance(0);
    env.ctx.allowed = false;
    env.connector.poke();
    expect(signal.aborted).toBe(true);
    await advance(0);
    expect(env.logs).toEqual([]); // not a timeout, not an error of the schedule
    env.ctx.allowed = true;
    env.connector.poke();
    await advance(0);
    expect(env.fetch).toHaveBeenCalledTimes(2);
    expect(env.connector.rows()).toHaveLength(24);
    env.connector.stop();
  });

  it('keeps nothing of an answer that arrives all the same', async () => {
    let release;
    const env = setup({
      replies: [() => new Promise((resolve) => (release = () => resolve(ok())))],
    });
    env.connector.start();
    await advance(0);
    env.ctx.allowed = false;
    env.connector.poke();
    release();
    await advance(0);
    expect(env.cache.stored.rows).toHaveLength(0);
    expect(env.cache.stored.fetchedAt).toBeNull();
    env.connector.stop();
  });

  it('makes the world simulated at once, without waiting for the request to end', async () => {
    const env = setup({ replies: [ok, never] });
    env.connector.start();
    await advance(0);
    await advance(55 * MIN); // the hour minus the offset: the next request is on its way
    expect(env.fetch).toHaveBeenCalledTimes(2);
    env.ctx.allowed = false;
    env.connector.poke();
    expect(env.changes.at(-1)).toBeNull(); // in the same turn
    env.connector.stop();
  });

  it('ends the quick retries of a wake when nothing is usable, so a later error counts', async () => {
    const env = setup({ replies: [status(500)] });
    env.connector.start();
    env.connector.resumed();
    await advance(0);
    expect(env.logs.at(-1)).toContain('retry 1 after the wake');
    env.ctx.active = false; // another scene
    env.connector.poke();
    env.ctx.active = true;
    env.connector.poke();
    await advance(RESUME_RETRY_MS[0]);
    expect(env.fetch).toHaveBeenCalledTimes(2);
    expect(env.logs.at(-1)).toContain('(error 1,');
    env.connector.stop();
  });
});

describe('stop', () => {
  it('gives up the request, writes the cache, and asks for nothing more', async () => {
    const env = setup({ replies: [never] });
    env.connector.start();
    await advance(0);
    env.connector.stop();
    await advance(2 * 60 * MIN);
    expect(env.fetch).toHaveBeenCalledTimes(1);
    expect(env.cache.flush).toHaveBeenCalled();
  });
});

describe('readCapped', () => {
  it('reads a body in pieces and stops reading one that is over the limit', async () => {
    expect(await readCapped(new Response('hello'), 10)).toBe('hello');
    const chunk = new Uint8Array(1000);
    let sent = 0;
    const stream = new ReadableStream({
      pull(controller) {
        sent++;
        controller.enqueue(chunk);
      },
    });
    await expect(readCapped(new Response(stream), 4000)).rejects.toThrow('too long');
    expect(sent).toBeLessThan(10);
  });
});
