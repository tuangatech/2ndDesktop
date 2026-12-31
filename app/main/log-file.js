// The app's small text log (`desktop-spike.log` in the data folder) and a limiter for lines that come from the page.
// The file stays under a size: when the next line would pass it, the file becomes `<name>.old` (the one before is
// replaced) and a new one starts. Every line is cleaned (home folder, user name) when it is written, because a stack
// trace in an error line holds a path. Plain Node (no Electron), so it is unit-tested.
import fs from 'node:fs';
import path from 'node:path';

export const MAX_LOG_BYTES = 1024 * 1024;

/**
 * @param {object} options
 * @param {string | (() => string)} options.file  the log file, or a function that gives it (the data folder can change at start)
 * @param {number} [options.maxBytes]
 * @param {(text: string) => string} [options.clean]  applied to every line
 * @returns {{write: (line: string) => void}}  `write` never throws: logging must never break the app
 */
export function createLogFile({ file, maxBytes = MAX_LOG_BYTES, clean = (text) => text }) {
  let knownFile = null;
  let size = 0;
  return {
    write(line) {
      try {
        const target = typeof file === 'function' ? file() : file;
        const text = `${clean(String(line))}\n`;
        const bytes = Buffer.byteLength(text);
        if (target !== knownFile) {
          fs.mkdirSync(path.dirname(target), { recursive: true });
          knownFile = target;
          try {
            size = fs.statSync(target).size;
          } catch {
            size = 0;
          }
        }
        if (size > 0 && size + bytes > maxBytes) {
          fs.renameSync(target, target.replace(/\.log$/, '.old.log'));
          size = 0;
        }
        fs.appendFileSync(target, text);
        size += bytes;
      } catch {
        // Logging must never break the app.
      }
    },
  };
}

/**
 * The app's console is a pipe when a terminal or a test runner started it. When that one goes away, a write ends in an
 * `error` event on the stream; with no listener that is an uncaught exception, which is logged, which writes to the
 * console again: a loop that takes a whole processor core until the app is killed. The log file has every line, so an
 * error of the console is dropped.
 * @param {Array<import('node:events').EventEmitter | null | undefined>} [streams]
 */
export function ignoreConsoleErrors(streams = [process.stdout, process.stderr]) {
  for (const stream of streams) stream?.on('error', () => {});
}

/**
 * Text from the page, made fit for one log line: anything that is not text becomes empty, control characters (a new
 * line would let a page write a line that looks like the app's own) become spaces, and the rest is cut to `max`.
 * The main process does this itself; it does not rely on the page or the preload having done it
 * (docs/platform/02 section 4).
 * @param {unknown} value
 * @param {number} max  characters
 * @returns {string}
 */
export function pageLine(value, max) {
  if (typeof value !== 'string') return '';
  return Array.from(value.slice(0, max), (c) => {
    const code = c.charCodeAt(0);
    return code < 32 || code === 127 ? ' ' : c;
  }).join('');
}

/**
 * A handler of a page's calls that lets at most `perSecond` calls through a second; the others are left out, and the next
 * call that gets through writes one line with the count (so a flood is one line, not thousands).
 * With `keepNewest` the newest call that was over the limit is kept and made when the second is over (a save of state must
 * not lose its last change).
 * @param {(...args: any[]) => void} handler
 * @param {{perSecond?: number, what?: string, log: (line: string) => void, now?: () => number, keepNewest?: boolean,
 *   setTimer?: (fn: () => void, ms: number) => any}} options
 */
export function limitHandler(
  handler,
  {
    perSecond = 20,
    what = 'lines',
    log,
    now = Date.now,
    keepNewest = false,
    setTimer = setTimeout,
  },
) {
  const limit = createLineLimiter({ perSecond, now });
  let newest = null;
  let timer = null;
  const call = (...args) => {
    if (!limit.allow()) {
      // With `keepNewest` the last call of a burst is not lost: it goes through when the second is over.
      if (keepNewest) {
        newest = args;
        timer ??= setTimer(
          () => {
            timer = null;
            const kept = newest;
            newest = null;
            if (kept) call(...kept);
          },
          1000 - (now() % 1000) + 5,
        );
      }
      return;
    }
    const dropped = limit.takeDropped();
    if (dropped > 0) {
      log(
        `renderer: ${dropped} ${what} left out (more than ${perSecond} a second)` +
          (keepNewest ? ', the newest kept' : ''),
      );
    }
    handler(...args);
  };
  return call;
}

/**
 * Lets at most `perSecond` lines through in each second and counts the rest, so a page that talks a lot cannot fill the
 * log or the disk (docs/platform/02 section 4: 20 lines a second).
 * @param {{perSecond?: number, now?: () => number}} [options]
 */
export function createLineLimiter({ perSecond = 20, now = Date.now } = {}) {
  let second = -1;
  let used = 0;
  let dropped = 0;
  return {
    /** True when this line may be written. */
    allow() {
      const current = Math.floor(now() / 1000);
      if (current !== second) {
        second = current;
        used = 0;
      }
      if (used >= perSecond) {
        dropped++;
        return false;
      }
      used++;
      return true;
    },
    /** How many lines were refused since the last call; the count starts again. */
    takeDropped() {
      const count = dropped;
      dropped = 0;
      return count;
    },
  };
}
