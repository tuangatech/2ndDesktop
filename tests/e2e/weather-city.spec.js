import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';
import { startWeatherStub } from './weather-stub.js';

// The city (v0.3, V8b; docs/platform/02 section 11): the box in "Network and place", what it sends, the place that is saved and
// told to the scene and the provider, and the yes that a new place takes back. The provider is a stub server; a run without one
// never turns the weather on, so nothing here reaches the network.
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
// The scene's page is loaded again when the place changes: ask until it answers.
const scenePlace = ({ run }) =>
  run.page.evaluate(() => window.__scene?.host.place.get()).catch(() => null);
const sceneZone = ({ run }) =>
  run.page.evaluate(() => window.__scene?.host.time.zone()).catch(() => null);
const computerZone = ({ run }) =>
  run.page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
async function openSection({ run }) {
  const opened = run.app.waitForEvent('window');
  await run.app.evaluate(() => globalThis.__desktop2Test.settings('network'));
  const page = await opened;
  await page.waitForLoadState('domcontentloaded');
  await expect(page.locator('h1')).toHaveText('Network and place');
  return page;
}
const searches = (stub) => stub.requests.filter((url) => url.pathname === '/v1/search');
const forecasts = (stub) => stub.requests.filter((url) => url.pathname === '/v1/forecast');

test('there is no city box before the player turns live weather on, and the main process searches nothing', async () => {
  const quiet = await start();
  try {
    const page = await openSection(quiet);
    await expect(page.getByText(/Turn on “Use live weather” above to search/)).toBeVisible();
    await expect(page.locator('[data-key="city"]')).toHaveCount(0);
  } finally {
    await finish(quiet);
  }

  const stub = await startWeatherStub();
  const no = await start({ stub, settings: { consent: { weather: false } } });
  try {
    const page = await openSection(no);
    await expect(page.getByText(/Turn on “Use live weather” above to search/)).toBeVisible();
    await expect(page.locator('[data-key="city"]')).toHaveCount(0);
    // The main process refuses too, whatever a page asks: the box being hidden is not what keeps the letters here.
    expect(await page.evaluate(() => window.desktop2Settings.searchCity('Oslo'))).toEqual({
      status: 'off',
      results: [],
    });
    expect(stub.requests).toHaveLength(0);
  } finally {
    await finish(no);
    await stub.close();
  }
});

