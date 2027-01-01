// The live weather, the city and the world of the "Time and weather" section in the main process, as main.js had them: the
// connector and its session, the city box and the guess from the IP address, the saved place and the label of a place just
// chosen, "Use live weather", and the real or simulated world. It moved here whole, with nothing changed (B-61). The rest of
// the host is given, and only called when something happens, so a function of main.js may be given before it is defined.
import { createPlaceNotice, msToNextMinute, NOTICE_MS } from '../place-notice.js';
import { atStub } from '../provider-fetch.js';
import { restrictedFetch } from '../restricted-session.js';
import { isSimulated, pageWorld } from '../world-choice.js';
import { clockZone, weatherAllowed, weatherState } from './allowance.js';
import { createWeatherCache } from './cache.js';
import { createWeatherConnector } from './connector.js';
import { placeOf } from './default-place.js';
import { createCitySearch } from './geocode.js';
import { hasPlaceGrant, hasWeatherGrant } from './grant.js';
import { createIpGuess } from './ip-guess.js';
import { createWeatherFilter } from './url.js';

/**
 * @param {object} deps
 * @param {string|null} deps.stub  the stub server's address (`DESKTOP2_WEATHER_URL`), or null
 * @param {(partition: string) => any} deps.fromPartition  `session.fromPartition`
 * @param {string} deps.userAgent
 * @param {string} deps.dir  the data folder
 * @param {() => boolean} deps.isOnline  `net.isOnline`
 * @param {() => string} deps.getLocale  `app.getLocale`
 * @param {object} deps.settingsStore  the saved settings (app/main/settings.js)
 * @param {() => object} deps.readSettings
 * @param {(key: string, value: unknown) => void} deps.setSetting
 * @param {(id: string) => object|undefined} deps.manifestOf
 * @param {() => string} deps.chosenScene
 * @param {(webContents: any) => string|undefined} deps.sceneOfPage  the scene assigned to a page
 * @param {() => any} deps.getController  the desktop controller (null until it is made)
 * @param {(reload?: boolean) => Promise<unknown>} deps.applyOptionChange  gives the scene what changed, loading the page again when asked
 * @param {() => void} deps.pushSettingsToPage
 * @param {() => void} deps.pushSettingsState
 * @param {() => void} deps.refreshAppMenu
 * @param {() => object} deps.settingsState  the state of Settings as it is now
 * @param {(message: string) => void} deps.log
 */
