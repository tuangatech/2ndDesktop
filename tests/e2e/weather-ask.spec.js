import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';
import { startWeatherStub } from './weather-stub.js';

// The dialog behind "Use live weather..." (v0.3, V8c; DEC-103). A run without the stub server never types into the box and never
// presses the button, so nothing here reaches the provider.
async function start({ stub = null, settings = {} } = {}) {
  const dir = makeDataDir();
  fs.writeFileSync(
    path.join(dir, 'settings.json'),
    JSON.stringify({ activeScene: 'farmhouse', ...settings }),
  );
  const run = await launch({ dataDir: dir, env: stub ? { DESKTOP2_WEATHER_URL: stub.url } : {} });
  return { run, dir };
}
const finish = async ({ run, dir }) => {
  await run.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
};
const saved = ({ dir }) => JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'));
const scenePlace = ({ run }) =>
  run.page.evaluate(() => window.__scene?.host.place.get()).catch(() => null);
const searches = (stub) => stub.requests.filter((url) => url.pathname === '/v1/search');
const windows = ({ run }, title) =>
  run.app.evaluate(
    ({ BrowserWindow }, wanted) =>
      BrowserWindow.getAllWindows().filter((w) => w.getTitle() === wanted).length,
    title,
  );
async function opened({ run }, act) {
  const next = run.app.waitForEvent('window');
  await act();
  const page = await next;
  await page.waitForLoadState('domcontentloaded');
  return page;
}
const openDialog = (ctx) =>
  opened(ctx, () => ctx.run.app.evaluate(() => void globalThis.__desktop2Test.liveWeather()));
const chooseTrayItem = ({ run }) =>
  run.app.evaluate(async () => {
    const items = await globalThis.__desktop2Test.menuTemplate();
    items.find((item) => item.label === 'Use live weather...').click();
  });

test('the tray item opens one dialog that says what is sent; Cancel saves nothing', async () => {
  const ctx = await start();
  try {
    const page = await opened(ctx, () => chooseTrayItem(ctx));
    await expect(page.locator('h1')).toHaveText('Use live weather');
    // `toContainText` reads across the line breaks of the HTML.
    await expect(page.locator('#content')).toContainText('within about 11 km');
    await expect(page.locator('#content')).toContainText('sees your IP address');
    await expect(page.locator('#typed-note')).toContainText('What you type is sent to Open-Meteo');
    await expect(page.locator('#place')).toHaveText(/for Atlanta, GA \(the default\)/);
    await expect(page.locator('#city')).toBeVisible();
    // A second choice of the item makes no second window, and a stray Escape does not throw away what was typed.
    await chooseTrayItem(ctx);
    await page.keyboard.press('Escape');
    expect(await windows(ctx, 'Use live weather')).toBe(1);
    expect(await windows(ctx, 'Settings')).toBe(0);
    await page.locator('#cancel').click();
    await expect.poll(() => windows(ctx, 'Use live weather')).toBe(0);
    expect(saved(ctx).consent).toBeUndefined();
    expect(saved(ctx)).not.toHaveProperty('place');
  } finally {
    await finish(ctx);
  }
});

test('a town picked in the dialog is saved with the yes, only when the button is pressed', async () => {
  const stub = await startWeatherStub();
  const ctx = await start({ stub });
  try {
    const page = await openDialog(ctx);
    // The button waits while the box holds text that was not picked, also too little to be searched.
    await page.locator('#city').fill('Os');
    await expect(page.locator('#allow')).toBeDisabled();
    await page.locator('#city').fill('');
    await expect(page.locator('#allow')).toBeEnabled();
    // A low window, with the box at its bottom edge: the results would arrive out of sight.
    await page.setViewportSize({ width: 480, height: 300 });
    await page.locator('#city').evaluate((node) => node.scrollIntoView({ block: 'end' }));
    await page.locator('#city').fill('Oslo');
    await expect(page.locator('#results button').last()).toBeInViewport({ ratio: 0.9 });
    await expect(page.locator('#city')).toBeFocused();
    await expect(page.locator('#allow')).toBeDisabled();
    await page.getByRole('button', { name: 'Oslo, Westland, Testland' }).click();
    await expect(page.locator('#allow')).toBeEnabled();
    expect(searches(stub)).toHaveLength(1);
    // The town has its own zone, so the dialog says the time is the town's too, and what time it is there.
    await expect(page.locator('#place')).toHaveText(
      /^Weather and time for Oslo, Westland, Testland( \(.+ there\))?\.$/,
    );
    await expect(page.locator('#place strong')).toHaveText('Oslo, Westland, Testland');
    await expect(page.locator('#city')).toHaveValue('');
    expect(saved(ctx).consent).toBeUndefined();
    expect(saved(ctx)).not.toHaveProperty('place');

    await page.locator('#allow').click();
    await expect.poll(() => windows(ctx, 'Use live weather')).toBe(0);
    expect(saved(ctx).consent).toEqual({ weather: true });
    expect(saved(ctx).place.name).toBe('Oslo, Westland, Testland');
    await expect.poll(async () => (await scenePlace(ctx))?.name).toBe('Oslo, Westland, Testland');
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('under Never the dialog says why there is no box, also when the setting changes while it is open', async () => {
  const stub = await startWeatherStub();
  const ctx = await start({ stub, settings: { network: 'never' } });
  try {
    const page = await openDialog(ctx);
    await expect(page.getByText(/The network setting is Never/)).toBeVisible();
    await expect(page.locator('#city')).toBeHidden();
    await expect(page.locator('#allow')).toBeDisabled();
    // The main process refuses too, whatever a page asks.
    expect(await page.evaluate(() => window.desktop2LiveWeather.searchCity('Oslo'))).toEqual({
      status: 'off',
      results: [],
    });
    expect(await page.evaluate(() => window.desktop2LiveWeather.allow())).toBe(false);
    expect(stub.requests).toHaveLength(0);

    const settings = await opened(ctx, () =>
      ctx.run.app.evaluate(() => void globalThis.__desktop2Test.settings('network')),
    );
    await settings.locator('[data-key="network-ask"]').check();
    await expect(page.locator('#city')).toBeVisible();
    await expect(page.locator('#allow')).toBeEnabled();
    await page.locator('#city').fill('Oslo');
    await expect(page.locator('#results button')).toHaveCount(2);
    await settings.locator('[data-key="network-never"]').check();
    await expect(page.locator('#city')).toBeHidden();
    await expect(page.locator('#results button')).toHaveCount(0);
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('an open Settings window shows the yes of the dialog and drops the note about the old one', async () => {
  const stub = await startWeatherStub();
  const ctx = await start({ stub, settings: { consent: { weather: true } } });
  try {
    const settings = await opened(ctx, () =>
      ctx.run.app.evaluate(() => void globalThis.__desktop2Test.settings('network')),
    );
    await settings.locator('[data-key="city"]').fill('Oslo');
    await settings.getByRole('button', { name: 'Oslo, Westland, Testland' }).click();
    const note = settings.getByText(/Your yes was for the place before/);
    await expect(note).toBeVisible();

    const page = await openDialog(ctx);
    await expect(page.locator('#place')).toHaveText(/for Oslo, Westland, Testland( \(|\.)/);
    await page.locator('#allow').click();
    await expect(settings.locator('[data-key="liveWeather"]')).toBeChecked();
    await expect(note).toHaveCount(0);
  } finally {
    await finish(ctx);
    await stub.close();
  }
});
