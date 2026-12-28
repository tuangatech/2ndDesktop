import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';
import { startWeatherStub } from './weather-stub.js';

// The city (v0.3, V8b and step 5; docs/platform/02 section 11): the box in "Time and weather", the guess from the IP address that
// fills it, what it sends, the place that is saved and told to the scene and the provider, and the yes that a new place takes back. The provider is a stub server; a run without one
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
  await run.app.evaluate(() => globalThis.__desktop2Test.settings());
  const page = await opened;
  await page.waitForLoadState('domcontentloaded');
  await page.locator('[data-key="section-time"]').click();
  await expect(page.locator('h1')).toHaveText('Time and weather');
  return page;
}
// A real Escape key as the window gets it: the main process sees it first (before-input-event), then the page.
const pressEscape = ({ run }) =>
  run.app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Settings');
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
  });
const settingsWindows = ({ run }) =>
  run.app.evaluate(
    ({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().filter((w) => w.getTitle() === 'Settings').length,
  );
const guesses = (stub) =>
  stub.requests.filter((url) => ['/api/v1/json', '/v1/ip/geo.json'].includes(url.pathname));
// A city that was chosen: the yes needs one (DEC-110).
const ATLANTA = { name: 'Atlanta, GA', latitude: 33.7, longitude: -84.4 };
const searches = (stub) => stub.requests.filter((url) => url.pathname === '/v1/search');
const forecasts = (stub) => stub.requests.filter((url) => url.pathname === '/v1/forecast');

test('the box is there in Real time before any yes, empty with the placeholder “City”; a test run with no stub asks and searches nothing', async () => {
  const quiet = await start();
  try {
    const page = await openSection(quiet);
    const box = page.locator('[data-key="city"]');
    await expect(box).toHaveValue('');
    await expect(box).toHaveAttribute('placeholder', 'City');
    await expect(page.getByText(/GeoNames|Atlanta|default/)).toHaveCount(0);
    // The main process refuses, whatever a page asks: a test never reaches a real service.
    expect(await page.evaluate(() => window.desktop2Settings.guessCity())).toBeNull();
    expect(await page.evaluate(() => window.desktop2Settings.searchCity('Oslo'))).toEqual({
      status: 'off',
      results: [],
    });
  } finally {
    await finish(quiet);
  }
});

test('the guess fills the box, is saved only by the switch, and a city typed instead is never replaced by it', async () => {
  const stub = await startWeatherStub();
  const ctx = await start({ stub, settings: { consent: { weather: false } } });
  try {
    const page = await openSection(ctx);
    const box = page.locator('[data-key="city"]');
    await expect(box).toHaveValue('Bergen, Westcoast, Testland');
    await expect(page.getByText(/Guessed from your IP address/)).toBeVisible();
    // The section with its guess line and the status still fits the window without a scroll (the gate of plan section 9).
    expect(
      await page.evaluate(() =>
        [...document.querySelectorAll('*')].some(
          (node) =>
            node.scrollHeight > node.clientHeight + 1 &&
            ['auto', 'scroll'].includes(getComputedStyle(node).overflowY),
        ),
      ),
    ).toBe(false);
    // One request to the first service, no search, no forecast; nothing is saved.
    expect(guesses(stub).map((url) => url.pathname)).toEqual(['/api/v1/json']);
    expect(searches(stub)).toHaveLength(0);
    expect(forecasts(stub)).toHaveLength(0);
    expect(saved(ctx)).not.toHaveProperty('place');
    expect(stub.cookies.every((cookie) => cookie === null)).toBe(true);

    // The empty note under the status line of the "Live weather" card takes no room (the Mac saw a strip of a line there).
    expect(
      await page.evaluate(() => document.querySelector('p.status + p.status')?.offsetHeight),
    ).toBe(0);

    // Typing another name, with no pick, keeps nothing of the guess: the switch refuses, and the line about the guess goes.
    const live = page.locator('[data-key="liveWeather"]');
    await box.fill('Osl');
    await expect(page.getByText(/Guessed from your IP address/)).toBeHidden();
    await live.click(); // a refused yes puts the switch back, which `check()` would call a failure
    await expect(live).not.toBeChecked();
    await expect(page.getByText(/Choose your city first/)).toBeVisible();
    expect(saved(ctx)).not.toHaveProperty('place');
    expect(forecasts(stub)).toHaveLength(0);

    // Closing and opening the window again does not ask again: the main process keeps what it was told.
    await page.evaluate(() => window.desktop2Settings.close());
    await page.waitForEvent('close');
    // The window is gone for the main process too before it is asked for again (as in settings-window.spec.js).
    await expect
      .poll(() =>
        ctx.run.app.evaluate(
          ({ BrowserWindow }) =>
            BrowserWindow.getAllWindows().filter((w) => w.getTitle() === 'Settings').length,
        ),
      )
      .toBe(0);
    const again = await openSection(ctx);
    await expect(again.locator('[data-key="city"]')).toHaveValue('Bergen, Westcoast, Testland');
    expect(guesses(stub)).toHaveLength(1);

    // The switch keeps the guess: the city and the yes are saved together, and the provider is asked for that place.
    await again.locator('[data-key="liveWeather"]').check();
    await expect.poll(() => saved(ctx).consent).toEqual({ weather: true });
    expect(saved(ctx).place).toEqual({
      name: 'Bergen, Westcoast, Testland',
      latitude: 60.4,
      longitude: 5.3,
      zone: 'Europe/Oslo',
    });
    await expect.poll(() => forecasts(stub).at(-1)?.searchParams.get('latitude')).toBe('60.4');
    // What went out of the machine in this run: the one guess, never the address of it in a forecast or a log.
    expect(forecasts(stub).every((url) => !/203\.0\.113/.test(url.search))).toBe(true);
    await expect(again.locator('[data-key="city-shown"]')).toHaveValue(
      'Bergen, Westcoast, Testland',
    );
    await expect(again.locator('[data-key="city"]')).toHaveCount(0); // locked now, with the pencil
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('the backup service answers when the first one does not, and the box stays empty when neither gives a town', async () => {
  const stub = await startWeatherStub();
  stub.guess.freeipapi = 'fail';
  const ctx = await start({ stub });
  try {
    const page = await openSection(ctx);
    await expect(page.locator('[data-key="city"]')).toHaveValue('Trondheim, Midland, Testland');
    expect(guesses(stub).map((url) => url.pathname)).toEqual(['/api/v1/json', '/v1/ip/geo.json']);
  } finally {
    await finish(ctx);
  }
  stub.guess.freeipapi = 'empty';
  stub.guess.geojs = 'fail';
  const none = await start({ stub });
  try {
    const page = await openSection(none);
    await expect.poll(() => guesses(stub).length).toBe(4);
    await expect(page.locator('[data-key="city"]')).toHaveValue('');
    // With no guess the switch has nothing to keep: it asks for a city.
    await page.locator('[data-key="liveWeather"]').click();
    await expect(page.locator('[data-key="liveWeather"]')).not.toBeChecked();
    await expect(page.getByText(/Choose your city first/)).toBeVisible();
    expect(saved(none)).not.toHaveProperty('consent');
  } finally {
    await finish(none);
    await stub.close();
  }
});

test('a scene that does not show the weather gets no guess; the guess comes when a scene that does is selected', async () => {
  const stub = await startWeatherStub();
  const ctx = await start({ stub, settings: { activeScene: 'fishtank' } });
  try {
    const page = await openSection(ctx);
    await expect(page.getByText(/does not show the weather/)).toBeVisible();
    await expect(page.locator('[data-key="city"]')).toHaveValue('');
    // The main process refuses too, whatever a page asks.
    expect(await page.evaluate(() => window.desktop2Settings.guessCity())).toBeNull();
    expect(stub.requests).toHaveLength(0);
    // The farm house shows the weather: the open section is drawn again and the one guess is asked.
    await ctx.run.app.evaluate(() => globalThis.__desktop2Test.switchScene('farmhouse'));
    await expect(page.locator('[data-key="city"]')).toHaveValue('Bergen, Westcoast, Testland');
    expect(guesses(stub)).toHaveLength(1);
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('a simulated world asks no service and searches nothing, and the main process refuses it too', async () => {
  const stub = await startWeatherStub();
  const ctx = await start({
    stub,
    settings: { world: { mode: 'simulated', season: 'summer', weather: 'auto', yearStartedAt: 0 } },
  });
  try {
    const page = await openSection(ctx);
    await expect(page.locator('[data-key="city"]')).toHaveCount(0);
    expect(await page.evaluate(() => window.desktop2Settings.guessCity())).toBeNull();
    expect(await page.evaluate(() => window.desktop2Settings.searchCity('Oslo'))).toEqual({
      status: 'off',
      results: [],
    });
    expect(stub.requests).toHaveLength(0);
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('a typed city is searched once, saved rounded, and told to the scene and the provider, and live weather stays on', async () => {
  const stub = await startWeatherStub();
  const ctx = await start({ stub, settings: { consent: { weather: true }, place: ATLANTA } });
  try {
    await expect.poll(() => forecasts(stub).length).toBe(1);
    const page = await openSection(ctx);
    await page.locator('[data-key="city-edit"]').click(); // the chosen city is shown locked, the pencil unlocks it
    const box = page.locator('[data-key="city"]');
    // A city is chosen: nothing is guessed.
    expect(guesses(stub)).toHaveLength(0);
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

    // The arrow keys: Down in the box goes to the first town, Down and Up move along the list (and stop at its ends), Up from
    // the first goes back to the box, and Enter chooses the town that has the focus.
    const towns = page.locator('.city-results button');
    await page.keyboard.press('ArrowDown');
    await expect(towns.nth(0)).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(towns.nth(1)).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(towns.nth(1)).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(towns.nth(0)).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(box).toBeFocused();
    await expect(box).toHaveValue('Oslo');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(towns.nth(1)).toBeFocused();
    // Escape on a town goes back to the box and keeps the window; Escape in the box closes it as before (the box keeps what
    // was typed through the pause that sends it, settings.js `flushTyping`).
    await towns.nth(0).focus();
    await pressEscape(ctx);
    await expect(box).toBeFocused();
    await page.waitForTimeout(300);
    expect(await settingsWindows(ctx)).toBe(1);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(towns.nth(1)).toBeFocused();
    // A new answer that lands while a town has the focus does not take the focus away: it stays at the same place in the list.
    await box.fill('Oslo');
    await towns.nth(1).focus();
    await expect.poll(() => searches(stub).length).toBe(2);
    await expect(towns).toHaveCount(2);
    await expect(towns.nth(1)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-key="city-shown"]')).toHaveValue('Oslo, Westland, Testland');
    expect(saved(ctx).place).toEqual({
      name: 'Oslo, Westland, Testland',
      latitude: -33.9,
      longitude: 151.2,
      zone: 'Australia/Sydney',
    });
    // The yes to live weather stays (DEC-115): nothing is asked again, and nothing says so.
    expect(saved(ctx).consent).toEqual({ weather: true });
    await expect(page.locator('[data-key="liveWeather"]')).toBeChecked();
    await expect(page.getByText(/Your yes was for the place before/)).toHaveCount(0);
    // The scene is loaded again with the city, and the provider is asked for it.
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

    // The scene's clock is the city's own while live weather is on.
    await expect.poll(() => sceneZone(ctx)).toBe('Australia/Sydney');

    // Turned off by hand, the switch stays off through another city.
    await page.locator('[data-key="liveWeather"]').uncheck();
    await expect(page.locator('[data-key="liveWeather"]')).not.toBeChecked();
    await expect.poll(() => saved(ctx).consent?.weather).toBe(false);
    // There is no way back to a default place: the city stays until another is chosen.
    await expect(page.locator('[data-key="city-default"]')).toHaveCount(0);
    await expect(page.getByText(/default/i)).toHaveCount(0);
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('Enter in the box chooses the first town of the answer to what is in the box, and does nothing before that answer', async () => {
  const stub = await startWeatherStub();
  const ctx = await start({ stub, settings: { consent: { weather: true }, place: ATLANTA } });
  try {
    await expect.poll(() => forecasts(stub).length).toBe(1);
    const page = await openSection(ctx);
    await page.locator('[data-key="city-edit"]').click(); // the chosen city is shown locked, the pencil unlocks it
    const box = page.locator('[data-key="city"]');
    const towns = page.locator('.city-results button');
    await box.fill('Oslo');
    await expect(towns).toHaveCount(2);
    // One more letter and Enter in the same moment: the list on the screen is of "Oslo", not of what is in the box.
    await box.evaluate((node) => {
      node.value = 'Oslos';
      node.dispatchEvent(new Event('input', { bubbles: true }));
      node.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
      );
    });
    await page.waitForTimeout(150);
    expect(saved(ctx).place).toEqual(ATLANTA);
    // The answer to "Oslos" arrives, and then Enter chooses its first town.
    await expect.poll(() => searches(stub).length).toBe(2);
    await expect(towns.first()).toHaveText('Oslos, Eastland, Testland');
    await box.press('Enter');
    await expect.poll(() => saved(ctx).place?.name).toBe('Oslos, Eastland, Testland');
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('towns that were found are gone when the world is simulated and real again, with the main process’s copy of them', async () => {
  const stub = await startWeatherStub();
  const ctx = await start({ stub, settings: { consent: { weather: true }, place: ATLANTA } });
  try {
    const page = await openSection(ctx);
    await page.locator('[data-key="city-edit"]').click(); // the chosen city is shown locked, the pencil unlocks it
    await page.locator('[data-key="city"]').fill('Oslo');
    await expect(page.locator('.city-results button').first()).toBeVisible();
    await page.locator('[data-key="world-mode-simulated"]').check();
    await expect(page.locator('[data-key="city"]')).toHaveCount(0);
    await page.locator('[data-key="world-mode-real"]').check();
    // The box is locked again, with the city that was chosen, and the half-made search is gone.
    await expect(page.locator('[data-key="city"]')).toHaveCount(0);
    await expect(page.locator('[data-key="city-shown"]')).toHaveValue('Atlanta, GA');
    await expect(page.locator('.city-results button')).toHaveCount(0);
    // The old results cannot be chosen any more: the main process dropped them.
    await page.evaluate(() => window.desktop2Settings.chooseCity(0));
    expect(saved(ctx).place.name).toBe('Atlanta, GA');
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
    await expect(page.locator('[data-key="city-shown"]')).toHaveValue('Waitangi, Chatham Islands');
    await expect(page.getByText(/The time of day is this computer’s\./)).toHaveCount(0);
    // Off: the scene is loaded again with the computer's clock, and the section says whose time it is.
    await page.locator('[data-key="liveWeather"]').uncheck();
    await expect.poll(() => sceneZone(ctx)).toBe(computer);
    await expect(page.getByText(/The time of day is this computer’s\./)).toBeVisible();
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

// The first city chosen turns on live weather and the label (the owner, 2026-12-19; DEC-166), and the box shows a chosen city
// locked, with a pencil.
async function chooseOsloFirst(page, which = 0) {
  const box = page.locator('[data-key="city"]');
  await box.fill('Oslo');
  const towns = page.locator('.city-results button');
  await expect(towns).toHaveCount(2);
  await towns.nth(which).click();
}

test('the first city chosen turns on live weather and the label, once; the pencil changes the city and turns nothing back on', async () => {
  const stub = await startWeatherStub();
  const ctx = await start({ stub, settings: {} });
  try {
    const page = await openSection(ctx);
    await expect(page.locator('[data-key="liveWeather"]')).not.toBeChecked();
    await chooseOsloFirst(page);
    const shown = page.locator('[data-key="city-shown"]');
    await expect(shown).toHaveValue('Oslo, Eastland, Testland');
    await expect(shown).toHaveJSProperty('readOnly', true);
    await expect(page.locator('[data-key="city"]')).toHaveCount(0);
    await expect(page.locator('[data-key="liveWeather"]')).toBeChecked();
    await expect(page.locator('[data-key="placeLabelAlways"]')).toBeChecked();
    expect(saved(ctx).consent).toEqual({ weather: true });
    expect(saved(ctx).placeLabelAlways).toBe(true);
    // The sentence about the city is gone: the box says it. One line says what Open-Meteo gets.
    await expect(page.getByText(/are for Oslo/)).toHaveCount(0);
    await expect(page.getByText('Open-Meteo gets your city and your IP address.')).toBeVisible();
    // The card of live weather is one row: no line between the switch and what the scene shows.
    expect(
      await page.evaluate(
        () =>
          [...document.querySelectorAll('section.group')]
            .find((group) => group.querySelector('h2')?.textContent === 'Live weather')
            ?.querySelectorAll('.item').length,
      ),
    ).toBe(1);

    // The pencil: the box is open with the name selected, and typing replaces it.
    await page.locator('[data-key="city-edit"]').click();
    const box = page.locator('[data-key="city"]');
    await expect(box).toHaveValue('Oslo, Eastland, Testland');
    await expect(box).toBeFocused();
    expect(
      await box.evaluate((node) => [node.selectionStart, node.selectionEnd, node.value.length]),
    ).toEqual([0, 24, 24]);
    // The label is the player's now: turned off, it stays off when another city is chosen.
    await page.locator('[data-key="placeLabelAlways"]').uncheck();
    await chooseOsloFirst(page, 1);
    await expect(page.locator('[data-key="city-shown"]')).toHaveValue('Oslo, Westland, Testland');
    await expect(page.locator('[data-key="placeLabelAlways"]')).not.toBeChecked();
    expect(saved(ctx).placeLabelAlways).toBeFalsy();
    await expect(page.locator('[data-key="liveWeather"]')).toBeChecked();
  } finally {
    await finish(ctx);
    await stub.close();
  }
});

test('a saved no to live weather stays a no when a city is chosen, and the label stays off', async () => {
  const stub = await startWeatherStub();
  const ctx = await start({ stub, settings: { consent: { weather: false } } });
  try {
    const page = await openSection(ctx);
    await chooseOsloFirst(page);
    await expect(page.locator('[data-key="city-shown"]')).toHaveValue('Oslo, Eastland, Testland');
    await expect(page.locator('[data-key="liveWeather"]')).not.toBeChecked();
    await expect(page.locator('[data-key="placeLabelAlways"]')).not.toBeChecked();
    expect(saved(ctx).consent).toEqual({ weather: false });
    expect(saved(ctx).placeLabelAlways).toBeFalsy();
  } finally {
    await finish(ctx);
    await stub.close();
  }
});
