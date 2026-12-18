import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';

// The CPU and frame watchdog (DEC-163): a scene that burns CPU is slowed, then loaded again, then replaced by the bundled
// scene. The real CPU time of the renderer is read from the system; the times are short here (tests only).
const env = {
  DESKTOP2_TEST_FRAME_WATCH: JSON.stringify({
    intervalMs: 250,
    windowMs: 1500,
    limitPct: 50,
    stepMs: 2500,
    settleMs: 500,
  }),
};

const watchState = (app) => app.evaluate(() => globalThis.__desktop2Test.frameWatch());
/** The page's cap and scene, or null while it loads; starts a loop that takes about 80% of a core if `burn`. */
const page = (app, burn) =>
  app
    .evaluate(({ BrowserWindow }, burn) => {
      const contents = BrowserWindow.getAllWindows()[0]?.webContents;
      if (!contents || contents.isCrashed() || contents.isLoading()) return null;
      return contents.executeJavaScript(`(() => {
        if (window.__ready !== true) return null;
        if (${burn} && !window.__burn) {
          window.__burn = setInterval(() => { const t = performance.now(); while (performance.now() - t < 40); }, 50);
        }
        return { cap: window.__scene.app.ticker.maxFPS };
      })()`);
    }, burn)
    .catch(() => null);

test('a scene that burns CPU is slowed, then loaded again, then replaced by the bundled scene', async () => {
  test.setTimeout(90_000);
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: 'empty' }));
  const run = await launch({ dataDir: dir, env });
  try {
    const before = await page(run.app, false);
    expect(before.cap).toBe(60);
    // Burning, again after each load, until the watch has done all it does.
    const seen = new Set();
    await expect
      .poll(
        async () => {
          const shown = await page(run.app, true);
          const state = await watchState(run.app);
          if (state.scene === 'empty' && state.slowed && shown) seen.add(`slowed ${shown.cap}`);
          if (state.scene === 'empty' && state.step === 2) seen.add('loaded again');
          return state.scene;
        },
        { timeout: 60_000, intervals: [250] },
      )
      .toBe('fishtank');
    expect(seen.has('slowed 30')).toBe(true); // half of the window's 60
    expect(seen.has('loaded again')).toBe(true);
    // The bundled scene starts from nothing: not slowed, its full cap.
    const after = await watchState(run.app);
    expect(after).toMatchObject({ scene: 'fishtank', step: 0, slowed: false });
    await expect.poll(async () => (await page(run.app, false))?.cap, { timeout: 15_000 }).toBe(60);
    const settings = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'));
    expect(settings.activeScene).toBe('fishtank');
  } finally {
    await run.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// The first seconds of a page (shaders, pictures) are costly, most of all on a slow or loaded runner: a light scene is
// judged after a longer settling time than the burning one needs.
const lightEnv = {
  DESKTOP2_TEST_FRAME_WATCH: JSON.stringify({
    intervalMs: 250,
    windowMs: 1500,
    limitPct: 50,
    stepMs: 2500,
    settleMs: 6000,
  }),
};

test('a scene that stays light is left alone', async () => {
  const run = await launch({ env: lightEnv });
  try {
    await new Promise((resolve) => setTimeout(resolve, 10000));
    expect(await watchState(run.app)).toMatchObject({ scene: 'fishtank', step: 0, slowed: false });
    expect((await page(run.app, false)).cap).toBe(60);
  } finally {
    await run.close();
  }
});
