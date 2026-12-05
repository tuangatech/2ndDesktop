import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';
import { startWeatherStub } from './weather-stub.js';

// What the player says about the weather (v0.3, V8a; DEC-88): the network setting (Ask first, Allow, Never), the switch "Use live
// weather" in the section "Network and place", and the lines of the tray. The provider is a stub server: a run that points the
// connector at it counts as the consent for that run, except against "Never". A run with no stub never reaches a real provider:
// the tests that have none do not turn the weather on.
async function start(scene, { stub = null, settings = {}, dir = makeDataDir() } = {}) {
  fs.writeFileSync(
    path.join(dir, 'settings.json'),
    JSON.stringify({ activeScene: scene, ...settings }),
  );
  const run = await launch({ dataDir: dir, env: stub ? { DESKTOP2_WEATHER_URL: stub.url } : {} });
  return { run, dir };
}
const finish = async ({ run, dir }) => {
  await run.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
};
const source = ({ run }) => run.page.evaluate(() => window.__scene.host.world.now().weather.source);
const trayLabels = ({ run }) =>
  run.app.evaluate(async () =>
    (await globalThis.__desktop2Test.menuTemplate()).map((item) => item.label).filter(Boolean),
  );
const saved = ({ dir }) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'));
  } catch {
    return {};
  }
};
async function openSettings(run) {
  const opened = run.app.waitForEvent('window');
  await run.app.evaluate(() => globalThis.__desktop2Test.settings());
  const page = await opened;
  await page.waitForLoadState('domcontentloaded');
  return page;
}
const settingsWindows = (run) =>
  run.app.evaluate(
    ({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().filter((w) => w.getTitle() === 'Settings').length,
  );

test('the farm house offers "Use live weather...", the fish tank does not, and the section says what is sent', async () => {
  const farm = await start('farmhouse');
  try {
    expect(await source(farm)).toBe('simulated');
    const labels = await trayLabels(farm);
    expect(labels).toContain('Use live weather...');
    expect(labels).not.toContain('Weather: simulated'); // the scene's own placeholder is gone: the host says it
    // The item opens a dialog of its own (weather-ask.spec.js); here the section of the Settings window.
    const page = await openSettings(farm.run);
    await page.locator('[data-key="section-network"]').click();
    await expect(page.locator('h1')).toHaveText('Network and place');
    // The chosen section in the dark theme: dark words on the light blue (white is 2.6 to 1).
    await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
    await expect(page.locator('[data-key="section-network"]')).toHaveCSS(
      'color',
      'rgb(30, 30, 30)',
    );
    await expect(page.locator('[data-key="network-ask"]')).toBeChecked();
    await expect(page.locator('[data-key="liveWeather"]')).not.toBeChecked();
    await expect(page.getByText('The scene shows simulated weather.')).toBeVisible();
    // The words of what leaves the computer are next to the switch.
    await expect(page.getByText(/rounded to about 11 km/).first()).toBeVisible();
    await expect(page.getByText(/sees your IP address/).first()).toBeVisible();
    await expect(page.getByText(/while a scene that shows the weather is chosen/)).toBeVisible();
    // The window is already open: asking for it again at another section makes no second window.
    await page.locator('[data-key="section-general"]').click();
    await expect(page.locator('h1')).toHaveText('General');
    await farm.run.app.evaluate(() => globalThis.__desktop2Test.settings('network'));
    await expect(page.locator('h1')).toHaveText('Network and place');
    expect(await settingsWindows(farm.run)).toBe(1);
    // Nothing was asked of a real provider: no stub, no yes.
    expect(saved(farm).consent).toBeUndefined();
  } finally {
    await finish(farm);
  }
  const tank = await start('fishtank');
  try {
    expect((await trayLabels(tank)).join('|')).not.toMatch(/weather/i);
    const page = await openSettings(tank.run);
    await page.locator('[data-key="section-network"]').click();
    await expect(page.getByText(/does not show the weather/)).toBeVisible();
  } finally {
    await finish(tank);
  }
});

test('the credit button of Privacy and About opens open-meteo.com, and no other address', async () => {
  const ctx = await start('farmhouse');
  try {
    const page = await openSettings(ctx.run);
    await page.locator('[data-key="section-about"]').click();
    await page.locator('[data-key="open-meteo"]').click();
    // A test run records the address and opens nothing.
    await expect
      .poll(() => ctx.run.app.evaluate(() => globalThis.__desktop2Test.openedUrls()))
      .toEqual(['https://open-meteo.com/']);
  } finally {
    await finish(ctx);
  }
});

test('Never stops the live weather at once and sends nothing; Ask first brings the cached table back without a new request', async () => {
  const stub = await startWeatherStub();
  const ctx = await start('farmhouse', { stub });
  try {
    await expect.poll(() => source(ctx)).toBe('live');
    expect(await trayLabels(ctx)).toContain('Live weather for Atlanta, GA');
    const page = await openSettings(ctx.run);
    await page.locator('[data-key="section-network"]').click();
    await expect(page.getByText('The scene shows live weather now.')).toBeVisible();

    // "Seasons: Fast" and a pin of "Try it" replace the live weather, and both lines say so (M-29). The open section is told
    // of each change of a pin.
    const scene = (call, ...args) =>
      ctx.run.app.evaluate(
        (_, [name, list]) => globalThis.__desktop2Test[name](...list),
        [call, args],
      );
    await scene('changeSceneOption', 'seasons', 'fast');
    expect(await trayLabels(ctx)).toContain('Simulated weather (Seasons is Fast)');
    await scene('changeWorldPreview', { kind: 'snow' });
    expect(await trayLabels(ctx)).toContain('Trying snow');
    await expect(page.getByText(/^You are trying snow in This scene\./)).toBeVisible();
    await scene('changeWorldPreview', null);
    await expect(
      page.getByText('Seasons is Fast in This scene, so it shows simulated weather.'),
    ).toBeVisible();
    await scene('changeSceneOption', 'seasons', 'calendar');
    await scene('changeWorldPreview', { kind: 'rain' });
    await scene('changeWorldPreview', null);
    await expect(page.getByText('The scene shows live weather now.')).toBeVisible();

    await page.locator('[data-key="network-never"]').check();
    await expect.poll(() => saved(ctx).network).toBe('never');
    await expect.poll(() => source(ctx)).toBe('simulated');
    await expect(page.locator('[data-key="liveWeather"]')).toBeDisabled();
    await expect(page.locator('[data-key="liveWeather"]')).not.toBeChecked();
    await expect(page.getByText(/Off, because the network setting is Never/)).toBeVisible();
    expect(await trayLabels(ctx)).toContain('Simulated weather (the network is set to Never)');
    expect(await trayLabels(ctx)).not.toContain('Use live weather...');
    // The page is given no table either, so a scene loaded now starts simulated.
    expect(await ctx.run.page.evaluate(() => window.desktop2.getWeatherTable())).toBeNull();

    await page.locator('[data-key="network-ask"]').check();
    await expect.poll(() => source(ctx)).toBe('live');
    expect(stub.requests).toHaveLength(1); // the table in the cache is live for a day: no second request
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('the open section says "live" when the first answer comes after the player allowed it', async () => {
  const stub = await startWeatherStub();
  // "Never" at the start: nothing was asked, so there is no cached table to show at once.
  const ctx = await start('farmhouse', { stub, settings: { network: 'never' } });
  try {
    const page = await openSettings(ctx.run);
    await page.locator('[data-key="section-network"]').click();
    await page.locator('[data-key="network-ask"]').check();
    // Nothing else is touched: the main process tells the window when the answer is in.
    await expect(page.getByText('The scene shows live weather now.')).toBeVisible();
    expect(stub.requests).toHaveLength(1);
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('"Use live weather" is saved as the player’s answer, and Allow shows it on and locked', async () => {
  const stub = await startWeatherStub();
  const ctx = await start('farmhouse', { stub });
  try {
    const page = await openSettings(ctx.run);
    await page.locator('[data-key="section-network"]').click();
    const live = page.locator('[data-key="liveWeather"]');
    await live.check();
    await expect.poll(() => saved(ctx).consent).toEqual({ weather: true });
    await live.uncheck();
    await expect.poll(() => saved(ctx).consent).toEqual({ weather: false });
    await page.locator('[data-key="network-allow"]').check();
    await expect.poll(() => saved(ctx).network).toBe('allow');
    await expect(live).toBeChecked();
    await expect(live).toBeDisabled();
    await expect(page.getByText(/On, because the network setting is Allow/)).toBeVisible();
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('with "Never" saved, nothing is asked of the provider and the weather stays simulated', async () => {
  const stub = await startWeatherStub();
  const ctx = await start('farmhouse', { stub, settings: { network: 'never' } });
  try {
    await ctx.run.page.waitForTimeout(1500);
    expect(stub.requests).toHaveLength(0);
    expect(await source(ctx)).toBe('simulated');
  } finally {
    await finish(ctx);
    await stub.close();
  }
});
