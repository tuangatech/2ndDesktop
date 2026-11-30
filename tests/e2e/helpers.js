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
  const app = await electron.launch({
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
  // What the app prints is kept, so a start that is too slow says what it was doing (M-23).
  let output = '';
  for (const stream of [app.process().stdout, app.process().stderr]) {
    stream?.on('data', (chunk) => (output = (output + chunk).slice(-4000)));
  }
  let page;
  try {
    page = await app.firstWindow({ timeout: startTimeout });
    await page.waitForFunction(() => window.__ready === true);
  } catch (error) {
    const seconds = ((Date.now() - began) / 1000).toFixed(1);
    await app.close().catch(() => {});
    if (ownsDir) fs.rmSync(dir, { recursive: true, force: true });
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
