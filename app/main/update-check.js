// The app update check (docs/platform/03 section 3.5, DEC-20, DEC-38, DEC-96): once a day, and on "Check for
// updates...", the main process reads the `version:` line of electron-builder's `latest.yml` (Windows) or
// `latest-mac.yml` (macOS) from the project's GitHub Pages site and compares it with its own version. Nothing else of
// the file is used: the notice text and the address it opens are written here, so a forged answer can at most claim
// that a newer version exists. The app only tells; it installs nothing. Plain Node (the fetch is passed in), so it is
// unit-tested.

import { readJson, writeJsonAtomic } from './store.js';

// The one host the check talks to. The address is one constant, so a move of the Pages site is one change and one
// new version (DEC-96).
export const UPDATE_SITE = 'https://tuangatech.github.io/2ndDesktop/';
// What the notice opens: the project's download page on the same site (it offers the files of the newest release).
export const DOWNLOAD_PAGE = UPDATE_SITE;

const FEED_FILES = { win32: 'latest.yml', darwin: 'latest-mac.yml' };

export const MAX_BYTES = 16 * 1024; // the real files are about 500 bytes
export const TIMEOUT_MS = 10_000;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const RETRY_MS = 60 * 60 * 1000; // after a check that failed (no connection, a server error)
export const FIRST_DELAY_MS = 30_000; // a start never waits for the network, and a login start is busy enough
const MAX_TIMER_MS = 2 ** 31 - 1;

/** The address of the update file for this system, or null where there is none (the app is built for Windows and macOS only). */
export function feedUrl(platform, site = UPDATE_SITE) {
  const file = FEED_FILES[platform];
  return file ? new URL(file, site).href : null;
}

const VERSION_PATTERN = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})(?:-([0-9A-Za-z][0-9A-Za-z.-]{0,30}))?$/;

/**
 * The version on the first `version:` line of an update file, or null when there is none or it is not a plain version
 * (three numbers, and a short suffix such as `-beta.1`). Whatever else the text holds is never read or shown.
 * @param {unknown} text
 * @returns {string|null}
 */
