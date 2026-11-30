import { _electron as electron } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Some editors set ELECTRON_RUN_AS_NODE, which would make Electron behave like Node.
const cleanEnv = { ...process.env };
delete cleanEnv.ELECTRON_RUN_AS_NODE;

export const HOUR = 60 * 60 * 1000;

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
      args: ['.'],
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
    if (app) {
      // A stuck Electron may not leave: the message must not be lost to the test's own timeout.
      const closed = app.close().catch(() => {});
      const gone = new Promise((resolve) => setTimeout(resolve, 5_000, 'stuck'));
      if ((await Promise.race([closed, gone])) === 'stuck') app.process().kill();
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
        `${error.message}\n--- last output of the app ---\n${output || '(none)'}`,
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
