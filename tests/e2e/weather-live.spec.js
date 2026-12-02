import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';
import { startWeatherStub } from './weather-stub.js';

// The weather connector (v0.3, V7c) end to end, with a stub server standing in for the provider: a scene that declares
// `weather@1` and a coarse place is given the live table and says `source: "live"`; a scene that does not is given nothing and
// nothing is asked; a provider that fails leaves the world simulated.
async function start(scene, stub, dir = makeDataDir()) {
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: scene }));
  const run = await launch({
    dataDir: dir,
    env: stub ? { DESKTOP2_WEATHER_URL: stub.url } : {},
  });
  return { run, dir };
}
const finish = async ({ run, dir }) => {
  await run.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
};
const world = ({ run }) =>
  run.page.evaluate(() => {
    const s = window.__scene.host.world.now();
    return {
      source: s.weather.source,
      kind: s.weather.kind,
      tempC: s.weather.tempC,
      highC: s.today.highC,
      snowCover: s.snowCover,
    };
  });

test('the farm house is given the live table: source live, the kind and the temperature of the answer', async () => {
  const stub = await startWeatherStub();
  const ctx = await start('farmhouse', stub);
  try {
    await expect.poll(() => world(ctx)).toMatchObject({ source: 'live', kind: 'snow', tempC: -4 });
    // The log the stub seeded holds three days of snow, so the ground is covered (V7d); the simulated December of Atlanta is bare.
    expect((await world(ctx)).snowCover).toBeGreaterThan(0.9);
    // One request, for the rounded default place, with the seed of the log (a new install has none).
    expect(stub.requests).toHaveLength(1);
    const query = stub.requests[0].searchParams;
    expect(query.get('latitude')).toBe('33.7');
    expect(query.get('longitude')).toBe('-84.4');
    expect(query.get('past_hours')).toBe('72');
    expect(stub.requests[0].search).not.toMatch(/name|city|atlanta/i);
    // A new page (the scene is loaded again) is given the table at the start: no second request, no frame of simulated weather.
    await ctx.run.page.reload();
    await ctx.run.page.waitForFunction(() => window.__ready === true);
    expect((await world(ctx)).source).toBe('live');
    expect(stub.requests).toHaveLength(1);
  } finally {
    await ctx.run.close();
    await stub.close();
  }
  // The cache was written when the app closed: the rounded place, the table, the offset, no name.
  try {
    const file = JSON.parse(fs.readFileSync(path.join(ctx.dir, 'weather-cache.json'), 'utf8'));
    expect(file).toMatchObject({ version: 1, place: { latitude: 33.7, longitude: -84.4 } });
    expect(file.rows).toHaveLength(96); // the 72 past hours of the seed and the next 24
    expect(file.log).toHaveLength(96);
    expect(Object.keys(file.place).sort()).toEqual(['latitude', 'longitude']);
  } finally {
    fs.rmSync(ctx.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('the farm house line names the source of what it shows: Fast mode is simulated, even with a live table', async () => {
  const stub = await startWeatherStub();
  const dir = makeDataDir();
  fs.writeFileSync(
    path.join(dir, 'settings.json'),
    JSON.stringify({ activeScene: 'farmhouse', sceneOptions: { farmhouse: { seasons: 'fast' } } }),
  );
  const ctx = { run: await launch({ dataDir: dir, env: { DESKTOP2_WEATHER_URL: stub.url } }), dir };
  const line = () => ctx.run.page.evaluate(() => window.__scene.fishtank.status().line);
  try {
    // The table is there (the clock's own moment is live), and Fast mode still draws a calendar of its own: simulated.
    await expect.poll(() => world(ctx).then((w) => w.source)).toBe('live');
    await ctx.run.page.waitForTimeout(1500); // longer than the second between two refreshes of the slow view
    expect(await line()).toMatch(/\(Fast: .*\(simulated weather\)$/);
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('a scene without the grant is given no table and nothing is asked of the provider', async () => {
  const stub = await startWeatherStub();
  const ctx = await start('fishtank', stub);
  try {
    expect(await ctx.run.page.evaluate(() => window.desktop2.getWeatherTable())).toBeNull();
    await ctx.run.page.waitForTimeout(1500);
    expect(stub.requests).toHaveLength(0);
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('without the player’s consent (no stub, no setting) the farm house stays simulated', async () => {
  const ctx = await start('farmhouse', null);
  try {
    expect(await ctx.run.page.evaluate(() => window.desktop2.getWeatherTable())).toBeNull();
    expect((await world(ctx)).source).toBe('simulated');
  } finally {
    await finish(ctx);
  }
});

test('the weather session keeps no cookie and sends none, whatever the provider sets', async () => {
  const stub = await startWeatherStub();
  const ctx = await start('farmhouse', stub);
  try {
    await expect.poll(() => world(ctx).then((w) => w.source)).toBe('live');
    expect(stub.cookies).toEqual([null]);
    const kept = await ctx.run.app.evaluate(({ session }) =>
      session.fromPartition('weather').cookies.get({}),
    );
    expect(kept).toEqual([]);
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('a scene switch moves the table with the scene: the farm house is live, the fish tank has none, the provider is asked once', async () => {
  const stub = await startWeatherStub();
  const ctx = await start('fishtank', stub);
  const switchTo = async (id) => {
    await ctx.run.app.evaluate(
      (_electron, wanted) => globalThis.__desktop2Test.switchScene(wanted),
      id,
    );
    await ctx.run.page.waitForFunction(() => window.__ready === true);
  };
  const table = () => ctx.run.page.evaluate(() => window.desktop2.getWeatherTable());
  try {
    expect(await table()).toBeNull();
    await switchTo('farmhouse');
    await expect.poll(() => world(ctx).then((w) => w.source)).toBe('live');
    await switchTo('fishtank');
    expect(await table()).toBeNull();
    await switchTo('farmhouse');
    // Still the one answer, and live from the first frame: the page is given the table when it starts.
    expect((await world(ctx)).source).toBe('live');
    expect(stub.requests).toHaveLength(1);
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('a provider that fails leaves the world simulated, and the app carries on', async () => {
  const stub = await startWeatherStub();
  stub.answer.status = 503;
  const ctx = await start('farmhouse', stub);
  try {
    await expect.poll(() => stub.requests.length).toBe(1);
    await ctx.run.page.waitForTimeout(500);
    expect((await world(ctx)).source).toBe('simulated');
    expect(stub.requests).toHaveLength(1);
  } finally {
    await finish(ctx);
    await stub.close();
  }
});
