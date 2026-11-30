import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';

// The "Try it" group of the section "This scene" (v0.3 V6b, docs/platform/01 sections 10.2 and 11.1): a scene that reads the
// world (it declares `weather@1`: the farm house) lets the player pin a season, a weather and a temperature for the session.
// They go to the page as `host.world.preview`, so a snapshot says `source: "preview"`; nothing is saved; a scene that does
// not read the world has no such group.
async function start(scene = 'farmhouse', dir = makeDataDir()) {
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: scene }));
  const run = await launch({ dataDir: dir });
  const opened = run.app.waitForEvent('window');
  await run.app.evaluate(() => globalThis.__desktop2Test.settings());
  const settings = await opened;
  await settings.waitForLoadState('domcontentloaded');
  await settings.getByRole('button', { name: 'This scene' }).click();
  await expect(settings.locator('h1')).toHaveText('This scene');
  return { run, dir, settings, file: path.join(dir, 'settings.json') };
}
const finish = async ({ run, dir }) => {
  await run.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
};
const active = ({ run }) =>
  run.page.evaluate(() => window.desktop2.getAppInfo().then((info) => info.activeScene));
const key = ({ settings }, name) => settings.locator(`[data-key="${name}"]`);
const snapshot = ({ run }) =>
  run.page.evaluate(() => {
    const s = window.__scene.host.world.now();
    return {
      season: s.season.name,
      kind: s.weather.kind,
      temperature: s.weather.temperature,
      source: s.weather.source,
      snowCover: s.snowCover,
      active: window.__scene.host.world.preview.active,
    };
  });

test('Try it pins the season, the weather and the temperature of the farm house, and says preview', async () => {
  const ctx = await start();
  try {
    await expect(ctx.settings.getByRole('heading', { name: 'Try it' })).toBeVisible();
    const before = await snapshot(ctx);
    expect(before.source).toBe('simulated');
    expect(before.active).toBeNull();
    await expect(key(ctx, 'world-clear')).toBeDisabled();

    await key(ctx, 'world-season').selectOption({ label: 'Winter' });
    await expect.poll(() => snapshot(ctx).then((s) => s.season)).toBe('winter');
    expect((await snapshot(ctx)).source).toBe('preview');

    await key(ctx, 'world-kind').selectOption({ label: 'Snow' });
    await key(ctx, 'world-temperature').selectOption({ label: '-5 °C' });
    await expect
      .poll(() => snapshot(ctx))
      .toMatchObject({
        season: 'winter',
        kind: 'snow',
        temperature: -5,
        source: 'preview',
        active: { season: 'winter', kind: 'snow', temperatureC: -5 },
      });
    expect((await snapshot(ctx)).snowCover).toBeGreaterThanOrEqual(0.5);
    await expect(key(ctx, 'world-season')).toHaveValue('winter');
    await expect(key(ctx, 'world-clear')).toBeEnabled();

    // Nothing is saved: the file holds the choice of the scene and nothing about the world.
    expect(fs.readFileSync(ctx.file, 'utf8')).not.toMatch(/winter|snow|world/i);

    await key(ctx, 'world-clear').click();
    await expect.poll(() => snapshot(ctx).then((s) => s.source)).toBe('simulated');
    expect((await snapshot(ctx)).active).toBeNull();
    await expect(key(ctx, 'world-season')).toHaveValue('');
    await expect(key(ctx, 'world-clear')).toBeDisabled();
    // With nothing pinned the farm house is as it was before.
    const after = await snapshot(ctx);
    // (the simulated temperature moves a hair with the real minutes between the two readings)
    expect(after.temperature).toBeCloseTo(before.temperature, 1);
    expect({ ...after, temperature: 0 }).toEqual({ ...before, temperature: 0 });
  } finally {
    await finish(ctx);
  }
});

test('what is pinned outlives the window and a scene switch, and ends with the app', async () => {
  const ctx = await start();
  const dir = ctx.dir;
  try {
    await key(ctx, 'world-kind').selectOption({ label: 'Storm' });
    await expect.poll(() => snapshot(ctx).then((s) => s.kind)).toBe('storm');
    // Close the window: the pin stays.
    await ctx.run.app.evaluate(({ BrowserWindow }) => {
      for (const win of BrowserWindow.getAllWindows()) {
        if (win.getTitle() === 'Settings') win.close();
      }
    });
    await expect.poll(() => snapshot(ctx).then((s) => s.kind)).toBe('storm');
    // Another scene and back: the page that loads again is given it at the start.
    await ctx.run.app.evaluate(() => globalThis.__desktop2Test.switchScene('empty'));
    await expect.poll(() => active(ctx).catch(() => null), { timeout: 15_000 }).toBe('empty');
    await ctx.run.app.evaluate(() => globalThis.__desktop2Test.switchScene('farmhouse'));
    await expect
      .poll(() => snapshot(ctx).catch(() => null), { timeout: 15_000 })
      .toMatchObject({ kind: 'storm', source: 'preview' });
  } finally {
    await ctx.run.close();
  }
  // A new start forgets it.
  const again = await launch({ dataDir: dir });
  try {
    expect(await snapshot({ run: again })).toMatchObject({ source: 'simulated', active: null });
  } finally {
    await again.close();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('a scene that does not read the world has no world group, and a change that does not fit changes nothing', async () => {
  const ctx = await start('empty');
  try {
    await expect(key(ctx, 'world-season')).toHaveCount(0);
    await expect(key(ctx, 'world-clear')).toHaveCount(0);
    // The main process checks what the window asks (the page is not trusted with more).
    const applied = await ctx.run.app.evaluate(() => [
      globalThis.__desktop2Test.changeWorldPreview({ kind: 'hail' }),
      globalThis.__desktop2Test.changeWorldPreview({ season: 'spring', extra: 1 }),
      globalThis.__desktop2Test.changeWorldPreview('winter'),
    ]);
    expect(applied).toEqual([false, false, false]);
    expect((await snapshot(ctx)).active).toBeNull();
  } finally {
    await finish(ctx);
  }
});

test('"Reset to defaults" is above "Try it", and the farm house section fits the window without a scroll', async () => {
  const ctx = await start();
  try {
    const top = (locator) => locator.evaluate((node) => node.getBoundingClientRect().top);
    await expect(key(ctx, 'world-clear')).toBeVisible();
    expect(await top(key(ctx, 'scene-reset'))).toBeLessThan(
      await top(ctx.settings.getByRole('heading', { name: 'Try it' })),
    );
    expect(await top(key(ctx, 'world-clear'))).toBeGreaterThan(
      await top(key(ctx, 'world-temperature')),
    );
    const scrolls = await ctx.settings.evaluate(() =>
      [...document.querySelectorAll('*')].some(
        (node) =>
          node.scrollHeight > node.clientHeight + 1 &&
          ['auto', 'scroll'].includes(getComputedStyle(node).overflowY),
      ),
    );
    expect(scrolls).toBe(false);
  } finally {
    await finish(ctx);
  }
});
