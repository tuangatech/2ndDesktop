import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';

// The sections "This scene" and "Time and weather" of a scene that reads the world (the farm house) in the Settings window.
// The window is fixed, so a section must fit it: run at 100% display scale (CI) a longer line shows here.
async function start() {
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: 'farmhouse' }));
  const run = await launch({ dataDir: dir });
  const opened = run.app.waitForEvent('window');
  await run.app.evaluate(() => globalThis.__desktop2Test.settings());
  const settings = await opened;
  await settings.waitForLoadState('domcontentloaded');
  await settings.getByRole('button', { name: 'This scene' }).click();
  await expect(settings.locator('h1')).toHaveText('This scene');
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

test('the farm house section has its option and "Reset to defaults", and fits the window without a scroll', async () => {
  const { run, dir, settings } = await start();
  try {
    await expect(settings.locator('[data-key="opt-seasons-calendar"]')).toBeChecked();
    await expect(settings.locator('[data-key="scene-reset"]')).toBeVisible();
    expect(await scrolls(settings)).toBe(false);
  } finally {
    await run.close();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('"Time and weather" switches to a simulated world and back, and fits the window in both', async () => {
  const { run, dir, settings } = await start();
  try {
    await settings.locator('[data-key="section-time"]').click();
    await expect(settings.locator('h1')).toHaveText('Time and weather');
    await expect(settings.locator('[data-key="world-mode-real"]')).toBeChecked();
    await expect(settings.locator('[data-key="liveWeather"]')).toBeVisible();
    expect(await scrolls(settings)).toBe(false);

    await settings.locator('[data-key="world-mode-simulated"]').check();
    await expect(settings.getByText('Made up on this computer. Nothing is sent.')).toBeVisible();
    await expect(settings.locator('[data-key="liveWeather"]')).toHaveCount(0);
    // A year in 12 days has no weather to pick; a held season has what fits it.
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
      await run.app.evaluate(() => globalThis.__desktop2Test.settings('time'));
      const settings = await opened;
      await settings.waitForLoadState('domcontentloaded');
      await expect(settings.locator('[data-key="world-season"]')).toHaveValue('summer');
      await expect(settings.getByText(line)).toHaveCount(shown ? 1 : 0);
    } finally {
      await run.close();
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
});
