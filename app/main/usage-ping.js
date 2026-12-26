// The daily usage ping (docs/platform/07-usage-ping.md; the API in 08-usage-ping-api.md; DEC-185, DEC-192): once a
// UTC day an installed app tells the project's server which scene it shows. Nothing waits for it, nothing is queued,
// and nothing here throws: a server that is slow, broken or gone changes nothing else. Plain Node (the fetch, the
// clock, the timers and the random numbers are passed in), so it is unit-tested.

import { randomUUID as newUUID } from 'node:crypto';
import { readJson, writeJsonAtomic } from './store.js';

// Built into every release, so an installed app sends here for good (08, section 1).
export const PING_URL = 'https://usage-ping.desknotes-server.workers.dev/v1/ping';
// Only a run from source may be pointed here, by DESKTOP2_PING_URL.
export const STAGING_URL = 'https://usage-ping-staging.desknotes-server.workers.dev/v1/ping';

export const TIMEOUT_MS = 10_000;
export const HOUR_MS = 60 * 60 * 1000;
export const FIRST_DELAY_MS = 5 * 60 * 1000;
export const LOOK_MS = HOUR_MS; // an app on the desktop runs for days
export const JITTER_MS = 10 * 60 * 1000; // so that all installs do not return together when the server does
const MAX_WAIT_HOURS = 8;

// The scenes the server knows. Any other is sent as `other`, so no private name leaves the computer.
const SCENES = new Set(['fishtank', 'farmhouse', 'lake']);
const SYSTEMS = new Set(['win32', 'darwin']);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_PATTERN = /^\d{4}-\d{2}$/;

/**
 * Where to send, or null for nowhere. An installed release: always the production address. A run from source, the
 * packaged test build (channel "test") and a `-test` trial build (`ping` "off", set by release.yml): nowhere, unless
 * DESKTOP2_PING_URL names a local server or exactly the staging address (an installed build has removed it, but for the
 * test build).
 */
export function pingUrl({ isPackaged, channel, ping, env = {} }) {
  if (isPackaged && channel !== 'test' && ping !== 'off') return PING_URL;
  const value = env.DESKTOP2_PING_URL;
  if (!value) return null;
  if (value === STAGING_URL) return value;
  try {
    const url = new URL(value);
    const local = url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname);
    return local ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * One request. Never throws. `refused` is a request the server will not take, so it is not tried again today.
 * @returns {Promise<{status: 'sent'} | {status: 'retry'|'refused', reason: string}>}
 */
export async function sendPing({ fetch, url, body, timeoutMs = TIMEOUT_MS }) {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': '2ndDesktop' },
      body: JSON.stringify(body),
      redirect: 'error', // the address is exact
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(timeoutMs),
    });
    response.body?.cancel?.().catch?.(() => {}); // only the status is read
    if (response.ok) return { status: 'sent' };
    const { status } = response;
    const refused = status >= 400 && status < 500 && status !== 429;
    return { status: refused ? 'refused' : 'retry', reason: `http ${status}` };
  } catch (error) {
    return { status: 'retry', reason: error?.name === 'TimeoutError' ? 'timeout' : 'network' };
  }
}

const matching = (value, pattern) =>
  typeof value === 'string' && pattern.test(value) ? value : null;

/** What is kept between runs (`ping.json`): the day and month last sent, and this month's id. */
export function createPingState({ file }) {
  return {
    read() {
      let data = {};
      try {
        const read = readJson(file);
        if (read.status === 'ok' && read.data && typeof read.data === 'object') data = read.data;
      } catch {
        // As a missing file.
      }
      return {
        sentDay: matching(data.sentDay, DAY_PATTERN),
        sentMonth: matching(data.sentMonth, MONTH_PATTERN),
        id: matching(data.id, ID_PATTERN),
        idMonth: matching(data.idMonth, MONTH_PATTERN),
      };
    },
    /** False when it could not be saved. */
    write(state) {
      try {
        writeJsonAtomic(file, state);
        return true;
      } catch {
        return false;
      }
    },
  };
}

