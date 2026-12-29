import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';

// A killed renderer and a page stuck in a loop are recovered (docs/platform/01 section 4, DEC-74).

// Only the hung page needs the watch: the other failures are reported at once, and keep the normal 10 s. Here the watch
// asks every 1.5 s and waits 1.5 s (DESKTOP2_TEST_WATCH_MS, tests only). A starting page does not answer while it builds
// its scene and draws its first frame, so a shorter wait ends a healthy renderer on a slow or busy machine: at 400 ms,
// about 2 s of starting was enough. Three silent questions now take about 8 s.
const hangEnv = { DESKTOP2_TEST_WATCH_MS: '1500' };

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

test('a killed renderer is replaced: the page is loaded again', async () => {
  const run = await launch();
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

test('a page stuck in a loop is found and replaced', async () => {
  const run = await launch({ env: hangEnv });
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

test('a scene that dies three times gives way to the bundled one', async () => {
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: 'farmhouse' }));
  const run = await launch({ dataDir: dir });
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

// A page that is alive but whose scene does not work (DEC-205): the page says so, and it counts like a page that died.
for (const what of ['update', 'drawing']) {
  test(`a scene whose ${what} keeps throwing is loaded again`, async () => {
    const run = await launch({ env: { DESKTOP2_MANUAL_TIME: '0' } });
    try {
      await run.page.evaluate((part) => {
        const fail = () => {
          throw new Error(`asked to fail: ${part}`);
        };
        window.broken = true;
        if (part === 'update') window.__scene.fishtank.update = fail;
        else window.__scene.app.renderer.render = fail;
      }, what);
      // The new page has neither the mark nor the broken call, and it draws.
      await expect
        .poll(
          () =>
            run.page.evaluate(() => !window.broken && window.__ready === true).catch(() => false),
          {
            timeout: 20_000,
          },
        )
        .toBe(true);
      expect(await activeScene(run.app)).toBe('fishtank');
    } finally {
      await run.close();
    }
  });
}

test('a scene that throws when it starts gives way to the bundled one', async () => {
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: 'empty' }));
  const run = await launch({
    dataDir: dir,
    env: { DESKTOP2_SCENE_OPTIONS: JSON.stringify({ fail: 'create' }) },
  });
  try {
    await expect.poll(() => activeScene(run.app), { timeout: 20_000 }).toBe('fishtank');
    await expect.poll(() => pageReady(run.app), { timeout: 20_000 }).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8')).activeScene).toBe(
      'fishtank',
    );
  } finally {
    await run.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
