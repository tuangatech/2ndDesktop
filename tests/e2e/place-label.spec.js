import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';
import { startWeatherStub } from './weather-stub.js';

// The label of a place just chosen (DEC-114): "Oslo 9:02 PM" after a city is chosen, "Oslo 9:02 PM · Snow, 25 °F" once live
// weather is on and its answer is in, for a minute (shortened here with DESKTOP2_PLACE_NOTICE_MS), in the page of whatever scene
// runs, with no clicks. The provider is a stub server; nothing here reaches the network.
const ATLANTA = { name: 'Atlanta, GA', latitude: 33.7, longitude: -84.4 };

async function start(stub, activeScene = 'farmhouse', noticeMs = 25_000, extra = {}) {
  const dir = makeDataDir();
  fs.writeFileSync(
    path.join(dir, 'settings.json'),
    JSON.stringify({ activeScene, consent: { weather: true }, place: ATLANTA, ...extra }),
  );
  const run = await launch({
    dataDir: dir,
    env: { DESKTOP2_WEATHER_URL: stub.url, DESKTOP2_PLACE_NOTICE_MS: String(noticeMs) },
  });
  return { run, dir };
}
const finish = async ({ run, dir }) => {
  await run.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
};
async function openSection({ run }) {
  const opened = run.app.waitForEvent('window');
  await run.app.evaluate(() => globalThis.__desktop2Test.settings());
  const page = await opened;
  await page.waitForLoadState('domcontentloaded');
  await page.locator('[data-key="section-time"]').click();
  await expect(page.locator('h1')).toHaveText('Time and weather');
  return page;
}
async function chooseOslo(page) {
  await page.locator('[data-key="city-edit"]').click(); // the chosen city is shown locked, the pencil unlocks it
  await page.locator('[data-key="city"]').fill('Oslo');
  const towns = page.locator('.city-results button');
  await expect(towns).toHaveCount(2);
  await towns.nth(0).click();
  await expect(page.locator('[data-key="city-shown"]')).toHaveValue('Oslo, Eastland, Testland');
}

test('a chosen city and then live weather show a label that takes no clicks, and the weather leaves it when live weather goes off', async () => {
  const stub = await startWeatherStub();
  const ctx = await start(stub, 'farmhouse', 60_000);
  try {
    const label = ctx.run.page.locator('#place-label');
    // Nothing is said at the start: the place is the saved one, not a change.
    await expect(label).toBeAttached();
    await expect(label).not.toHaveClass(/shown/);

    const page = await openSection(ctx);
    await chooseOslo(page);
    // The city and its own time, in the computer's way of writing it (a test run's stub counts as the yes, so its weather may
    // already be there).
    await expect(label).toHaveClass(/shown/, { timeout: 15_000 });
    await expect(label).toHaveText(/^Oslo \d{1,2}:\d{2}( [AP]M)?( · Snow, -?\d+ °[CF])?$/);
    const style = await label.evaluate((node) => {
      const css = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      return { events: css.pointerEvents, left: box.left, bottom: window.innerHeight - box.bottom };
    });
    expect(style.events).toBe('none');
    expect(style.left).toBeGreaterThanOrEqual(15);
    expect(style.bottom).toBeGreaterThanOrEqual(15);

    // Live weather off: the city and its time only. On again: the weather of the answer joins them, and the minute begins again.
    const live = page.locator('[data-key="liveWeather"]');
    await live.check(); // the stub counted as the yes until now; this is the player's own
    await live.uncheck();
    await expect(label).toHaveText(/^Oslo \d{1,2}:\d{2}( [AP]M)?$/, { timeout: 15_000 });
    await live.check();
    await expect(label).toHaveText(/^Oslo \d{1,2}:\d{2}( [AP]M)? · Snow, -?\d+ °[CF]$/, {
      timeout: 15_000,
    });
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('the label shows in the fish tank too, for every scene, and goes by itself after its minute', async () => {
  const stub = await startWeatherStub();
  const ctx = await start(stub, 'fishtank', 8000);
  try {
    const label = ctx.run.page.locator('#place-label');
    const page = await openSection(ctx);
    await chooseOslo(page);
    await expect(label).toHaveClass(/shown/, { timeout: 15_000 });
    await expect(label).toHaveText(/^Oslo \d{1,2}:\d{2}( [AP]M)?$/);
    await expect(label).not.toHaveClass(/shown/, { timeout: 40_000 });
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

// The label the player keeps on (DEC-161): for a scene that is told the city, with no change before it and no end.
const KEPT = /^Atlanta( \d{1,2}:\d{2}( [AP]M)?)?( · [A-Za-z ]+, -?\d+ °[CF])?$/;

test('the switch keeps the label on in a scene that uses the city, and off takes it away', async () => {
  const stub = await startWeatherStub();
  const ctx = await start(stub, 'farmhouse', 4000);
  try {
    const label = ctx.run.page.locator('#place-label');
    await expect(label).not.toHaveClass(/shown/);
    const page = await openSection(ctx);
    const keep = page.locator('[data-key="placeLabelAlways"]');
    await keep.check();
    await expect(label).toHaveClass(/shown/, { timeout: 15_000 });
    await expect(label).toHaveClass(/always/);
    await expect(label).toHaveText(KEPT);
    // Longer than the shortened minute of a change: it stays.
    await ctx.run.page.waitForTimeout(6000);
    await expect(label).toHaveClass(/shown/);
    await keep.uncheck();
    await expect(label).not.toHaveClass(/shown/, { timeout: 15_000 });
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('a kept label is there at the start of the farm house, and the fish tank, which has no city, never shows it', async () => {
  const stub = await startWeatherStub();
  const farm = await start(stub, 'farmhouse', 4000, { placeLabelAlways: true });
  try {
    const label = farm.run.page.locator('#place-label');
    await expect(label).toHaveClass(/shown/, { timeout: 15_000 });
    await expect(label).toHaveText(KEPT);
  } finally {
    await finish(farm);
  }
  const fish = await start(stub, 'fishtank', 4000, { placeLabelAlways: true });
  try {
    const label = fish.run.page.locator('#place-label');
    await expect(label).toBeAttached();
    await fish.run.page.waitForTimeout(3000);
    await expect(label).not.toHaveClass(/shown/);
    const page = await openSection(fish);
    await expect(page.locator('[data-key="placeLabelAlways"]')).toHaveCount(0);
  } finally {
    await finish(fish);
    await stub.close();
  }
});
