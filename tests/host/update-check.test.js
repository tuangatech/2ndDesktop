import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DAY_MS,
  DOWNLOAD_PAGE,
  FIRST_DELAY_MS,
  MAX_BYTES,
  RETRY_MS,
  UPDATE_SITE,
  answerFor,
  checkForUpdate,
  compareVersions,
  createUpdateChecker,
  createUpdateState,
  feedUrl,
  parseVersion,
} from '../../app/main/update-check.js';

/** A fetch that answers with `body` (a string, or a list of chunks) and the given status and headers. */
const answer = (body, { status = 200, headers = {} } = {}) => {
  const chunks = (Array.isArray(body) ? body : [body]).map((c) => new TextEncoder().encode(c));
  let cancelled = false;
  const response = {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => headers[name.toLowerCase()] ?? null },
    body: {
      getReader: () => {
        let i = 0;
        return {
          read: async () =>
            i < chunks.length ? { done: false, value: chunks[i++] } : { done: true },
          cancel: async () => {
            cancelled = true;
          },
        };
      },
    },
  };
  return { fetch: async () => response, wasCancelled: () => cancelled };
};

describe('the address', () => {
  it('is one host on Pages, one file per system, and nothing for another system', () => {
    expect(UPDATE_SITE).toBe('https://tuangatech.github.io/2ndDesktop/');
    expect(feedUrl('win32')).toBe('https://tuangatech.github.io/2ndDesktop/latest.yml');
    expect(feedUrl('darwin')).toBe('https://tuangatech.github.io/2ndDesktop/latest-mac.yml');
    expect(feedUrl('linux')).toBeNull();
  });

  it('opens the download page on the same host, never an address from the file', () => {
    expect(new URL(DOWNLOAD_PAGE).origin).toBe(new URL(UPDATE_SITE).origin);
  });
});

describe('parseVersion', () => {
  it('reads the version line of a real file', () => {
    const file =
      "version: 0.3.0\nfiles:\n  - url: a.exe\n    sha512: x\npath: a.exe\nreleaseDate: '2026-11-29T20:36:51.687Z'\n";
    expect(parseVersion(file)).toBe('0.3.0');
    expect(parseVersion('version: 0.3.0\r\nfiles:\r\n')).toBe('0.3.0');
    expect(parseVersion('version: "0.3.1-beta.2"\n')).toBe('0.3.1-beta.2');
    expect(parseVersion("version: '1.0.0'")).toBe('1.0.0');
  });

  it('takes the first version line only, and only from the start of a line', () => {
    expect(parseVersion('version: 0.3.0\nversion: 9.9.9\n')).toBe('0.3.0');
    expect(parseVersion('files:\n    version: 9.9.9\n')).toBeNull();
    expect(parseVersion('# version: 9.9.9\n')).toBeNull();
  });

  it('refuses anything that is not a plain version, so no text of the file can reach the notice', () => {
    for (const bad of [
      '',
      'version:',
      'version: latest',
      'version: 1.2',
      'version: 1.2.3.4',
      'version: 1.2.3 and click here',
      'version: 1.2.3; rm -rf',
      'version: <b>1.2.3</b>',
      'version: 99999.0.0',
      'version: 1.2.3-' + 'a'.repeat(40),
      'version: 1.2.3-',
      'version: -1.2.3',
      'version: 0x1.2.3',
    ]) {
      expect(parseVersion(bad), bad).toBeNull();
    }
    expect(parseVersion(null)).toBeNull();
    expect(parseVersion({ version: '1.2.3' })).toBeNull();
  });
});