export function parseVersion(text) {
  if (typeof text !== 'string') return null;
  const line = /^version:[ \t]*(.*?)[ \t]*\r?$/m.exec(text);
  if (!line) return null;
  const value = line[1].replace(/^(['"])(.*)\1$/, '$2');
  return VERSION_PATTERN.test(value) ? value : null;
}

function splitVersion(version) {
  const match = VERSION_PATTERN.exec(version);
  if (!match) return null;
  return { core: match.slice(1, 4).map(Number), pre: match[4] ? match[4].split('.') : [] };
}

function comparePre(a, b) {
  // No suffix is newer than any suffix (0.3.0 is after 0.3.0-beta.1); identifiers: numbers before words.
  if (!a.length || !b.length) return a.length === b.length ? 0 : a.length ? -1 : 1;
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if (a[i] === undefined) return -1;
    if (b[i] === undefined) return 1;
    const x = /^\d+$/.test(a[i]);
    const y = /^\d+$/.test(b[i]);
    if (x && y && Number(a[i]) !== Number(b[i])) return Number(a[i]) < Number(b[i]) ? -1 : 1;
    if (x !== y) return x ? -1 : 1;
    if (!x && !y && a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

/** -1, 0 or 1 for two versions; NaN when either is not a plain version. */
export function compareVersions(a, b) {
  const x = splitVersion(a);
  const y = splitVersion(b);
  if (!x || !y) return Number.NaN;
  for (let i = 0; i < 3; i += 1) if (x.core[i] !== y.core[i]) return x.core[i] < y.core[i] ? -1 : 1;
  return comparePre(x.pre, y.pre);
}

/** The body of `response` as text, at most `maxBytes`; throws the word `size` for a longer one (the rest is never read). */
async function readLimited(response, maxBytes) {
  const declared = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) throw new Error('size');
  if (!response.body?.getReader) throw new Error('format');
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new Error('size');
    }
    chunks.push(value);
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(Buffer.concat(chunks));
}

/**
 * One check. Never throws.
 * @param {{fetch: typeof fetch, url: string|null, current: string, timeoutMs?: number, maxBytes?: number}} options
 * @returns {Promise<{status: 'newer', version: string} | {status: 'current'} | {status: 'error', reason: string}>}
 */
export async function checkForUpdate({
  fetch,
  url,
  current,
  timeoutMs = TIMEOUT_MS,
  maxBytes = MAX_BYTES,
}) {
  if (!url) return { status: 'error', reason: 'unsupported' };
  try {
    // A redirect would send the request to another host: it is an error. The address is exact.
    const response = await fetch(url, {
      redirect: 'error',
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return { status: 'error', reason: `http ${response.status}` };
    const version = parseVersion(await readLimited(response, maxBytes));
    if (!version) return { status: 'error', reason: 'format' };
    return compareVersions(version, current) > 0
      ? { status: 'newer', version }
      : { status: 'current' };
  } catch (error) {
    const reason = error?.message === 'size' || error?.message === 'format' ? error.message : null;
    return {
      status: 'error',
      reason: reason ?? (error?.name === 'TimeoutError' ? 'timeout' : 'network'),
    };
  }
}

/**
 * The words of the answer to "Check for updates...": a message box with a title line, a detail line and, for a
 * newer version, a button that opens the download page.
 * @param {Awaited<ReturnType<typeof checkForUpdate>>} result
 * @param {string} current
 */
export function answerFor(result, current) {
  if (result.status === 'newer') {
    return {
      message: `Version ${result.version} is available.`,
      detail: `You have version ${current}.`,
      buttons: ['Open the download page', 'Close'],
    };
  }
  if (result.status === 'current') {
    return {
      message: 'You have the newest version.',
      detail: `Version ${current}.`,
      buttons: ['OK'],
    };
  }
  return {
    message: 'Could not check for updates.',
    detail: 'The update page did not answer. Check the internet connection and try again later.',
    buttons: ['OK'],
  };
}

/** What is kept between runs: when the last check succeeded and the newest version it found. */
export function createUpdateState({ file }) {
  return {
    read() {
      const read = readJson(file);
      const data =
        read.status === 'ok' && read.data && typeof read.data === 'object' ? read.data : {};
      return {
        checkedAt: Number.isFinite(data.checkedAt) ? data.checkedAt : 0,
        latest: parseVersion(`version: ${data.latest ?? ''}`),
      };
    },
    write(state) {
      try {
        writeJsonAtomic(file, state);
      } catch {
        // A check that cannot be remembered is made again at the next start.
      }
    },
  };
}

/**
 * The daily check and the version it found. `canRun` is false in a run from source, which never makes the daily
 * request by itself (the setting, the timer and "Check for updates..." all leave it alone).
 * The first check is made `firstDelayMs` after `start`, or later when one
 * was made less than a day ago; a check that failed is tried again after an hour. The setting "Tell me about updates"
 * stops the daily check and hides the notice; "Check for updates..." (`checkNow`) works whatever it says.
 * @param {{check: () => Promise<Awaited<ReturnType<typeof checkForUpdate>>>, current: string, enabled: () => boolean,
 *          canRun?: () => boolean,
 *          state: ReturnType<typeof createUpdateState>, onChange?: () => void, log?: (line: string) => void,
 *          now?: () => number, setTimer?: typeof setTimeout, clearTimer?: typeof clearTimeout,
 *          firstDelayMs?: number}} options
 */
export function createUpdateChecker({
  check,
  current,
  enabled,
  canRun = () => true,
  state,
  onChange = () => {},
  log = () => {},
  now = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  firstDelayMs = FIRST_DELAY_MS,
}) {
  let timer = null;
  let running = false;
  let stored = state.read();

  const stop = () => {
    if (timer) clearTimer(timer);
    timer = null;
  };
  const schedule = (delay) => {
    stop();
    if (!enabled() || !canRun()) return;
    timer = setTimer(() => daily(), Math.min(Math.max(0, delay), MAX_TIMER_MS));
    timer?.unref?.();
  };
  const settle = (result) => {
    if (result.status === 'error') {
      log(`update check failed (${result.reason})`);
      return;
    }
    stored = { checkedAt: now(), latest: result.status === 'newer' ? result.version : null };
    state.write(stored);
    log(
      result.status === 'newer'
        ? `update check: version ${result.version} is available`
        : 'update check: up to date',
    );
    onChange();
  };
  async function daily() {
    timer = null;
    if (!enabled() || running) return;
    running = true;
    let next = RETRY_MS;
    try {
      const result = await check();
      settle(result);
      if (result.status !== 'error') next = DAY_MS;
    } catch (error) {
      // Whatever broke (the menu refresh, say) must not end the daily check: it is planned again below.
      log(`update check broke (${error?.name ?? 'error'})`);
    } finally {
      running = false;
      schedule(next);
    }
  }

  return {
    /** Starts the daily check (call again after the setting changed). */
    start() {
      stop();
      if (!enabled() || !canRun()) return;
      const due = stored.checkedAt > 0 ? stored.checkedAt + DAY_MS - now() : 0; // 0: never checked
      // A clock set back must not stop the check for years: anything beyond a day is a day.
      schedule(Math.max(firstDelayMs, Math.min(due, DAY_MS)));
    },
    stop,
    /** The newer version to tell about, or null (setting off, nothing newer, or already installed). */
    available() {
      return enabled() && stored.latest && compareVersions(stored.latest, current) > 0
        ? stored.latest
        : null;
    },
    /** "Check for updates...": a check now, whatever the setting says. Returns the result. */
    async checkNow() {
      const result = await check();
      if (enabled()) {
        settle(result);
        if (result.status !== 'error') schedule(DAY_MS); // the next daily check counts from this one
      } else if (result.status === 'error') {
        log(`update check failed (${result.reason})`);
      }
      return result;
    },
  };
}
