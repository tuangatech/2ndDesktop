import { _electron as electron } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Some editors set ELECTRON_RUN_AS_NODE, which would make Electron behave like Node.
const cleanEnv = { ...process.env };
delete cleanEnv.ELECTRON_RUN_AS_NODE;

export const HOUR = 60 * 60 * 1000;

// Every test app has the same bundle id, and the tests end some of them with SIGKILL or a killed renderer, so macOS can ask
// "The last time you opened Electron, it unexpectedly quit while reopening windows. Do you want to try to reopen its windows
// again?" before the next app is ready, a modal question that nobody answers on a locked screen (M-23, update 3: a lead, not
// yet proven). AppKit reads this switch from the command line and then neither saves nor restores windows; the other systems
// get no extra argument, and nothing in the app reads the argument.
const ignoreSavedState =
  process.platform === 'darwin' ? ['-ApplePersistenceIgnoreState', 'YES'] : [];

/**
 * Starts the app in window mode with its own data folder. Pass `dataDir` to start again with the same save;
 * the folder is then left for the caller to remove.
 */
export async function launch({ dataDir, env = {}, startTimeout = 30_000 } = {}) {
  const ownsDir = !dataDir;
  const dir = dataDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'fishtank-e2e-'));
  const began = Date.now();
  // A start that takes more than 30 s is worth a look even where `startTimeout` allows it (M-23): the message of a
  // failed start carries the seconds it took, and what the app printed.
  let app = null;
  let output = '';
  let page;
  try {
    app = await electron.launch({
      timeout: startTimeout,
      args: ['.', ...ignoreSavedState],
      env: {
        ...cleanEnv,
        DESKTOP2_USER_DATA: dir,
        DESKTOP2_MODE: 'window',
        DESKTOP2_DEBUG: '1',
        DESKTOP2_TEST: '1',
        // The same fish, decorations and swimming on every run, and a scene that moves only when a test steps it, so
        // no test depends on where a fish happens to swim. A test that needs real time passes DESKTOP2_MANUAL_TIME: '0'.
        DESKTOP2_SEED: '20261121',
        DESKTOP2_MANUAL_TIME: '1',
        // On the owner's own machine the windows open without the focus, so a full run does not take their keyboard for minutes.
        // CI keeps the real focus (the path a player has); `DESKTOP2_TEST_QUIET=0` in the environment turns it off locally too, and
        // a test that is about focus passes `env: { DESKTOP2_TEST_QUIET: '0' }` to `launch` (two tests do, a few seconds in all).
        DESKTOP2_TEST_QUIET: process.env.CI || process.env.DESKTOP2_TEST_QUIET === '0' ? '0' : '1',
        ...env,
      },
    });
    for (const stream of [app.process().stdout, app.process().stderr]) {
      stream?.on('data', (chunk) => (output = (output + chunk).slice(-4000)));
    }
    page = await app.firstWindow({ timeout: startTimeout });
    await page.waitForFunction(() => window.__ready === true, null, { timeout: startTimeout });
  } catch (error) {
    const seconds = ((Date.now() - began) / 1000).toFixed(1);
    const pid = app?.process().pid;
    // On a Mac, what the app that never opened a window was doing (M-23): read before the app is asked to quit,
    // because the quit released the one that was stuck. It costs nothing when the start works.
    let inspected = '';
    if (pid && process.platform === 'darwin') {
      for (const [command, args] of [
        ['ps', ['-o', 'pid,ppid,stat,etime,pcpu', '-p', String(pid)]],
        ['sample', [String(pid), '1']],
      ]) {
        try {
          inspected += `\n$ ${command} ${args.join(' ')}\n${execFileSync(command, args, { encoding: 'utf8', timeout: 10_000 }).slice(0, 3000)}`;
        } catch {
          /* the process is gone, or the tool is not there */
        }
      }
    }
    if (app) {
      // A stuck Electron may not leave: the message must not be lost to the test's own timeout.
      const closed = app.close().catch(() => {});
      const gone = new Promise((resolve) => setTimeout(resolve, 5_000, 'stuck'));
      await Promise.race([closed, gone]);
    }
    if (pid) {
      // `close()` can return and leave the process (M-23, the Mac): a failed start leaves nothing beside the next tests.
      try {
        process.kill(pid, 0);
        process.kill(pid, 'SIGKILL');
      } catch {
        /* already gone */
      }
    }
    try {
      // Electron may still hold the folder for a moment (Windows says EPERM); the message matters more.
      if (ownsDir)
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch {
      /* left for the system to clean */
    }
    throw new Error(
      `the app did not start in ${seconds} s (load average ${os.loadavg().map((n) => n.toFixed(1))}): ` +
        `${error.message}\n--- last output of the app ---\n${output || '(none)'}${inspected}`,
      { cause: error },
    );
  }
  return {
    app,
    page,
    dir,
    recordFile: path.join(dir, 'records', 'fishtank.json'),
    close: async () => {
      await app.close();
      if (ownsDir) fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

export function makeDataDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'fishtank-e2e-'));
}