describe('compareVersions', () => {
  it('orders numbers as numbers', () => {
    expect(compareVersions('0.3.1', '0.3.0')).toBe(1);
    expect(compareVersions('0.3.0', '0.3.0')).toBe(0);
    expect(compareVersions('0.2.9', '0.3.0')).toBe(-1);
    expect(compareVersions('0.10.0', '0.9.0')).toBe(1);
    expect(compareVersions('1.0.0', '0.99.99')).toBe(1);
  });

  it('puts a suffixed version before its release, and orders the suffixes', () => {
    expect(compareVersions('0.3.0-beta.1', '0.3.0')).toBe(-1);
    expect(compareVersions('0.3.0', '0.3.0-beta.1')).toBe(1);
    expect(compareVersions('0.3.0-beta.2', '0.3.0-beta.10')).toBe(-1);
    expect(compareVersions('0.3.0-beta.1', '0.3.0-beta')).toBe(1);
    expect(compareVersions('0.3.0-1', '0.3.0-beta')).toBe(-1);
    expect(compareVersions('0.3.0-alpha', '0.3.0-beta')).toBe(-1);
  });

  it('gives NaN, never "newer", for something that is not a version', () => {
    expect(compareVersions('x', '0.3.0')).toBeNaN();
    expect(compareVersions('0.3.0', '')).toBeNaN();
  });
});

describe('checkForUpdate', () => {
  const url = 'https://tuangatech.github.io/2ndDesktop/latest.yml';
  const run = (fetch, extra = {}) => checkForUpdate({ fetch, url, current: '0.3.0', ...extra });

  it('says newer, with the version, for a higher version', async () => {
    expect(await run(answer('version: 0.4.0\n').fetch)).toEqual({
      status: 'newer',
      version: '0.4.0',
    });
  });

  it('says current for the same version and for a lower one (a build ahead of the release)', async () => {
    expect(await run(answer('version: 0.3.0\n').fetch)).toEqual({ status: 'current' });
    expect(await run(answer('version: 0.2.0\n').fetch)).toEqual({ status: 'current' });
  });

  it('asks for exactly this address, with no redirect, no cookies and no cache, and a time limit', async () => {
    let seen;
    const { fetch } = answer('version: 0.4.0\n');
    await run(async (...args) => {
      seen = args;
      return fetch();
    });
    expect(seen[0]).toBe(url);
    expect(seen[1]).toMatchObject({ redirect: 'error', credentials: 'omit', cache: 'no-store' });
    expect(seen[1].signal).toBeInstanceOf(AbortSignal);
  });

  it('refuses a forged file: no version, a text that is not a version, a page of HTML', async () => {
    for (const body of ['<html>version: 0.4.0</html>', 'hello', 'version: Click here!\n', '']) {
      expect(await run(answer(body).fetch), body).toEqual({ status: 'error', reason: 'format' });
    }
  });

  it('refuses a huge file by its size, and by what it really sends when the size is missing or false', async () => {
    const big = 'a'.repeat(MAX_BYTES + 1);
    expect(
      await run(answer('version: 0.4.0\n', { headers: { 'content-length': String(1e9) } }).fetch),
    ).toEqual({
      status: 'error',
      reason: 'size',
    });
    const streamed = answer(['version: 0.4.0\n', big, 'more']);
    expect(await run(streamed.fetch)).toEqual({ status: 'error', reason: 'size' });
    expect(streamed.wasCancelled()).toBe(true); // the rest is never read
    const liar = answer(big, { headers: { 'content-length': '10' } });
    expect(await run(liar.fetch)).toEqual({ status: 'error', reason: 'size' });
  });

  it('is an error for a status that is not 2xx, a refused redirect, no network and a timeout', async () => {
    expect(await run(answer('version: 0.4.0\n', { status: 404 }).fetch)).toEqual({
      status: 'error',
      reason: 'http 404',
    });
    expect(
      await run(async () => {
        throw new TypeError('redirect mode is set to error');
      }),
    ).toEqual({ status: 'error', reason: 'network' });
    expect(
      await run(async () => {
        throw Object.assign(new Error('x'), { name: 'TimeoutError' });
      }),
    ).toEqual({ status: 'error', reason: 'timeout' });
  });

  it('has nothing to ask on a system without an update file', async () => {
    expect(await checkForUpdate({ fetch: answer('').fetch, url: null, current: '0.3.0' })).toEqual({
      status: 'error',
      reason: 'unsupported',
    });
  });
});

