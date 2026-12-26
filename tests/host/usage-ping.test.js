import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  FIRST_DELAY_MS,
  HOUR_MS,
  JITTER_MS,
  LOOK_MS,
  PING_URL,
  STAGING_URL,
  createPingState,
  createUsagePing,
  pingUrl,
  sendPing,
} from '../../app/main/usage-ping.js';

let dir;
let file;
let ids;
beforeEach(() => {
  ids = 0;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ping-'));
  file = path.join(dir, 'ping.json');
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('the address', () => {
  it('is always production for an installed app, whatever the environment says', () => {
    const env = { DESKTOP2_PING_URL: 'http://localhost:9/v1/ping' };
    expect(pingUrl({ isPackaged: true, env })).toBe(PING_URL);
  });

  it('is not production for the packaged test build', () => {
    const test = { isPackaged: true, channel: 'test' };
    expect(pingUrl({ ...test, env: {} })).toBeNull();
    expect(pingUrl({ ...test, env: { DESKTOP2_PING_URL: STAGING_URL } })).toBe(STAGING_URL);
  });

  it('is nowhere for a `-test` trial build', () => {
    expect(pingUrl({ isPackaged: true, channel: 'release', ping: 'off', env: {} })).toBeNull();
  });

  it('is nowhere for a run from source, unless a local server or staging is named', () => {
    const from = (value) => pingUrl({ isPackaged: false, env: { DESKTOP2_PING_URL: value } });
    expect(pingUrl({ isPackaged: false, env: {} })).toBeNull();
    expect(from(STAGING_URL)).toBe(STAGING_URL);
    expect(from('http://127.0.0.1:8080/v1/ping')).toBe('http://127.0.0.1:8080/v1/ping');
    for (const bad of [PING_URL, 'http://example.com/v1/ping', `${STAGING_URL}x`, 'nonsense'])
      expect(from(bad), bad).toBeNull();
  });
});

describe('sendPing against a server', () => {
  let server;
  afterEach(() => {
    server?.closeAllConnections();
    server?.close();
    server = null;
  });
  const serve = async (handler) => {
    server = http.createServer(handler);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    return `http://127.0.0.1:${server.address().port}/v1/ping`;
  };
  const post = (url, timeoutMs) => sendPing({ fetch, url, body: { v: 1 }, timeoutMs });

  it('posts the body as JSON and takes a 204 as sent', async () => {
    let seen;
    const url = await serve((request, response) => {
      let text = '';
      request.on('data', (chunk) => (text += chunk));
      request.on('end', () => {
        seen = { method: request.method, type: request.headers['content-type'], text };
        response.writeHead(204).end();
      });
    });
    expect(await post(url)).toEqual({ status: 'sent' });
    expect(seen).toEqual({ method: 'POST', type: 'application/json', text: '{"v":1}' });
  });

  it.each([
    [400, 'refused'],
    [413, 'refused'],
    [429, 'retry'],
    [500, 'retry'],
    [503, 'retry'],
  ])('reads %i as %s', async (code, status) => {
    const url = await serve((request, response) => response.writeHead(code).end());
    expect(await post(url)).toEqual({ status, reason: `http ${code}` });
  });

  it('does not follow a redirect', async () => {
    let hits = 0;
    const url = await serve((request, response) => {
      hits += 1;
      response.writeHead(307, { location: '/elsewhere' }).end();
    });
    expect(await post(url)).toEqual({ status: 'retry', reason: 'network' });
    expect(hits).toBe(1);
  });

  it('gives up on a slow server', async () => {
    const url = await serve(() => {});
    expect(await post(url, 100)).toEqual({ status: 'retry', reason: 'timeout' });
  });

  it('survives a server that is not there', async () => {
    const url = await serve(() => {});
    server.close();
    server = null;
    expect(await post(url)).toEqual({ status: 'retry', reason: 'network' });
  });
});

/** A ping with a hand-driven clock and timer. `run()` moves the clock to the timer and fires it. */
function rig({ answers = [], start = '2026-12-25T10:00:00Z', state, random = () => 0 } = {}) {
  let time = Date.parse(start);
  let pending = null;
  const sent = [];
  const logs = [];
  const ping = createUsagePing({
    send: async (body) => {
      sent.push(body);
      return answers.shift() ?? { status: 'sent' };
    },
    state: state ?? createPingState({ file }),
    describe: () => ({ scene: 'lake', mode: 'desktop' }),
    version: '0.4.1',
    platform: 'win32',
    log: (line) => logs.push(line),
    now: () => time,
    random,
    randomUUID: () => `00000000-0000-4000-8000-${String((ids += 1)).padStart(12, '0')}`,
    setTimer: (fn, delay) => (pending = { fn, delay }),
    clearTimer: () => (pending = null),
  });
  return {
    ping,
    sent,
    logs,
    delay: () => pending?.delay ?? null,
    set: (iso) => (time = Date.parse(iso)),
    time: () => time,
    async run() {
      const { fn, delay } = pending;
      time += delay;
      await fn();
    },
    /** Looks until the next request goes out. */
    async next() {
      const count = sent.length;
      while (sent.length === count) await this.run();
    },
  };
}
const fail = { status: 'retry', reason: 'network' };

describe('the daily ping', () => {
  it('waits 5 minutes, sends the seven fields, and only once a day', async () => {
    const r = rig();
    r.ping.start();
    expect(r.delay()).toBe(FIRST_DELAY_MS);
    await r.run();
    expect(r.sent).toEqual([
      {
        v: 1,
        scene: 'lake',
        app: '0.4.1',
        os: 'win32',
        mode: 'desktop',
        firstThisMonth: true,
        id: '00000000-0000-4000-8000-000000000001',
      },
    ]);
    expect(r.delay()).toBe(LOOK_MS);
    await r.run();
    expect(r.sent).toHaveLength(1);
  });

  it('keeps the id within a month and after a restart, and makes a new one in the next', async () => {
    const first = rig();
    first.ping.start();
    await first.run();
    const later = rig({ start: '2026-12-26T10:00:00Z' });
    later.ping.start();
    await later.run();
    expect(later.sent[0]).toMatchObject({ id: first.sent[0].id, firstThisMonth: false });
    later.set('2027-01-01T00:00:00Z');
    await later.run();
    expect(later.sent[1].firstThisMonth).toBe(true);
    expect(later.sent[1].id).not.toBe(first.sent[0].id);
  });

  it('saves the id before sending and retries with the same one', async () => {
    const r = rig({ answers: [fail] });
    r.ping.start();
    await r.run();
    expect(createPingState({ file }).read()).toMatchObject({ id: r.sent[0].id, sentDay: null });
    await r.next();
    expect(r.sent[1]).toEqual(r.sent[0]);
  });

  it('starts over with a new id when the file is damaged or holds nonsense', async () => {
    for (const text of ['{', '{"id":"me","idMonth":"2026-12","sentDay":5}']) {
      fs.writeFileSync(file, text);
      const r = rig();
      r.ping.start();
      await r.run();
      expect(r.sent[0].id).toMatch(/^00000000-0000-4000-8000-/); // a new one, not from the file
      fs.rmSync(path.join(dir, 'ping.backup.json'), { force: true });
    }
  });

  it('sends nothing when the id cannot be saved', async () => {
    const state = { read: () => ({}), write: () => false };
    const r = rig({ state });
    r.ping.start();
    await r.run();
    expect(r.sent).toEqual([]);
    expect(r.delay()).toBe(HOUR_MS);
  });

  it('waits 1, 2, 4, 8, 8 hours plus a random delay, and logs once until it succeeds', async () => {
    const r = rig({
      answers: [fail, fail, fail, fail, fail],
      start: '2026-12-25T00:00:00Z',
      random: () => 0.5,
    });
    r.ping.start();
    await r.next();
    const waits = [];
    for (let i = 0; i < 5; i += 1) {
      const before = r.time();
      await r.next();
      waits.push((r.time() - before - JITTER_MS / 2) / HOUR_MS);
      expect(r.delay()).toBeLessThanOrEqual(LOOK_MS);
    }
    expect(waits).toEqual([1, 2, 4, 8, 8]);
    expect(r.logs).toEqual(['usage ping failed (network)', 'usage ping sent again']);
  });

  it('ends a long wait when a new day starts, and starts again at 1 hour', async () => {
    const r = rig({ answers: [fail, fail, fail, fail, fail], start: '2026-12-25T16:00:00Z' });
    r.ping.start();
    for (let i = 0; i < 4; i += 1) await r.next(); // the 4th failure, at 23:05, waits 8 hours
    await r.next();
    expect(new Date(r.time()).toISOString()).toBe('2026-12-26T00:05:00.000Z');
    const before = r.time();
    await r.next();
    expect(r.time() - before).toBe(HOUR_MS);
  });

  it('does not try a refused request again that day, but does the next', async () => {
    const r = rig({ answers: [{ status: 'refused', reason: 'http 400' }] });
    r.ping.start();
    await r.run();
    await r.run();
    expect(r.sent).toHaveLength(1);
    r.set('2026-12-26T00:00:00Z');
    await r.run();
    expect(r.sent).toHaveLength(2);
  });

  it('names an unknown scene `other`, and survives a describe that throws', async () => {
    const bodies = [];
    let throws = true;
    let fire;
    const ping = createUsagePing({
      send: async (body) => (bodies.push(body), { status: 'sent' }),
      state: createPingState({ file }),
      describe: () => {
        if (throws) throw new Error('no window');
        return { scene: 'my-secret-scene', mode: 'window' };
      },
      version: '0.4.1',
      platform: 'darwin',
      setTimer: (fn) => (fire = fn),
    });
    ping.start();
    await fire();
    throws = false;
    await fire();
    expect(bodies).toMatchObject([{ scene: 'other', mode: 'window', os: 'darwin' }]);
  });

  it('sets no timer after stop', async () => {
    const r = rig();
    r.ping.start();
    r.ping.stop();
    expect(r.delay()).toBeNull();
  });
});
