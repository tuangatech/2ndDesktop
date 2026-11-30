import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';

// The options of a scene (docs/platform/01 section 11.2, v0.3 V6): the host reads the list in `scene.json`, fills the
// defaults, gives the scene `host.settings.options`, saves a change under `sceneOptions.<scene>.<option>` and tells the
// scene with `onOption`. The empty scene declares one option of each type (and a session one and one that reloads) and
// remembers what it heard. The Settings window's section "This scene" asks the main process for the same changes through
// the test hook `changeSceneOption` (the window itself is checked when that section is built).
const DEFAULTS = {
  sparkle: true,
  shade: 'day',
  count: 6,
  crowd: 8,
  greeting: '',
  previewShade: 'off',
  layout: 'wide',
  mood: 'calm',
  title: '',
};

async function start(extra = {}) {
  const dir = makeDataDir();
  fs.writeFileSync(
    path.join(dir, 'settings.json'),
    JSON.stringify({ activeScene: 'empty', ...extra }),
  );
  const run = await launch({ dataDir: dir });
  return { run, dir, file: path.join(dir, 'settings.json') };
}
const change = (run, id, value) =>
  run.app.evaluate((_, args) => globalThis.__desktop2Test.changeSceneOption(args.id, args.value), {
    id,
    value,
  });
const reset = (run) => run.app.evaluate(() => globalThis.__desktop2Test.resetSceneOptions());
const optionsOf = (run) => run.page.evaluate(() => window.__scene.options());
const heardOf = (run) => run.page.evaluate(() => window.__scene.heard());
const hostOptionsOf = (run) => run.page.evaluate(() => window.__scene.host.settings.options);
const saved = (file) => JSON.parse(fs.readFileSync(file, 'utf8')).sceneOptions;
const finish = async ({ run, dir }) => {
  await run.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
};