describe('answerFor', () => {
  it('writes the words itself, and offers the download page only for a newer version', () => {
    expect(answerFor({ status: 'newer', version: '0.4.0' }, '0.3.0')).toEqual({
      message: 'Version 0.4.0 is available.',
      detail: 'You have version 0.3.0.',
      buttons: ['Open the download page', 'Close'],
    });
    expect(answerFor({ status: 'current' }, '0.3.0').buttons).toEqual(['OK']);
    expect(answerFor({ status: 'error', reason: 'network' }, '0.3.0').message).toBe(
      'Could not check for updates.',
    );
  });
});

const NOW = 10 * DAY_MS;

describe('the daily check', () => {
  let dir;
  let file;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'update-check-'));
    file = path.join(dir, 'update.json');
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  /** A checker with a fake clock and fake timers: `timers` is the list of waiting timers (delay and callback). */
  function make({
    results = [{ status: 'current' }],
    enabled = true,
    current = '0.3.0',
    clock = NOW,
    onChange = () => {},
    canRun = () => true,
  } = {}) {
    const state = { enabled, clock };
    const timers = [];
    const cleared = [];
    const lines = [];
    let changes = 0;
    let calls = 0;
    const checker = createUpdateChecker({
      check: async () => results[Math.min(calls++, results.length - 1)],
      current,
      enabled: () => state.enabled,
      state: createUpdateState({ file }),
      canRun,
      onChange: () => {
        changes += 1;
        onChange();
      },
      log: (line) => lines.push(line),
      now: () => state.clock,
      setTimer: (callback, delay) => {
        const timer = { callback, delay, unref() {} };
        timers.push(timer);
        return timer;
      },
      clearTimer: (timer) => cleared.push(timer),
    });
    return { checker, state, timers, cleared, lines, changes: () => changes, calls: () => calls };
  }

  it('makes the first check 30 seconds after the start, when none was made before', () => {
    const { checker, timers } = make();
    checker.start();
    expect(timers.map((t) => t.delay)).toEqual([FIRST_DELAY_MS]);
  });

  it('waits for the rest of the day when the last check is less than a day old', () => {
    fs.writeFileSync(file, JSON.stringify({ checkedAt: NOW - 3_600_000, latest: null }));
    const { checker, timers } = make();
    checker.start();
    expect(timers[0].delay).toBe(DAY_MS - 3_600_000);
  });

  it('does not wait more than a day when the clock was set back', () => {
    fs.writeFileSync(file, JSON.stringify({ checkedAt: NOW + 10 * DAY_MS, latest: null }));
    const { checker, timers } = make();
    checker.start();
    expect(timers[0].delay).toBe(DAY_MS);
  });

  it('checks, remembers the answer, tells the menu, and plans the next check a day later', async () => {
    const { checker, timers, changes, lines } = make({
      results: [{ status: 'newer', version: '0.4.0' }],
    });
    checker.start();
    expect(checker.available()).toBeNull();
    await timers[0].callback();
    expect(checker.available()).toBe('0.4.0');
    expect(changes()).toBe(1);
    expect(lines).toEqual(['update check: version 0.4.0 is available']);
    expect(timers[1].delay).toBe(DAY_MS);
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({
      checkedAt: NOW,
      latest: '0.4.0',
    });
  });

  it('knows the newer version at the next start, before any network answer, and forgets it once installed', () => {
    fs.writeFileSync(file, JSON.stringify({ checkedAt: NOW, latest: '0.4.0' }));
    expect(make().checker.available()).toBe('0.4.0');
    expect(make({ current: '0.4.0' }).checker.available()).toBeNull();
    expect(make({ current: '0.5.0' }).checker.available()).toBeNull();
  });

  it('ignores a damaged or forged state file', () => {
    for (const content of [
      'not json',
      '{"latest":"<b>9</b>","checkedAt":"soon"}',
      '[1,2]',
      'null',
    ]) {
      fs.writeFileSync(file, content);
      const { checker, timers } = make();
      expect(checker.available(), content).toBeNull();
      checker.start();
      expect(timers[0].delay).toBe(FIRST_DELAY_MS);
    }
  });

  it('tries again after an hour when the check failed, and keeps what it knew', async () => {
    fs.writeFileSync(file, JSON.stringify({ checkedAt: 5, latest: '0.4.0' }));
    const { checker, timers, lines } = make({ results: [{ status: 'error', reason: 'network' }] });
    checker.start();
    await timers[0].callback();
    expect(timers[1].delay).toBe(RETRY_MS);
    expect(lines).toEqual(['update check failed (network)']);
    expect(checker.available()).toBe('0.4.0');
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).checkedAt).toBe(5);
  });

  it('does nothing with the setting off: no timer, no notice, and no check when a timer still fires', async () => {
    fs.writeFileSync(file, JSON.stringify({ checkedAt: 1, latest: '0.4.0' }));
    const off = make({ enabled: false });
    off.checker.start();
    expect(off.timers).toEqual([]);
    expect(off.checker.available()).toBeNull();

    const on = make();
    on.checker.start();
    on.state.enabled = false;
    await on.timers[0].callback();
    expect(on.calls()).toBe(0);
  });

  it('stops the timer when started again with the setting off, and starts it again when it is on', () => {
    const { checker, state, timers, cleared } = make();
    checker.start();
    state.enabled = false;
    checker.start();
    expect(cleared).toEqual([timers[0]]);
    expect(timers).toHaveLength(1);
    state.enabled = true;
    checker.start();
    expect(timers).toHaveLength(2);
  });

  it('checks on demand whatever the setting says, and keeps the answer only when the setting is on', async () => {
    const off = make({ enabled: false, results: [{ status: 'newer', version: '0.4.0' }] });
    expect(await off.checker.checkNow()).toEqual({ status: 'newer', version: '0.4.0' });
    expect(off.checker.available()).toBeNull();
    expect(fs.existsSync(file)).toBe(false);

    const on = make({ results: [{ status: 'newer', version: '0.4.0' }] });
    await on.checker.checkNow();
    expect(on.checker.available()).toBe('0.4.0');
    expect(on.timers.at(-1).delay).toBe(DAY_MS);
  });

  it('plans the next check even when the menu refresh throws, and logs it', async () => {
    const { checker, timers, lines } = make({
      results: [{ status: 'newer', version: '0.4.0' }],
      onChange: () => {
        throw new Error('menu');
      },
    });
    checker.start();
    await expect(timers[0].callback()).resolves.toBeUndefined();
    expect(timers).toHaveLength(2);
    expect(timers[1].delay).toBe(RETRY_MS);
    expect(lines.at(-1)).toBe('update check broke (Error)');
  });

  it('makes no daily check where it must not run (a run from source), however often it is started', async () => {
    const { checker, state, timers } = make({ canRun: () => false });
    checker.start();
    state.enabled = false;
    state.enabled = true;
    checker.start();
    expect(timers).toEqual([]);
    await checker.checkNow(); // a check on demand still works, and it plans nothing
    expect(timers).toEqual([]);
  });

  it('is never run twice at once by the timer', async () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const timers = [];
    let calls = 0;
    const checker = createUpdateChecker({
      check: async () => {
        calls += 1;
        await gate;
        return { status: 'current' };
      },
      current: '0.3.0',
      enabled: () => true,
      state: createUpdateState({ file }),
      setTimer: (callback, delay) => {
        const timer = { callback, delay, unref() {} };
        timers.push(timer);
        return timer;
      },
      clearTimer: () => {},
    });
    checker.start();
    const first = timers[0].callback();
    const second = timers[0].callback();
    release();
    await Promise.all([first, second]);
    expect(calls).toBe(1);
  });
});
