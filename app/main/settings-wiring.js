// The Settings window in the main process (docs/platform/01 section 11.1, app/main/settings-window.js, v0.3 V5), as main.js had
// it: the state the page is given, the window and its page, and the calls the page may make. It moved out of main.js whole,
// with nothing changed. The window is the one place that meets nearly every other part of the host, so the dependencies are
// many; all are only called when something happens, so a function of main.js may be given before it is defined.
import os from 'node:os';
import path from 'node:path';
import { displayPath } from './diagnostics.js';
import {
  applySetting,
  checkAnswer,
  sceneView,
  settingsHeight,
  settingsView,
} from './settings-window.js';
import { hasPlaceGrant, hasWeatherGrant } from './weather/grant.js';
import { networkView } from './weather/allowance.js';
import { worldView } from './world-choice.js';

/**
 * @param {object} deps
 * @param {typeof import('electron').app} deps.app
 * @param {typeof import('electron').nativeTheme} deps.nativeTheme
 * @param {typeof import('electron').screen} deps.screen
 * @param {string} deps.dir  the data folder
 * @param {string} deps.root  the folder of the app (where `dist/` is)
 * @param {string|undefined} deps.devUrl  the Vite dev server, in development
 * @param {object} deps.settingsStore  the saved settings (app/main/settings.js)
 * @param {() => object} deps.readSettings
 * @param {object} deps.sceneOptions  the options of the scenes (app/main/scene-options.js)
 * @param {() => string} deps.chosenScene
 * @param {(id: string) => object|undefined} deps.manifestOf
 * @param {() => any} deps.getController  the desktop controller (null until it is made)
 * @param {object} deps.weather  `createWeatherWiring`
 * @param {object} deps.market  `createMarketWiring`
 * @param {object} deps.changes  `createSettingsChanges`
 * @param {object} deps.updates  the update checker
 * @param {object} deps.hostWindows  the host windows (open, present)
 * @param {(options: object) => any} deps.makeHostWindow
 * @param {() => string} deps.openDownloadPage
 * @param {(url: string) => unknown} deps.openExternalUrl
 * @param {string} deps.openMeteoPage  the one address of the credit link of the weather data
 * @param {() => Promise<unknown>} deps.copyDiagnostics
 * @param {() => unknown} deps.showErrorReport
 * @param {(message: string) => void} deps.log
 */