export function createWeatherWiring({
  stub,
  fromPartition,
  userAgent,
  dir,
  isOnline,
  getLocale,
  settingsStore,
  readSettings,
  setSetting,
  manifestOf,
  chosenScene,
  sceneOfPage,
  getController,
  applyOptionChange,
  pushSettingsToPage,
  pushSettingsState,
  refreshAppMenu,
  settingsState,
  log,
}) {
  // The weather connector (v0.3, V7c; docs/platform/02 section 11). It asks the provider only while the active scene declares
  // `weather@1` and a coarse place in its manifest, the player allowed it ("Use live weather", DEC-107:
  // app/main/weather/allowance.js) and there is a place. A real run asks for nothing until the player has said yes. A development
  // or test run can point it at a stub server with DESKTOP2_WEATHER_URL (an installed release removes that variable, dev-switches.js),
  // which counts as the consent for that run (not against a saved no). The place is the saved city, or the default one.
  // Its own session (in memory; a request sends and keeps no cookies), as for the update check: the page's filter refuses every address on the network,
  // and this session lets the forecast and the city search of the provider through and nothing else. The user agent is the same for every player.
  const weatherFetch = restrictedFetch({
    fromPartition,
    partition: 'weather',
    userAgent,
    allow: createWeatherFilter(stub),
  });
  // Electron's own fetch (of the session above): the system's proxy settings and trusted certificates (the Mac's `Re W-91`).
  const providerFetch = atStub(weatherFetch, stub);
  const weatherIsAllowed = () => weatherAllowed(settingsStore.get(), { stub: stub !== null });
  const clockZoneFor = (id) =>
    clockZone(settingsStore.get(), {
      stub: stub !== null,
      granted: hasWeatherGrant(manifestOf(id)),
    });
  // The zone the page was last given (DEC-105): when a setting changes it, the page is loaded again.
  let zoneOfPage = null;
  /** What the page of the window is given: `{ rows, log }` (the live table and the log of the snow), or null (simulated, or no grant). */
  const weatherTableFor = (webContents) => {
    const id = (webContents && sceneOfPage(webContents)) ?? chosenScene();
    if (!hasWeatherGrant(manifestOf(id))) return null;
    const rows = connector.rows();
    const log = connector.snowLog();
    return rows || log ? { rows, log } : null;
  };
  const connector = createWeatherConnector({
    cache: createWeatherCache({
      dir,
      onError: (error) => log(`weather cache: write failed (${error?.code ?? error?.name})`),
    }),
    fetch: providerFetch,
    isOnline,
    getContext: () => ({
      active: hasWeatherGrant(manifestOf(chosenScene())),
      allowed: weatherIsAllowed(),
      place: placeOf(settingsStore.get()),
    }),
    onChange: () => {
      const win = getController()?.getWindow();
      if (win && !win.isDestroyed())
        win.webContents.send('weather:table', weatherTableFor(win.webContents));
      if (placeNoticeNow()) pushSettingsToPage(); // the label gains the weather when the answer comes
      pushSettingsState(); // an open "Time and weather" says what the scene shows: the answer arrives after the click
    },
    log,
  });
  // What the city box of "Time and weather" may send before the player has said yes (DEC-110): the letters typed there go to the
  // provider's search, and the one guess of the city from the IP address goes to the two IP services. Nothing in a simulated
  // world, and nothing in a test run that has no stub server (a test never reaches a real service).
  const cityLookupAllowed = () =>
    !isSimulated(settingsStore.get()) && (stub !== null || process.env.DESKTOP2_TEST !== '1');
  const citySearch = createCitySearch({ fetch: providerFetch, allowed: cityLookupAllowed, log });
  const ipGuess = createIpGuess({ fetch: providerFetch, allowed: cityLookupAllowed, log });
  /**
   * The city the player chose (null: the default place). A yes to live weather stays (DEC-115). The connector looks again,
   * and a scene that is told the place is loaded again, so everything it worked out starts from the new one.
   */
  function choosePlace(place) {
    const before = placeOf(settingsStore.get());
    if (!settingsStore.setPlace(place)) return false;
    const after = placeOf(settingsStore.get());
    log('place changed'); // never the name or the coordinates
    citySearch.forget();
    afterWeatherSettingChanged();
    const moved = before.latitude !== after.latitude || before.longitude !== after.longitude;
    const named = before.name !== after.name;
    if (moved || named) startPlaceNotice();
    if ((moved || named) && hasPlaceGrant(manifestOf(chosenScene()))) void applyOptionChange(true);
    return true;
  }
  // The label "London 11:02 PM · Clear, 9 °C" for a minute after a city is chosen or live weather is turned on (DEC-114). The test
  // variable shortens the minute, so that a test can see it go.
  const placeNotice = createPlaceNotice({
    ttlMs:
      Number(process.env.DESKTOP2_PLACE_NOTICE_MS) > 0
        ? Number(process.env.DESKTOP2_PLACE_NOTICE_MS)
        : NOTICE_MS,
  });
  // A scene that is told the place may show the label for good (DEC-161); the weather in it needs the weather grant too.
  const placeLabelKept = () =>
    readSettings().placeLabelAlways === true && hasPlaceGrant(manifestOf(chosenScene()));
  function placeNoticeNow() {
    const settings = settingsStore.get();
    const rows = connector.rows();
    const live =
      hasWeatherGrant(manifestOf(chosenScene())) &&
      weatherState(settings, { stub: stub !== null, live: rows !== null }) === 'live';
    return placeNotice.get(settings, {
      rows,
      live,
      locale: getLocale(),
      always: placeLabelKept(),
    });
  }
  // A label that stays shows the minute of the city, so the page is told again at every full minute while the switch is on.
  let placeLabelClock = null;
  function armPlaceLabelClock() {
    clearTimeout(placeLabelClock);
    placeLabelClock = null;
    if (readSettings().placeLabelAlways !== true) return;
    placeLabelClock = setTimeout(() => {
      if (placeLabelKept()) pushSettingsToPage();
      armPlaceLabelClock();
    }, msToNextMinute(Date.now()));
    placeLabelClock.unref?.();
  }
  function startPlaceNotice() {
    if (placeNotice.show(settingsStore.get(), { locale: getLocale() })) pushSettingsToPage();
  }
  /** What decides the words about the weather of a scene: the table. */
  const weatherInputs = () => ({
    stub: stub !== null,
    live: connector.rows() !== null,
    locale: getLocale(),
  });
  /**
   * The switch "Use live weather" of the Settings window: a yes needs a city (DEC-110). A player who has chosen none keeps the one
   * the IP address pointed to, which is saved with the yes; without either, nothing changes.
   */
  function switchLiveWeather(value) {
    let first = false;
    if (value === true && !settingsStore.get().place) {
      const guess = ipGuess.current();
      first = weatherNeverAnswered();
      if (!guess || !choosePlace(guess)) return false;
    }
    const done = setWeatherConsent(value);
    if (done && first) setSetting('placeLabelAlways', true);
    return done;
  }
  /** True until the player has answered "Use live weather", yes or no. */
  function weatherNeverAnswered() {
    return settingsStore.get().consent?.weather === undefined;
  }
  /**
   * The first city the player chooses from the list turns on the two things that go with it: "Use live weather" and "Keep the city,
   * time and weather on the desktop" (the owner, 2026-12-19; DEC-166). Only while "Use live weather" has never been answered: a
   * saved no stays a no (DEC-115), and a label the player turned off stays off. The guess from the IP address is not a choice.
   */
  function turnOnWithFirstCity() {
    setWeatherConsent(true);
    setSetting('placeLabelAlways', true);
  }
  /** "Use live weather" turned on or off (the player's yes or no). */
  function setWeatherConsent(value) {
    if (!settingsStore.setWeatherConsent(value)) return false;
    log(`live weather: ${value ? 'allowed' : 'not allowed'}`);
    if (value) startPlaceNotice();
    afterWeatherSettingChanged();
    if (!value) pushSettingsToPage(); // a label that holds the weather loses it at once
    return true;
  }
  /**
   * Real time or a simulated world (DEC-108; `mode`, `season`, `weather`): saved, nothing more asked of the provider while it
   * is simulated, and the page loaded again when what it is given changed. Asked by "Time and weather" in Settings.
   */
  async function changeWorld(patch) {
    const given = () => JSON.stringify(pageWorld(settingsStore.get()));
    const before = given();
    if (!settingsStore.setWorld(patch, Date.now())) return false;
    if (given() === before) return true; // the season picked in real time is only remembered
    log(`world: ${isSimulated(settingsStore.get()) ? 'simulated' : 'real time'}`);
    afterWeatherSettingChanged(); // a reload it asks for, because the clock moved, is the same one as below
    await applyOptionChange(true);
    return true;
  }
  function afterWeatherSettingChanged() {
    if (!cityLookupAllowed()) citySearch.forget(); // a search on its way is given up too
    connector.poke(); // asks at once when it was allowed, and gives the world its simulated weather when it was not
    if (clockZoneFor(chosenScene()) !== zoneOfPage) void applyOptionChange(true);
    refreshAppMenu();
  }

  return {
    start: () => connector.start(),
    stop: () => connector.stop(),
    /** The computer woke up or was unlocked. */
    resumed: () => connector.resumed(),
    /** A setting or the active scene changed: the connector looks again. */
    poke: () => connector.poke(),
    tableFor: weatherTableFor,
    /** The zone the page of scene `id` is given now; kept, for the reload when a setting changes it. */
    zoneGiven(id) {
      zoneOfPage = clockZoneFor(id);
      return zoneOfPage;
    },
    placeNoticeNow,
    armPlaceLabelClock,
    inputs: weatherInputs,
    switchLiveWeather,
    changeWorld,
    /** The handlers of the three channels of the city box (ipc-channels.js). */
    handlers: {
      'settings-window:city-search': (_event, typed) => citySearch.search(typed),
      'settings-window:city': (_event, id) => {
        const place = citySearch.pick(id);
        if (place) {
          const first = weatherNeverAnswered();
          if (choosePlace(place) && first) turnOnWithFirstCity();
        }
        return settingsState();
      },
      // The guess of the city from the IP address, asked when "Time and weather" is drawn with no city chosen: the page gets the name
      // only, and keeps it by the switch (`switchLiveWeather`), never by writing a place.
      'settings-window:city-guess': async () => {
        // The main process is the boundary: no guess while the selected scene does not read the weather (it has no use for a city).
        if (settingsStore.get().place) return null;
        if (!hasWeatherGrant(manifestOf(chosenScene()))) return null;
        const guess = await ipGuess.guess();
        return guess ? { name: guess.name } : null;
      },
    },
  };
}
