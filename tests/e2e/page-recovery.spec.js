import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';

// A killed renderer and a page stuck in a loop are recovered (docs/platform/01 section 4, DEC-74). The watch asks the page
// every 400 ms here instead of every 10 s (DESKTOP2_TEST_WATCH_MS, tests only).
const env = { DESKTOP2_TEST_WATCH_MS: '400' };

const tabPid = (app) =>
  app.evaluate(
    ({ app: electronApp }) =>
      electronApp.getAppMetrics().find((m) => m.type === 'Tab')?.pid ?? null,
  );
const pageReady = (app) =>
  app
    .evaluate(({ BrowserWindow }) => {
      const contents = BrowserWindow.getAllWindows()[0]?.webContents;
      if (!contents || contents.isCrashed() || contents.isLoading()) return false;
      return contents.executeJavaScript('window.__ready === true');
    })
    .catch(() => false);
const activeScene = (app) =>
  app
    .evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(
        'window.desktop2.getAppInfo().then((info) => info.activeScene)',
      ),
    )
    .catch(() => null);

/** Waits until the page runs in a renderer other than `oldPid` and says it is ready. */
async function recovered(app, oldPid) {
  await expect
    .poll(async () => ((await pageReady(app)) ? await tabPid(app) : null), { timeout: 20_000 })
    .not.toBe(oldPid);
  await expect.poll(() => pageReady(app), { timeout: 20_000 }).toBe(true);
}

test('a killed renderer is replaced: the page is loaded again', { tag: '@alone' }, async () => {
  const run = await launch({ env });
  try {
    const old = await tabPid(run.app);
    expect(old).not.toBeNull();
    process.kill(old);
    await recovered(run.app, old);
    expect(await activeScene(run.app)).toBe('fishtank');
  } finally {
    await run.close();
  }
});

test('a page stuck in a loop is found and replaced', { tag: '@alone' }, async () => {
  const run = await launch({ env });
  try {
    const old = await tabPid(run.app);
    run.page
      .evaluate(() =>
        setTimeout(() => {
          for (;;);
        }, 10),
      )
      .catch(() => {});
    await recovered(run.app, old);
  } finally {
    await run.close();
  }
});

test('a scene that dies three times gives way to the bundled one', { tag: '@alone' }, async () => {
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: 'farmhouse' }));
  const run = await launch({ dataDir: dir, env });
  try {
    expect(await activeScene(run.app)).toBe('farmhouse');
    for (let i = 0; i < 3; i++) {
      const old = await tabPid(run.app);
      process.kill(old);
      await recovered(run.app, old);
    }
    await expect.poll(() => activeScene(run.app), { timeout: 10_000 }).toBe('fishtank');
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8')).activeScene).toBe(
      'fishtank',
    );
  } finally {
    await run.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
