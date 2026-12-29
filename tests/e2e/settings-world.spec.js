import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';

// The section "Time and weather" of a scene that reads the world (the farm house, which has no option and so no "This scene") in the Settings window.
// The window is fixed, so a section must fit it: run at 100% display scale (CI) a longer line shows here.
async function start() {
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: 'farmhouse' }));
  const run = await launch({ dataDir: dir });
  const opened = run.app.waitForEvent('window');
  await run.app.evaluate(() => globalThis.__desktop2Test.settings());
  const settings = await opened;
  await settings.waitForLoadState('domcontentloaded');
  await expect(settings.locator('h1')).toHaveText('General');
  return { run, dir, settings };
}

const scrolls = (settings) =>
  settings.evaluate(() =>
    [...document.querySelectorAll('*')].some(
      (node) =>
        node.scrollHeight > node.clientHeight + 1 &&
        ['auto', 'scroll'].includes(getComputedStyle(node).overflowY),
    ),
  );
const season = (run) =>
  run.page
    .evaluate(() => {
      const now = window.__scene.host.world.now();
      return { season: now.season.name, kind: now.weather.kind };
    })
    .catch(() => null); // the page is loaded again at each change

test('"Time and weather" switches to a simulated world and back, and fits the window in both', async () => {
  const { run, dir, settings } = await start();
  try {
    // The farm house has no option: no "This scene" in the list, and General fits the window too.
    await expect(settings.locator('[data-key="section-scene"]')).toHaveCount(0);
    expect(await scrolls(settings)).toBe(false);
    await settings.locator('[data-key="section-time"]').click();
    await expect(settings.locator('h1')).toHaveText('Time and weather');
    await expect(settings.locator('[data-key="world-mode-real"]')).toBeChecked();
    await expect(settings.locator('[data-key="liveWeather"]')).toBeVisible();
    expect(await scrolls(settings)).toBe(false);

    await settings.locator('[data-key="world-mode-simulated"]').check();
    await expect(settings.getByText('Made up on this computer. Nothing is sent.')).toBeVisible();
    await expect(settings.locator('[data-key="liveWeather"]')).toHaveCount(0);
    // A year in 12 hours (DEC-228) is what the list starts at; it has no weather to pick, and nor has the year in 12 days.
    const seasons = settings.locator('[data-key="world-season"]');
    await expect(seasons).toHaveValue('halfday');
    await expect(seasons.locator('option').nth(0)).toHaveText('A year in 12 hours');
    await expect(settings.locator('[data-key="world-weather"]')).toHaveCount(0);
    await seasons.selectOption('year');
    await expect(settings.locator('[data-key="world-weather"]')).toHaveCount(0);
    await settings.locator('[data-key="world-season"]').selectOption('winter');
    const weather = settings.locator('[data-key="world-weather"]');
    await expect(weather.locator('option', { hasText: 'Storm' })).toHaveCount(0);
    await weather.selectOption('snow');
    await expect.poll(() => season(run)).toEqual({ season: 'winter', kind: 'snow' });
    expect(await scrolls(settings)).toBe(false);

    await settings.locator('[data-key="world-mode-real"]').check();
    await expect(settings.locator('[data-key="liveWeather"]')).toBeVisible();
    await expect(settings.locator('[data-key="world-season"]')).toHaveCount(0);
    // The season and the weather are remembered for the next time.
    await settings.locator('[data-key="world-mode-simulated"]').check();
    await expect(settings.locator('[data-key="world-weather"]')).toHaveValue('snow');
  } finally {
    await run.close();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('a simulated world says so when the selected scene does not show the season or the weather', async () => {
  const world = { mode: 'simulated', season: 'summer', weather: 'auto' };
  const line = 'The scene selected now does not show the season or the weather.';
  for (const [activeScene, shown] of [
    ['fishtank', true],
    ['farmhouse', false],
  ]) {
    const dir = makeDataDir();
    fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene, world }));
    const run = await launch({ dataDir: dir });
    try {
      const opened = run.app.waitForEvent('window');
      await run.app.evaluate(() => globalThis.__desktop2Test.settings());
      const settings = await opened;
      await settings.waitForLoadState('domcontentloaded');
      await settings.locator('[data-key="section-time"]').click();
      await expect(settings.locator('[data-key="world-season"]')).toHaveValue('summer');
      await expect(settings.getByText(line)).toHaveCount(shown ? 1 : 0);
    } finally {
      await run.close();
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
});

test('a new install starts in a year in 12 hours; an install that ran before keeps real time (DEC-228)', async () => {
  for (const [before, world] of [
    [null, { mode: 'simulated', season: 'halfday', weather: 'auto' }],
    [{ activeScene: 'farmhouse' }, undefined],
  ]) {
    const dir = makeDataDir();
    if (before) fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(before));
    const run = await launch({ dataDir: dir, env: { DESKTOP2_TEST_FIRST_RUN: '1' } });
    try {
      const saved = () => {
        try {
          return JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'));
        } catch {
          return null; // not written yet
        }
      };
      await expect.poll(() => saved() !== null).toBe(true);
      expect(saved().world).toEqual(world && expect.objectContaining(world));
    } finally {
      await run.close();
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
});