test.describe('the options of a scene', () => {
  test('a scene gets every option at its default, in a frozen object', async () => {
    const ctx = await start();
    try {
      expect(await optionsOf(ctx.run)).toEqual(DEFAULTS);
      expect(
        await ctx.run.page.evaluate(() => Object.isFrozen(window.__scene.host.settings.options)),
      ).toBe(true);
      expect(await heardOf(ctx.run)).toEqual([]);
    } finally {
      await finish(ctx);
    }
  });

  test('a saved value that fits is used, one that does not goes back to the default, a stranger is dropped', async () => {
    const ctx = await start({
      sceneOptions: {
        empty: { sparkle: false, shade: 'blue', count: 7, crowd: 4, greeting: 'Hi', gone: 1 },
      },
    });
    try {
      expect(await optionsOf(ctx.run)).toEqual({
        ...DEFAULTS,
        sparkle: false, // saved and valid
        shade: 'day', // not in the list
        count: 6, // off the step
        crowd: 4,
        greeting: 'Hi',
      });
      expect(Object.keys(await hostOptionsOf(ctx.run))).not.toContain('gone');
    } finally {
      await finish(ctx);
    }
  });

  test('a change is saved, reaches onOption once, and is still there after a restart', async () => {
    const ctx = await start();
    try {
      expect(await change(ctx.run, 'sparkle', false)).toBe(true);
      expect(await change(ctx.run, 'shade', 'night')).toBe(true);
      expect(await change(ctx.run, 'count', 9)).toBe(true);
      expect(await change(ctx.run, 'crowd', 0)).toBe(true);
      expect(await change(ctx.run, 'greeting', '  Welcome  ')).toBe(true);
      await expect.poll(() => heardOf(ctx.run)).toHaveLength(5);
      expect(await heardOf(ctx.run)).toEqual([
        ['sparkle', false],
        ['shade', 'night'],
        ['count', 9],
        ['crowd', 0],
        ['greeting', 'Welcome'],
      ]);
      // The same value again is not a change: the scene is not told twice.
      expect(await change(ctx.run, 'shade', 'night')).toBe(true);
      expect(await change(ctx.run, 'greeting', 'Welcome')).toBe(true);
      expect((await heardOf(ctx.run)).length).toBe(5);
      expect(saved(ctx.file).empty).toEqual({
        sparkle: false,
        shade: 'night',
        count: 9,
        crowd: 0,
        greeting: 'Welcome',
      });
      await ctx.run.close();
      const again = await launch({ dataDir: ctx.dir });
      try {
        expect(await optionsOf(again)).toMatchObject({
          sparkle: false,
          shade: 'night',
          count: 9,
          crowd: 0,
          greeting: 'Welcome',
        });
      } finally {
        await again.app.close();
      }
    } finally {
      fs.rmSync(ctx.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  });

  test('a value that does not fit, or an option that is not declared, is refused and nothing changes', async () => {
    const ctx = await start();
    try {
      for (const [id, value] of [
        ['sparkle', 'yes'],
        ['shade', 'purple'],
        ['count', 4],
        ['count', 99],
        ['crowd', 5],
        ['greeting', 'x'.repeat(31)],
        ['nothing', 1],
        ['__proto__', 1],
      ]) {
        expect(await change(ctx.run, id, value), `${id} ${value}`).toBe(false);
      }
      expect(await heardOf(ctx.run)).toEqual([]);
      expect(await optionsOf(ctx.run)).toEqual(DEFAULTS);
      expect(JSON.parse(fs.readFileSync(ctx.file, 'utf8')).sceneOptions).toBeUndefined();
    } finally {
      await finish(ctx);
    }
  });

  test('a session option reaches the scene, is not saved, and is at its default at the next start', async () => {
    const ctx = await start();
    try {
      expect(await change(ctx.run, 'previewShade', 'dusk')).toBe(true);
      await expect.poll(() => heardOf(ctx.run)).toEqual([['previewShade', 'dusk']]);
      expect((await optionsOf(ctx.run)).previewShade).toBe('off'); // the scene read its set once, in create()
      expect(JSON.parse(fs.readFileSync(ctx.file, 'utf8')).sceneOptions).toBeUndefined();
      await ctx.run.close();
      const again = await launch({ dataDir: ctx.dir });
      try {
        expect((await optionsOf(again)).previewShade).toBe('off');
      } finally {
        await again.app.close();
      }
    } finally {
      fs.rmSync(ctx.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  });

  test('"Reset to defaults" returns every option, tells the scene, and forgets the saved values', async () => {
    const ctx = await start();
    try {
      await change(ctx.run, 'sparkle', false);
      await change(ctx.run, 'count', 12);
      await change(ctx.run, 'previewShade', 'night');
      await expect.poll(() => heardOf(ctx.run)).toHaveLength(3);
      expect(await reset(ctx.run)).toBe(true);
      await expect.poll(() => heardOf(ctx.run)).toHaveLength(6);
      const heard = await heardOf(ctx.run);
      expect(heard.slice(3).sort()).toEqual([
        ['count', 6],
        ['previewShade', 'off'],
        ['sparkle', true],
      ]);
      expect(JSON.parse(fs.readFileSync(ctx.file, 'utf8')).sceneOptions).toBeUndefined();
      // Nothing to reset the second time: the scene hears nothing.
      expect(await reset(ctx.run)).toBe(true);
      expect((await heardOf(ctx.run)).length).toBe(6);
    } finally {
      await finish(ctx);
    }
  });

  test('an option that applies on "reload" saves the scene and loads the page again with the new value', async () => {
    const ctx = await start();
    try {
      expect(await optionsOf(ctx.run)).toMatchObject({ layout: 'wide' });
      await ctx.run.page.evaluate(() => {
        window.__beforeReload = true;
      });
      expect(await change(ctx.run, 'layout', 'tall')).toBe(true);
      await expect
        .poll(
          () =>
            ctx.run.page
              .evaluate(
                () =>
                  window.__beforeReload === undefined &&
                  window.__ready === true &&
                  window.__scene.host.settings.options.layout,
              )
              .catch(() => false),
          { timeout: 20_000 },
        )
        .toBe('tall');
      // The scene was made again: it read the value in create() and was not told by onOption.
      expect(await heardOf(ctx.run)).toEqual([]);
      expect(saved(ctx.file).empty.layout).toBe('tall');
    } finally {
      await finish(ctx);
    }
  });

  test('changes that reload the scene and come close together are one reload, and the scene never hears them', async () => {
    const ctx = await start();
    try {
      let loads = 0;
      ctx.run.page.on('load', () => (loads += 1));
      const results = await Promise.all([
        change(ctx.run, 'layout', 'tall'),
        change(ctx.run, 'layout', 'wide'),
        change(ctx.run, 'layout', 'tall'),
      ]);
      expect(results).toEqual([true, true, true]);
      await expect
        .poll(
          () =>
            ctx.run.page
              .evaluate(
                () => window.__ready === true && window.__scene.host.settings.options.layout,
              )
              .catch(() => false),
          { timeout: 20_000 },
        )
        .toBe('tall');
      await ctx.run.page.waitForTimeout(1000);
      expect(loads).toBe(1);
      expect(await heardOf(ctx.run)).toEqual([]);
      expect(saved(ctx.file).empty.layout).toBe('tall');
    } finally {
      await finish(ctx);
    }
  });

  test('a scene without options gets an empty set and refuses every change', async () => {
    const dir = makeDataDir();
    fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: 'fishtank' }));
    const run = await launch({ dataDir: dir });
    try {
      expect(await hostOptionsOf(run)).toEqual({});
      expect(await change(run, 'anything', true)).toBe(false);
      expect(await reset(run)).toBe(true);
    } finally {
      await finish({ run, dir });
    }
  });
});
