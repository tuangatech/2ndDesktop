import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from '../../../tests/e2e/helpers.js';

// The "Bubbles" option of the tank, through the same path as the Settings window: the main process checks and saves the
// value (`changeSceneOption`, the test hook of the window's control) and the page tells the scene with `onOption`.
// Bubbles are a look: no test here touches a game number, and the golden hash runs at the default.

async function start(saved) {
  const dir = makeDataDir();
  const file = path.join(dir, 'settings.json');
  if (saved) fs.writeFileSync(file, JSON.stringify(saved));
  const run = await launch({ dataDir: dir });
  return { run, dir, file };
}
const finish = async ({ run, dir }) => {
  await run.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
};
// The main process accepts a value and then tells the page; the answer comes back before the page has heard it. A test
// that runs the tank at once would still see the old value (it did on the Windows runner), so these wait until the scene
// itself shows the new level.
const LEVELS = { normal: 1, fewer: 1 / 3, off: 0 };
// Polled on a timer, not on animation frames (the default): a window that is hidden or covered draws no frames.
const waitForLevel = (run, level) =>
  run.page.waitForFunction((n) => Math.abs(window.__scene.scene.bubbles.level - n) < 1e-9, level, {
    polling: 50,
  });
const change = async (run, value) => {
  const accepted = await run.app.evaluate(
    (_, v) => globalThis.__desktop2Test.changeSceneOption('bubbles', v),
    value,
  );
  if (accepted && value in LEVELS) await waitForLevel(run, LEVELS[value]);
  return accepted;
};
const reset = async (run) => {
  const done = await run.app.evaluate(() => globalThis.__desktop2Test.resetSceneOptions());
  if (done) await waitForLevel(run, 1);
  return done;
};
const savedValue = (file) =>
  JSON.parse(fs.readFileSync(file, 'utf8')).sceneOptions?.fishtank?.bubbles;

// Runs the tank for `seconds` of its own time and returns how many bubbles it made and the most that were on screen.
const watch = (run, seconds) =>
  run.page.evaluate((seconds) => {
    const { fishtank, scene } = window.__scene;
    let made = 0;
    let most = 0;
    const emit = scene.bubbles.emit.bind(scene.bubbles);
    scene.bubbles.emit = (...args) => {
      made++;
      return emit(...args);
    };
    for (let t = 0; t < seconds; t += 1 / 30) {
      fishtank.update(1 / 30);
      most = Math.max(most, scene.bubbles.active.length);
    }
    scene.bubbles.emit = emit;
    return { made, most, running: scene.bubbles.active.length };
  }, seconds);

test.describe('the Bubbles option of the fish tank', () => {
  test('the tank starts at Normal and makes bubbles', async () => {
    const ctx = await start();
    try {
      expect(await ctx.run.page.evaluate(() => window.__scene.host.settings.options)).toEqual({
        bubbles: 'normal',
      });
      const result = await watch(ctx.run, 60);
      expect(result.made).toBeGreaterThan(20);
      expect(result.most).toBeGreaterThan(0);
    } finally {
      await finish(ctx);
    }
  });

  test('Off ends the bubbles at once and none come until it is changed back', async () => {
    const ctx = await start();
    try {
      await watch(ctx.run, 20);
      expect(await change(ctx.run, 'off')).toBe(true);
      expect(await ctx.run.page.evaluate(() => window.__scene.scene.bubbles.active.length)).toBe(0);
      const off = await watch(ctx.run, 120);
      expect(off).toEqual({ made: 0, most: 0, running: 0 });
      // The same tank: nothing was recreated, and the bubbles return.
      expect(await change(ctx.run, 'normal')).toBe(true);
      expect((await watch(ctx.run, 60)).made).toBeGreaterThan(20);
    } finally {
      await finish(ctx);
    }
  });

  test('Fewer makes a third of the bubbles Normal makes, in both directions', async () => {
    const ctx = await start();
    try {
      const normal = await watch(ctx.run, 600);
      expect(await change(ctx.run, 'fewer')).toBe(true);
      const fewer = await watch(ctx.run, 600);
      expect(fewer.made).toBeGreaterThan(0);
      expect(fewer.made).toBeLessThan(normal.made * 0.6);
      expect(await change(ctx.run, 'normal')).toBe(true);
      const again = await watch(ctx.run, 600);
      expect(again.made).toBeGreaterThan(fewer.made * 1.5);
    } finally {
      await finish(ctx);
    }
  });

  test('a bubble Off does not touch the game: the pellets, the fish and the record are the same', async () => {
    const ctx = await start();
    try {
      const snapshot = () =>
        ctx.run.page.evaluate(() => JSON.stringify(window.__scene.repository.getState()));
      const before = await snapshot();
      expect(await change(ctx.run, 'off')).toBe(true);
      expect(await snapshot()).toBe(before);
    } finally {
      await finish(ctx);
    }
  });

  test('the choice is kept in settings.json, survives a restart, and Reset to defaults brings Normal back', async () => {
    const ctx = await start();
    try {
      expect(await change(ctx.run, 'off')).toBe(true);
      expect(savedValue(ctx.file)).toBe('off');
    } finally {
      await ctx.run.close();
    }
    const again = await launch({ dataDir: ctx.dir });
    try {
      expect(await again.page.evaluate(() => window.__scene.host.settings.options)).toEqual({
        bubbles: 'off',
      });
      expect(await again.page.evaluate(() => window.__scene.scene.bubbles.level)).toBe(0);
      expect(await watch(again, 60)).toEqual({ made: 0, most: 0, running: 0 });
      expect(await reset(again)).toBe(true);
      expect((await watch(again, 60)).made).toBeGreaterThan(20);
    } finally {
      await again.close();
      fs.rmSync(ctx.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  });

  test('a value the manifest does not list, or an option the tank does not have, changes nothing', async () => {
    const ctx = await start();
    try {
      expect(await change(ctx.run, 'loud')).toBe(false);
      expect(
        await ctx.run.app.evaluate(() => globalThis.__desktop2Test.changeSceneOption('wind', 3)),
      ).toBe(false);
      expect(await ctx.run.page.evaluate(() => window.__scene.scene.bubbles.level)).toBe(1);
      expect(
        await ctx.run.page.evaluate(() => window.__scene.fishtank.onOption('nothing', 1)),
      ).toBe(undefined);
    } finally {
      await finish(ctx);
    }
  });
});