export function createSettingsWiring({
  app,
  nativeTheme,
  screen,
  dir,
  root,
  devUrl,
  settingsStore,
  readSettings,
  sceneOptions,
  chosenScene,
  manifestOf,
  getController,
  weather,
  market,
  changes,
  updates,
  hostWindows,
  makeHostWindow,
  openDownloadPage,
  openExternalUrl,
  openMeteoPage,
  copyDiagnostics,
  showErrorReport,
  log,
}) {
  // The Settings window (docs/platform/01 section 11.1, app/main/settings-window.js, v0.3 V5): a host page (the second
  // Vite entry, `settings.html`) with a bridge of its own. It opens on demand and is destroyed when it closes. A change
  // applies at once; the tray and the macOS menu show the same state, and the window is told when they change it.
  const SETTINGS_WIDTH = 700;
  const SETTINGS_HEIGHT = 620;
  let settingsWindow = null;
  let settingsEscapeIsMine = false;
  const fromSettings = (event) =>
    Boolean(settingsWindow) &&
    !settingsWindow.isDestroyed() &&
    event.sender === settingsWindow.webContents;

  const dataFolderText = () =>
    displayPath(path.join(dir, 'records'), {
      platform: process.platform,
      home: os.homedir(),
      appData: app.getPath('appData'),
    });

  function settingsState() {
    const settings = readSettings();
    const scene = chosenScene();
    return settingsView({
      scene: sceneView(
        manifestOf(scene)?.name,
        sceneOptions.describe(scene),
        sceneOptions.values(scene),
      ),
      network: networkView(settingsStore.get(), {
        ...weather.inputs(),
        shows: hasWeatherGrant(manifestOf(scene)),
      }),
      world: worldView(settingsStore.get().world, { shows: hasWeatherGrant(manifestOf(scene)) }),
      market: market.settingsView(scene),
      mode: getController()?.getMode(),
      alwaysOnTop: settings.alwaysOnTop,
      launchAtLogin: changes.launchAtLogin(),
      canLaunchAtLogin: changes.canLaunchAtLogin(),
      sound: settings.sound,
      updateCheck: settings.updateCheck,
      placeLabelAlways: settings.placeLabelAlways,
      placeLabelShows: hasPlaceGrant(manifestOf(scene)),
      whenCovered: settings.whenCovered,
      version: app.getVersion(),
      updateVersion: updates.available(),
      dataFolder: dataFolderText(),
    });
  }
  /** Tells an open Settings window that something changed outside it (the tray, the system, the mode). */
  function pushSettingsState() {
    if (!settingsWindow || settingsWindow.isDestroyed()) return;
    settingsWindow.webContents.send('settings-window:changed', settingsState());
  }

  async function showSettings() {
    const { win, isNew } = hostWindows.open('settings', makeSettingsWindow, {
      escapeCloses: () => !settingsEscapeIsMine,
    });
    if (!isNew) return;
    settingsWindow = win;
    settingsEscapeIsMine = false;
    win.once('closed', () => {
      if (settingsWindow === win) settingsWindow = null;
      settingsEscapeIsMine = false;
    });
    // The system's login item can be changed outside the app: the state is read again when the window gets the focus.
    win.on('focus', pushSettingsState);
    await loadHostPage(win, 'settings.html', {}, 'settings window');
  }

  /** Loads one of the built host pages with the theme, and presents it once it is there; a page that does not load closes. */
  async function loadHostPage(win, file, extra, label) {
    win.webContents.once('did-finish-load', () => hostWindows.present(win));
    const query = { theme: nativeTheme.shouldUseDarkColors ? 'dark' : 'light', ...extra };
    try {
      if (devUrl) {
        const url = new URL(file, devUrl);
        for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
        await win.loadURL(url.href);
      } else await win.loadFile(path.join(root, 'dist', 'renderer', file), { query });
    } catch (error) {
      log(`${label}: the page did not load (${error?.message ?? error})`);
      if (!win.isDestroyed()) win.close();
    }
  }

  const makeSettingsWindow = () =>
    makeHostWindow({
      title: 'Settings',
      width: SETTINGS_WIDTH,
      height: settingsHeight(SETTINGS_HEIGHT, screen.getPrimaryDisplay().workAreaSize.height),
      webPreferences: {
        spellcheck: false,
        preload: path.join(import.meta.dirname, 'preload-settings.cjs'),
      },
    });

  // The calls of the Settings window; who may call them is in app/main/ipc-channels.js (a refused call answers null).
  let settingsCheck = null;
  const settingsCalls = {
    'settings-window:state': () => settingsState(),
    'settings-window:set': (_event, key, value) => {
      const setWorld = (patch) => void weather.changeWorld(patch); // saved before it returns, so the answer shows it
      applySetting(key, value, {
        setSetting: changes.setSetting,
        setWhenCovered: changes.setWhenCovered,
        setWeatherConsent: weather.switchLiveWeather,
        setWorld,
      });
      return settingsState();
    },
    // One option of the running scene, and "Reset to defaults": `changeSceneOption` checks the value against the manifest
    // (a value that does not fit, or an option the scene does not declare, changes nothing) and the answer is the state as it is.
    'settings-window:scene-option': async (_event, id, value) => {
      if (typeof id === 'string') await changes.changeSceneOption(id, value);
      return settingsState();
    },
    'settings-window:scene-reset': async () => {
      await changes.resetSceneOptions();
      return settingsState();
    },
    // One "Check now" at a time: a second request while one is out gets the answer of the first (the page draws its button
    // disabled too, but the main process does not rely on that).
    'settings-window:check': async () => {
      settingsCheck ??= updates.checkNow().finally(() => {
        settingsCheck = null;
      });
      const result = await settingsCheck;
      pushSettingsState();
      return checkAnswer(result, app.getVersion());
    },
    'settings-window:download': () => openDownloadPage(),
    // The market board's key and holdings (market/wiring.js).
    ...market.handlers,
    // The city box and the guess of the city (weather/wiring.js).
    ...weather.handlers,
    // The credit link of the weather data (CC BY 4.0 asks for a link): one fixed address, never one the page names.
    'settings-window:open-meteo': () => void openExternalUrl(openMeteoPage),
    'settings-window:diagnostics': async () => {
      await copyDiagnostics();
      return true;
    },
    'settings-window:report': () => showErrorReport(),
    'settings-window:close': () => settingsWindow.close(),
    // While a town of the city list has the focus the page takes the Escape key (back to the box): it only decides whether the
    // next Escape closes the window, nothing else.
    'settings-window:escape-mine': (_event, yes) => {
      settingsEscapeIsMine = yes;
    },
  };

  return { fromSettings, settingsState, pushSettingsState, showSettings, settingsCalls };
}
