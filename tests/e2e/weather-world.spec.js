import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';
import { startWeatherStub } from './weather-stub.js';

// Real time or a simulated world (DEC-108; the plan's step 3b): the saved choice reaches the page, and a simulated world asks
// the provider for nothing and uses no city. The provider is a stub server. No window changes the choice yet, so a test does.

// A zone no test computer is in, far enough south that its seasons would give it away.
const PLACE = {
  name: 'Waitangi, Chatham Islands',
  latitude: -44,
  longitude: -176.6,
  zone: 'Pacific/Chatham',
};

async function start(stub, settings = {}) {
  const dir = makeDataDir();
  fs.writeFileSync(
    path.join(dir, 'settings.json'),
    JSON.stringify({
      activeScene: 'farmhouse',
      place: PLACE,
      consent: { weather: true },
      ...settings,
    }),
  );
  const run = await launch({ dataDir: dir, env: { DESKTOP2_WEATHER_URL: stub.url } });
  return { run, dir };
}
const finish = async ({ run, dir }) => {
  await run.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
};
// The page is loaded again at each change of the world: ask until it answers.
const shown = ({ run }) =>
  run.page
    .evaluate(() => {
      const { host } = window.__scene;
      const now = host.world.now();
      return {
        season: now.season.name,
        kind: now.weather.kind,
        source: now.weather.source,
        dayHours: now.daylight.dayLengthMinutes / 60,
        snowCover: now.snowCover,
        place: host.place.get().source,
        ownClock: host.time.zone() === Intl.DateTimeFormat().resolvedOptions().timeZone,
      };
    })
    .catch(() => null);
const change = ({ run }, patch) =>
  run.app.evaluate((_electron, wanted) => globalThis.__desktop2Test.changeWorld(wanted), patch);
const trayLabels = ({ run }) =>
  run.app.evaluate(async () =>
    (await globalThis.__desktop2Test.menuTemplate()).map((item) => item.label).filter(Boolean),
  );
const dialogs = ({ run }) =>
  run.app.evaluate(
    ({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().filter((w) => w.getTitle() === 'Use live weather').length,
  );
const forecasts = (stub) => stub.requests.filter((url) => url.pathname === '/v1/forecast');

test('a chosen world reaches the scene, and real time comes back with the cached table', async () => {
  const stub = await startWeatherStub();
  const ctx = await start(stub);
  try {
    await expect
      .poll(() => shown(ctx))
      .toMatchObject({ source: 'live', place: 'player', ownClock: false });

    // The dialog "Use live weather" sends what is typed in it, so a simulated world closes one that is open.
    await ctx.run.app.evaluate(() => void globalThis.__desktop2Test.liveWeather());
    await expect.poll(() => dialogs(ctx)).toBe(1);
    expect(await change(ctx, { mode: 'simulated', season: 'summer' })).toBe(true);
    await expect.poll(() => dialogs(ctx)).toBe(0);
    // The default place's summer (north), not the saved city's, on the computer's clock.
    await expect
      .poll(() => shown(ctx))
      .toMatchObject({ season: 'summer', source: 'simulated', place: 'default', ownClock: true });
    expect((await shown(ctx)).dayHours).toBeGreaterThan(14);
    const labels = await trayLabels(ctx);
    expect(labels).toContain('Simulated time and weather');
    expect(labels).not.toContain('Use live weather...');

    expect(await change(ctx, { season: 'winter', weather: 'snow' })).toBe(true);
    await expect.poll(() => shown(ctx)).toMatchObject({ season: 'winter', kind: 'snow' });
    expect((await shown(ctx)).snowCover).toBeGreaterThanOrEqual(0.5);
    expect((await shown(ctx)).dayHours).toBeLessThan(10.5);
    expect(await change(ctx, { weather: 'storm' })).toBe(false); // no storm in winter

    expect(await change(ctx, { mode: 'real' })).toBe(true);
    await expect
      .poll(() => shown(ctx))
      .toMatchObject({ source: 'live', place: 'player', ownClock: false });
    expect(forecasts(stub)).toHaveLength(1);
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('a saved simulated world is there at the start, and the provider is asked for nothing', async () => {
  const stub = await startWeatherStub();
  const world = { mode: 'simulated', season: 'spring', weather: 'rain', yearStartedAt: null };
  const ctx = await start(stub, { world });
  try {
    await expect
      .poll(() => shown(ctx))
      .toMatchObject({ season: 'spring', kind: 'rain', source: 'simulated', place: 'default' });
    // A first request is due at once in real time, so by now it would be here (the test above sees it).
    await ctx.run.page.waitForTimeout(1500);
    expect(stub.requests).toHaveLength(0);
  } finally {
    await finish(ctx);
    await stub.close();
  }
});