/**
 * The daily ping. The first look is 5 minutes after `start`, then hourly; it sends when nothing was sent in this UTC
 * day. After a failure it waits 1, 2, 4, then 8 hours, plus up to 10 minutes; a new day ends the wait and starts again
 * at 1. A wait is a time on the clock, looked at hourly, so it does not depend on one long timer.
 * @param {{send: (body: object) => ReturnType<typeof sendPing>,
 *          state: ReturnType<typeof createPingState>,
 *          describe: () => {scene: string, mode: string}, version: string, platform: string,
 *          log?: (line: string) => void, now?: () => number, random?: () => number,
 *          randomUUID?: () => string, setTimer?: typeof setTimeout, clearTimer?: typeof clearTimeout,
 *          firstDelayMs?: number}} options
 */
export function createUsagePing({
  send,
  state,
  describe,
  version,
  platform,
  log = () => {},
  now = Date.now,
  random = Math.random,
  randomUUID = newUUID,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  firstDelayMs = FIRST_DELAY_MS,
}) {
  let timer = null;
  let started = false;
  let running = false;
  let failures = 0;
  let failureDay = null;
  let retryAt = 0;
  let refusedDay = null;
  let stored = null;

  const schedule = (delay) => {
    if (timer) clearTimer(timer);
    timer = null;
    if (!started) return;
    timer = setTimer(() => look(), delay);
    timer?.unref?.();
  };

  const failed = (today, reason) => {
    if (failureDay !== today) {
      failureDay = today;
      failures = 0;
      log(`usage ping failed (${reason})`);
    }
    failures += 1;
    const hours = Math.min(2 ** (failures - 1), MAX_WAIT_HOURS);
    const wait = hours * HOUR_MS + Math.floor(random() * JITTER_MS);
    retryAt = now() + wait;
    return Math.min(wait, LOOK_MS);
  };

  /** One attempt if one is due. Returns how long to wait until the next look. */
  async function attempt() {
    const today = new Date(now()).toISOString().slice(0, 10);
    const month = today.slice(0, 7);
    // Read once: what was sent stays known in this run even when the file cannot be written.
    stored ??= state.read();
    if (stored.sentDay === today || refusedDay === today) return LOOK_MS;
    if (failureDay === today && now() < retryAt) return Math.min(retryAt - now(), LOOK_MS);

    if (!stored.id || stored.idMonth !== month) {
      const next = { ...stored, id: randomUUID(), idMonth: month };
      // Saved before it is sent, so a retry carries the same one. Unsaved: send nothing.
      if (!state.write(next)) return failed(today, 'save');
      stored = next;
    }
    const { scene, mode } = describe();
    const result = await send({
      v: 1,
      scene: SCENES.has(scene) ? scene : 'other',
      app: version,
      os: platform,
      mode: mode === 'desktop' ? 'desktop' : 'window',
      firstThisMonth: stored.sentMonth !== month,
      id: stored.id,
    });

    if (result.status === 'retry') return failed(today, result.reason);
    if (result.status === 'refused') {
      refusedDay = today;
      log(`usage ping refused (${result.reason})`);
      return LOOK_MS;
    }
    stored = { ...stored, sentDay: today, sentMonth: month };
    state.write(stored);
    if (failureDay) log('usage ping sent again');
    failures = 0;
    failureDay = null;
    return LOOK_MS;
  }

  async function look() {
    timer = null;
    if (running) return;
    running = true;
    let next = LOOK_MS;
    try {
      next = await attempt();
    } catch (error) {
      log(`usage ping broke (${error?.name ?? 'error'})`);
    } finally {
      running = false;
      schedule(next);
    }
  }

  return {
    start() {
      if (started || !SYSTEMS.has(platform)) return;
      started = true;
      if (!running) schedule(firstDelayMs);
    },
    stop() {
      started = false;
      if (timer) clearTimer(timer);
      timer = null;
    },
  };
}