test('a typed city is searched once, saved rounded, told to the scene and the provider, and takes the yes back', async () => {
  const stub = await startWeatherStub();
  const ctx = await start({ stub, settings: { consent: { weather: true } } });
  try {
    await expect.poll(() => forecasts(stub).length).toBe(1);
    const page = await openSection(ctx);
    const box = page.locator('[data-key="city"]');
    await box.fill('Os');
    await page.waitForTimeout(600);
    expect(searches(stub)).toHaveLength(0); // two letters are not searched
    // A low window, with the box at its bottom edge: the results would arrive out of sight.
    await page.setViewportSize({ width: 700, height: 360 });
    await box.evaluate((node) => node.scrollIntoView({ block: 'end' }));
    await box.fill('Oslo');
    await expect(page.locator('.city-results button').last()).toBeInViewport({ ratio: 0.9 });
    await expect(box).toBeFocused();
    // The two towns of the stub's answer; the airport is not offered.
    await expect(page.locator('.city-results button')).toHaveText([
      'Oslo, Eastland, Testland',
      'Oslo, Westland, Testland',
    ]);
    expect(searches(stub).map((url) => url.search)).toEqual(['?name=Oslo&count=10&language=en']);

    await page.getByRole('button', { name: 'Oslo, Westland, Testland' }).click();
    await expect(
      page.getByText('The weather, the season and the time are for Oslo, Westland'),
    ).toBeVisible();
    await expect(page.locator('#content strong')).toHaveText('Oslo, Westland, Testland');
    expect(saved(ctx).place).toEqual({
      name: 'Oslo, Westland, Testland',
      latitude: -33.9,
      longitude: 151.2,
      zone: 'Australia/Sydney',
    });
    expect(saved(ctx)).not.toHaveProperty('consent');
    await expect(page.locator('[data-key="liveWeather"]')).not.toBeChecked();
    await expect(page.getByText(/Your yes was for the place before/)).toBeVisible();
    // The scene is loaded again with the city, and the provider is asked for it (the stub of a test run counts as the yes).
    await expect.poll(async () => (await scenePlace(ctx))?.latitude).toBe(-33.9);
    expect((await scenePlace(ctx)).source).toBe('player');
    await expect.poll(() => forecasts(stub).at(-1).searchParams.get('latitude')).toBe('-33.9');
    await expect
      .poll(async () =>
        ctx.run.app.evaluate(async () =>
          (await globalThis.__desktop2Test.menuTemplate()).map((item) => item.label).join('|'),
        ),
      )
      .toMatch(/Live weather for Oslo, \d{1,2}[:.]\d{2}[^|]* there/);
    // The status line says the same: the city, its time, and how far that is from this computer's.
    await expect(
      page.getByText(
        /^The scene shows the live weather and the time in Oslo \(.+ (ahead of|behind) this computer\)\.$/,
      ),
    ).toBeVisible();

    // The scene's clock is the city's own while live weather is on (the stub counts as the yes).
    await expect.poll(() => sceneZone(ctx)).toBe('Australia/Sydney');

    // The note goes with the new yes, and does not come back when the player turns the weather off by hand.
    const note = page.getByText(/Your yes was for the place before/);
    await page.locator('[data-key="liveWeather"]').check();
    await expect(note).toHaveCount(0);
    await page.locator('[data-key="liveWeather"]').uncheck();
    await expect(page.locator('[data-key="liveWeather"]')).not.toBeChecked();
    await expect.poll(() => saved(ctx).consent?.weather).toBe(false);
    await expect(note).toHaveCount(0);

    await page.locator('[data-key="city-default"]').click();
    await expect(page.getByText(/for Atlanta, GA \(the default\)/)).toBeVisible();
    expect(saved(ctx)).not.toHaveProperty('place');
    await expect.poll(async () => (await scenePlace(ctx))?.source).toBe('default');
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('towns that were found are gone when live weather is turned off, with the main process’s copy of them', async () => {
  const stub = await startWeatherStub();
  const ctx = await start({ stub, settings: { consent: { weather: true } } });
  try {
    const page = await openSection(ctx);
    await page.locator('[data-key="city"]').fill('Oslo');
    await expect(page.locator('.city-results button').first()).toBeVisible();
    await page.locator('[data-key="liveWeather"]').uncheck();
    await expect(page.locator('[data-key="city"]')).toHaveCount(0);
    await page.locator('[data-key="liveWeather"]').check();
    await expect(page.locator('[data-key="city"]')).toHaveValue('');
    await expect(page.locator('.city-results button')).toHaveCount(0);
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('the saved city is told only to a scene that is granted the place', async () => {
  const place = { name: 'Oslo, Norway', latitude: 59.9, longitude: 10.7 };
  for (const [activeScene, source] of [
    ['farmhouse', 'player'],
    ['fishtank', 'default'], // no `place` in its manifest
  ]) {
    const ctx = await start({ settings: { activeScene, place } });
    try {
      await expect.poll(async () => (await scenePlace(ctx))?.source).toBe(source);
      expect((await scenePlace(ctx)).name).toBe(source === 'player' ? place.name : 'Atlanta, GA');
    } finally {
      await finish(ctx);
    }
  }
});

test("the clock is the chosen city's while the weather is allowed, and the computer's otherwise", async () => {
  // A zone no test computer is in, so that the two can be told apart.
  const zone = 'Pacific/Chatham';
  const place = { name: 'Waitangi, Chatham Islands', latitude: -44, longitude: -176.6, zone };
  const stub = await startWeatherStub();
  const ctx = await start({ stub, settings: { place, consent: { weather: true } } });
  try {
    await expect.poll(() => sceneZone(ctx)).toBe(zone);
    const computer = await computerZone(ctx);
    const page = await openSection(ctx);
    await expect(page.getByText(/the season and the time are for Waitangi/)).toBeVisible();
    // Off: the scene is loaded again with the computer's clock, and the section says whose time it is.
    await page.locator('[data-key="liveWeather"]').uncheck();
    await expect.poll(() => sceneZone(ctx)).toBe(computer);
    await expect(page.getByText(/the time of day is this computer’s\./)).toBeVisible();
    await page.locator('[data-key="liveWeather"]').check();
    await expect.poll(() => sceneZone(ctx)).toBe(zone);
  } finally {
    await finish(ctx);
    await stub.close();
  }
  // Without a yes nothing moves the clock.
  const quiet = await start({ settings: { place } });
  try {
    await expect.poll(async () => (await scenePlace(quiet))?.source).toBe('player');
    expect(await sceneZone(quiet)).toBe(await computerZone(quiet));
  } finally {
    await finish(quiet);
  }
});
