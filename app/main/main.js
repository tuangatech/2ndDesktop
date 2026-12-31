import {
  BrowserWindow,
  Menu,
  app,
  clipboard,
  ipcMain,
  nativeImage,
  protocol,
  nativeTheme,
  net,
  powerMonitor,
  safeStorage,
  screen,
  session,
  shell,
} from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { aboutHtml, aboutStaysOnTop } from './about.js';
import { NEW_ISSUE_URL, SUPPORT_ADDRESS, buildReport, issueUrl } from './error-report.js';
import { errorReportHtml } from './error-report-page.js';
import {
  applySetting,
  checkAnswer,
  sceneView,
  settingsHeight,
  settingsView,
} from './settings-window.js';
import { shouldPauseWhenCovered } from './cover-policy.js';
import { createDesktopController } from './desktop.js';
import { createHostWindow, createHostWindows } from './host-windows.js';
import { devSwitchesAllowed, removeDevSwitches } from './dev-switches.js';
import {
  buildText,
  describeGpuDevice,
  displayPath,
  sanitize,
  shortenPaths,
  tailLines,
} from './diagnostics.js';
import { buildAppMenuTemplate, buildTrayTemplate, sanitizeSceneMenu } from './menu.js';
import { createCrashRestart, RESTARTED_ARG, restartCommandLine } from './crash-restart.js';
import { FALLBACK_NOTE, chooseStartMode, settingsForMode, settingsOnQuit } from './display-mode.js';
import { createLogFile, ignoreConsoleErrors } from './log-file.js';
import { registerChannels } from './ipc-channels.js';
import { createSoundGate } from './sound-gate.js';
import { createDoubleClick } from './double-click.js';
import { isFirstRun } from './first-run.js';
import { createMouseReader } from './desktop-win.js';
import { createPageRecovery } from './page-recovery.js';
import { createPageWatch } from './page-watch.js';
import { createFrameWatch } from './frame-watch.js';
import { createPageGc } from './page-gc.js';
import { restrictedFetch } from './restricted-session.js';
import { menuIcons } from './menu-icons.js';
import { wirePowerPause } from './power-pause.js';
import { createSettingsStore } from './settings.js';
import { createSceneBinding } from './scene-binding.js';
import { createJoinedRunner } from './joined-runner.js';
import { createSceneOptionState } from './scene-options.js';
import { createMarketConnector } from './market/connector.js';
import { hasQuotesGrant, maySeeHoldings } from './market/grant.js';
import { createMarketSettings } from './market/settings.js';
import { createMarketFilter } from './market/url.js';
import { createWeatherCache } from './weather/cache.js';
import { createWeatherConnector } from './weather/connector.js';
import { createWeatherFilter } from './weather/url.js';
import { createCitySearch } from './weather/geocode.js';
import { createIpGuess } from './weather/ip-guess.js';
import { placeOf } from './weather/default-place.js';
import { hasPlaceGrant, hasWeatherGrant } from './weather/grant.js';
import {
  clockZone,
  networkView,
  shownWeather,
  weatherAllowed,
  weatherState,
} from './weather/allowance.js';
import { NOTICE_MS, createPlaceNotice, msToNextMinute } from './place-notice.js';
import { isSimulated, NEW_INSTALL_WORLD, pageWorld, worldView } from './world-choice.js';
import { chooseActiveScene, listedScenes, readSceneManifests } from './scene-registry.js';
import { SAVE_TIMEOUT_MS, createSceneSwitcher } from './scene-switch.js';
import { createRecordStore, readJson } from './store.js';
import { createTray } from './tray.js';
import {
  DOWNLOAD_PAGE,
  checkForUpdate,
  createUpdateChecker,
  createUpdateState,
  feedUrl,
} from './update-check.js';
import { createPingState, createUsagePing, pingUrl, sendPing } from './usage-ping.js';
import { createUsageLog, usageLines } from './usage-log.js';
import { startSampler } from './sampler.js';
import { createRequestFilter, installSessionPolicy, refusingProxy } from './session-policy.js';
import { SCENE_SCHEME, SCENE_SCHEME_PRIVILEGES, serveScenePage } from './scene-protocol.js';
import { APP_ID, DEV_DATA_FOLDER, PRODUCT_NAME } from './product.js';

// The scheme of the scene's page has to be known before the app is ready (app/main/scene-protocol.js).
protocol.registerSchemesAsPrivileged([SCENE_SCHEME_PRIVILEGES]);

// A small log that testers can send back (Step 1 desktop attach test). It stays under 1 MB (one old file is kept) and
// every line loses the home folder and the user name when it is written (the stack of an error holds a path). It is
// defined first: the start-up code below already writes to it.
let whoAmI = null;
const logFile = createLogFile({
  file: () => path.join(app.getPath('userData'), 'desktop-spike.log'),
  clean: (text) => {
    whoAmI ??= (() => {
      try {
        return { home: os.homedir(), userName: os.userInfo().username };
      } catch {
        return { home: os.homedir() };
      }
    })();
    return sanitize(text, whoAmI);
  },
});
// Before the first line: a console that is gone must not be an error (app/main/log-file.js).
ignoreConsoleErrors();
function log(message) {
  const line = `${new Date().toISOString()} ${message}`;
  console.log(`[2nddesktop] ${line}`);
  logFile.write(line);
}

const root = path.join(import.meta.dirname, '..', '..');
// The channel ("release" or "test") comes from package.json; only development and test builds read tuning.json.
const buildInfo = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).desktop2;
  } catch {
    return { channel: 'release' };
  }
})();
const channel = buildInfo?.channel;
// An installed release ignores every development and test switch (app/main/dev-switches.js).
if (!devSwitchesAllowed({ packaged: app.isPackaged, channel })) removeDevSwitches(process.env);
const devUrl = process.env.VITE_DEV_SERVER_URL;
const isDev = Boolean(devUrl) || !app.isPackaged;

// Development runs use their own data folder, so they never touch a real save.
if (process.env.DESKTOP2_USER_DATA) {
  app.setPath('userData', process.env.DESKTOP2_USER_DATA);
} else if (isDev) {
  app.setPath('userData', path.join(app.getPath('appData'), DEV_DATA_FOLDER));
}
// A run from source (development and the tests) has its own Windows app id. With the installed app's id, Windows put the
// run's taskbar button under the installed app's shortcut and showed *its* icon, which is the icon of the version that was
// installed, not the one in this checkout. With its own id the button shows the window's icon (assets/app-icon.png).
app.setAppUserModelId(isDev ? `${APP_ID}.dev` : APP_ID);

const userData = app.getPath('userData');
// The app icon, for the window and the About box. The installed app gets its icon from the .exe and the .icns.
const appIconPath = path.join(root, 'assets', 'app-icon.png');
// One file per scene; the tank is the only scene for now.
const records = createRecordStore({
  dir: path.join(userData, 'records'),
  // The error code only: the message holds a file path of the user.
  onError: (id, error, failures) =>
    log(`record:save of ${id} failed (${error?.code ?? error?.name}), attempt ${failures}`),
});
const DEFAULT_SCENE = 'fishtank';
const settingsStore = createSettingsStore({ file: path.join(userData, 'settings.json') });
// A new install starts in a simulated world with a year in 12 hours, so the seasons are seen to change on the first day
// (DEC-230). Asked before anything is written. A test run, whose data folder is always new, only when it asks for it.
if (
  isFirstRun(userData) &&
  (process.env.DESKTOP2_TEST !== '1' || process.env.DESKTOP2_TEST_FIRST_RUN === '1')
) {
  settingsStore.setWorld(NEW_INSTALL_WORLD, Date.now());
}
// The scenes of this build, read from their manifests without loading any scene code. An installed app ships each
// scene.json but not the scenes' source (Vite has bundled it into the page), so it does not look for index.js.
const sceneList = (() => {
  const { scenes, rejected } = readSceneManifests(path.join(root, 'scenes'), {
    requireIndex: !app.isPackaged,
  });
  for (const item of rejected) log(`scene ${item.folder} is not used: ${item.problems.join('; ')}`);
  return scenes;
})();
// A development or test build may run a scene marked `dev: true` (the empty scene); an installed release never does.
const devScenes = isDev || channel === 'test';
// The main process decides which scene a page runs and assigns it before the page loads (app/main/scene-binding.js):
// the page never claims a scene, so it can only reach its own record.
const sceneOf = createSceneBinding(records.isValidId);
const chosenScene = () =>
  chooseActiveScene(settingsStore.get().activeScene, sceneList, {
    dev: devScenes,
    fallback: DEFAULT_SCENE,
  });
function readSettings() {
  return { ...settingsStore.get(), activeScene: chosenScene() };
}
// The sound rule, held by the main process (DEC-147): the scene's page is muted except just after a player action.
const soundGate = createSoundGate({ soundOn: () => readSettings().sound !== false, log });
// The options of the scenes (docs/platform/01 section 11.2): the manifests declare them, `settings.json` keeps the values
// and the main process checks every change. The page gets the full set of its own scene and never decides a value.
const sceneOptions = createSceneOptionState({
  store: settingsStore,
  declaredOf: (id) => sceneList.find((scene) => scene.id === id)?.options ?? [],
});
function readTuning() {
  if (!isDev && channel !== 'test') return null;
  const read = readJson(path.join(userData, 'tuning.json'));
  return read.status === 'ok' && read.data && typeof read.data === 'object' ? read.data : null;
}

// Attach test only: extra Chromium switches, for example DESKTOP2_CHROMIUM_FLAGS=disable-gpu-compositing.
for (const flag of (process.env.DESKTOP2_CHROMIUM_FLAGS ?? '').split(',').filter(Boolean)) {
  // `name` or `name=value` (for example force-color-profile=srgb).
  const [name, ...value] = flag.split('=');
  if (value.length) app.commandLine.appendSwitch(name, value.join('='));
  else app.commandLine.appendSwitch(name);
}

// Test runs open real windows; the sounds still run (a test can check them) but nothing reaches the speakers.
if (process.env.DESKTOP2_TEST === '1') app.commandLine.appendSwitch('mute-audio');
// A test must not meet the macOS Keychain (safeStorage, the market board's key): it asks with a dialog nobody answers.
if (process.env.DESKTOP2_TEST === '1') app.commandLine.appendSwitch('use-mock-keychain');

// Attach test only: software drawing instead of the GPU, to see whether GPU compositing is the problem.
if (process.env.DESKTOP2_NO_GPU === '1') app.disableHardwareAcceleration();

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

// The local diagnostics log: days, minutes drawn, activity, a sample a minute, errors, start times.
const who = () => ({ home: os.homedir(), userName: os.userInfo().username });
const usage = createUsageLog({
  file: path.join(app.getPath('userData'), 'diagnostics.json'),
  getMetrics: () => app.getAppMetrics(),
  getState: () => ({
    mode: controller?.getMode() ?? 'window',
    paused: controller?.isPaused() ?? false,
  }),
  cleanText: (text) => shortenPaths(sanitize(text, who())),
  onWriteError: (error, failures) =>
    log(`diagnostics.json: write failed (${error?.code ?? error?.name}), attempt ${failures}`),
});

// Why the app ended, in the log (the Explorer restart test ended it without a trace). The error text is the
// first lines of the stack only, and diagnostics sanitizes it before it is copied.
process.on('uncaughtException', (error) =>
  log(
    `uncaught exception: ${String(error?.stack ?? error)
      .split('\n')
      .slice(0, 6)
      .join(' | ')}`,
  ),
);
process.on('unhandledRejection', (reason) =>
  log(
    `unhandled rejection: ${String(reason?.stack ?? reason)
      .split('\n')
      .slice(0, 6)
      .join(' | ')}`,
  ),
);
process.on('uncaughtException', (error) =>
  usage.error(`uncaught exception: ${error?.stack ?? error}`),
);
process.on('unhandledRejection', (reason) =>
  usage.error(`unhandled rejection: ${reason?.stack ?? reason}`),
);
process.on('exit', (code) => log(`process exit, code ${code}`));
// Keeps the page of the scene alive (killed renderer, hung page; app/main/page-watch.js, DEC-74). Made below.
let pageWatch = null;
let frameWatch = null;
const pageGc = createPageGc({ log: (line) => log(line) });
app.on('render-process-gone', (_event, contents, details) => {
  log(`renderer process gone: ${details.reason}, exit code ${details.exitCode}`);
  if (pageWatch && contents === controller?.getWindow()?.webContents) pageWatch.gone(details);
});
app.on('child-process-gone', (_event, details) =>
  log(`${details.type} process gone: ${details.reason}, exit code ${details.exitCode}`),
);

async function loadRenderer(win, mode, extra = {}) {
  // Before the page exists, so that no record call of this page can come first.
  sceneOf.assign(win.webContents, chosenScene());
  // Muted before the page exists too: the scene sounds only just after a player action (app/main/sound-gate.js).
  soundGate.attach(win.webContents);
  frameWatch?.loaded(); // the first seconds of a page (its shaders and pictures) are not counted
  if (process.env.DESKTOP2_DEBUG === '1') {
    win.webContents.on('console-message', (event) => log('renderer console: ' + event.message));
  }
  // Test and screenshot runs can draw the desktop scene in an ordinary window (DESKTOP2_TEST=1 only).
  const testMode = process.env.DESKTOP2_TEST === '1' ? process.env.DESKTOP2_TEST_RENDER_MODE : null;
  const query = { mode: testMode || mode, ...extra, gen: sceneOf.generationOf(win.webContents) };
  if (process.env.DESKTOP2_DEBUG === '1') query.debug = '1';
  if (process.env.DESKTOP2_DEV === '1') query.dev = '1';
  // Development switches for the scene, a JSON object (app/page/sceneOptions.js).
  if (process.env.DESKTOP2_SCENE_OPTIONS) query.options = process.env.DESKTOP2_SCENE_OPTIONS;
  if (devUrl) {
    await win.loadURL(`${devUrl}?${new URLSearchParams(query)}`);
  } else {
    // The page of the scene is served from its own origin (app/main/scene-protocol.js, DEC-168): scene://<id>/.
    await win.loadURL(
      `${SCENE_SCHEME}://${sceneOf.get(win.webContents) ?? chosenScene()}/index.html?${new URLSearchParams(query)}`,
    );
  }
  pageGc.loaded(win.webContents); // the garbage of the scene's start, a few seconds from now (DEC-176)
}

// Windows starts the tank again after a crash while it is on the desktop (an Explorer restart ends the app, see
// app/main/crash-restart.js). A development run restarts with the app folder as its first argument.
const crashRestart = createCrashRestart({
  commandLine: () =>
    restartCommandLine({
      appPath: app.isPackaged ? null : app.getAppPath(),
      flags: process.argv.slice(app.isPackaged ? 1 : 2),
    }),
  log: (message) => log(message),
});

let controller = null;
let fallbackNote = null;
// False when the mode was forced by DESKTOP2_MODE: such a run must not change the player's saved choice.
let rememberMode = true;

// The tray menu is built from what the scene reports every time it opens: the main process asks the
// renderer, waits at most 300 ms, and uses the last answer if the renderer is late. The answer is cleaned before it is
// used (plain text, at most 60 characters), and only the ids of the last menu are forwarded back to the renderer.
let lastSceneMenu = null;
let sceneName = null; // from the renderer once the scene runs (scene.json name)
let allowedIds = new Set();
function requestSceneMenu() {
  const win = controller?.getWindow();
  if (!win || win.isDestroyed()) return Promise.resolve(lastSceneMenu);
  return new Promise((resolve) => {
    const done = (menu) => {
      clearTimeout(timer);
      ipcMain.removeListener('scene:menu', onMenu);
      resolve(menu);
    };
    const onMenu = (event, raw) => {
      if (event.sender !== win.webContents) return;
      lastSceneMenu = sanitizeSceneMenu(raw) ?? lastSceneMenu;
      allowedIds = new Set(
        (lastSceneMenu?.items ?? []).flatMap((item) => (item.id ? [item.id] : [])),
      );
      done(lastSceneMenu);
    };
    const timer = setTimeout(() => done(lastSceneMenu), 300);
    ipcMain.on('scene:menu', onMenu);
    win.webContents.send('scene:menu-request');
  });
}

// Desktop mode takes no clicks, so the main process reads the pointer about 10 times a second and sends it to the
// renderer. It only runs while the tank is drawn in desktop mode.
let pointerTimer = null;
let lastPointer;
function syncPointerPolling() {
  const wanted = controller && controller.getMode() === 'desktop' && !controller.isPaused();
  syncClickPolling(wanted);
  if (!wanted) {
    clearInterval(pointerTimer);
    pointerTimer = null;
    lastPointer = undefined;
    return;
  }
  lastPointer = undefined; // a new window knows nothing yet
  if (pointerTimer) return;
  pointerTimer = setInterval(() => {
    const win = controller?.getWindow();
    if (!win || win.isDestroyed()) return;
    const bounds = controller.getDesktopBounds();
    const cursor = screen.getCursorScreenPoint();
    const inside =
      cursor.x >= bounds.x &&
      cursor.x < bounds.x + bounds.width &&
      cursor.y >= bounds.y &&
      cursor.y < bounds.y + bounds.height;
    const point = inside ? { x: cursor.x - bounds.x, y: cursor.y - bounds.y } : null;
    if (
      point?.x === lastPointer?.x &&
      point?.y === lastPointer?.y &&
      Boolean(point) === Boolean(lastPointer)
    ) {
      return;
    }
    lastPointer = point;
    win.webContents.send('pointer:pos', point);
  }, 100);
}

// A double click on the bare desktop drops food or hay where it was made (DEC-188, Windows only). The button is read
// about 50 times a second while the scene is drawn in desktop mode; the desktop gets the click as always.
let clickTimer = null;
function syncClickPolling(wanted) {
  if (!wanted || process.platform !== 'win32') {
    clearInterval(clickTimer);
    clickTimer = null;
    return;
  }
  if (clickTimer) return;
  const mouse = createMouseReader();
  const clicks = createDoubleClick({ maxMs: mouse.doubleClickMs });
  clickTimer = setInterval(() => {
    const cursor = screen.getCursorScreenPoint();
    const bounds = controller.getDesktopBounds();
    const point = { x: cursor.x - bounds.x, y: cursor.y - bounds.y };
    const inside =
      point.x >= 0 && point.x < bounds.width && point.y >= 0 && point.y < bounds.height;
    const twice = clicks.read({
      ...mouse.button(),
      x: cursor.x,
      y: cursor.y,
      at: Date.now(),
      bare: () => inside && mouse.overDesktop(),
    });
    if (!twice) return;
    // A moment for Explorer to take the click: an icon that was double clicked is then selected.
    setTimeout(() => {
      const win = controller?.getWindow();
      if (!win || win.isDestroyed() || mouse.iconSelected()) return;
      usage.activity(); // a player action, like a tray item
      soundGate.opened('double click');
      win.webContents.send('pointer:drop', point);
    }, 200);
  }, 20);
}

// Launch at login: the real state comes from the operating system, never from a stored copy, and only an
// installed app registers itself (a development run would register `electron`). The `--login` argument tells the
// next start that it was opened at login, so it shows its window without taking focus.
const LOGIN_ARGS = ['--login'];
const canLaunchAtLogin = () => app.isPackaged;
function launchAtLogin() {
  if (!canLaunchAtLogin()) return false;
  try {
    return app.getLoginItemSettings({ args: LOGIN_ARGS }).openAtLogin;
  } catch {
    return false;
  }
}
function startedAtLogin() {
  if (process.argv.includes('--login') || process.argv.includes(RESTARTED_ARG)) return true;
  try {
    return app.getLoginItemSettings().wasOpenedAtLogin === true;
  } catch {
    return false;
  }
}

// A setting changed in a menu: save it, apply it, and tell the renderer (the sound flag lives there).
function setSetting(key, value) {
  if (key === 'launchAtLogin') {
    if (canLaunchAtLogin())
      app.setLoginItemSettings({ openAtLogin: Boolean(value), args: LOGIN_ARGS });
    pushSettingsState();
    return;
  }
  if (!settingsStore.set(key, value)) return;
  if (key === 'alwaysOnTop') controller?.applyAlwaysOnTop();
  if (key === 'updateCheck') updates.start(); // starts or stops the daily check
  if (key === 'placeLabelAlways') armPlaceLabelClock();
  if (key === 'sound') soundGate.settingChanged(); // Sound off mutes the scene at once, in the main process too
  pushSettingsToPage();
  refreshAppMenu();
}

// What the page needs of the settings: the sound switch and the full set of options of its own scene. Sent when one of
// them changes; the page compares the options with what it had and tells the scene (`onOption`).
function pageSettings() {
  return {
    sound: readSettings().sound,
    options: sceneOptions.values(chosenScene(), { live: true }),
    placeNotice: placeNoticeNow(),
  };
}
function pushSettingsToPage() {
  controller?.getWindow()?.webContents.send('settings:changed', pageSettings());
}

// A change of one option of the running scene, asked by the Settings window (V6, the section "This scene") or a test:
// checked against the manifest, saved, and sent to the page. An option that `applies` on
// "reload" saves the scene's record first and loads the page again.
async function changeSceneOption(id, value) {
  const scene = chosenScene();
  const result = sceneOptions.set(scene, id, value);
  if (!result.ok) return false;
  if (result.changed) await applyOptionChange(result.applies === 'reload');
  return true;
}
// "Reset to defaults" of the running scene.
async function resetSceneOptions() {
  const result = sceneOptions.reset(chosenScene());
  if (!result.ok) return false;
  if (result.changed.length > 0) await applyOptionChange(result.reload);
  return true;
}
// The page is told of what changed (the options that apply on "reload" are not in what it is told), and a change that
// needs a reload loads the page again, once: changes that come close together are one reload. While a scene switch is under
// way the value is only saved, and the scene reads it when the page loads (the switch loads it).
const requestReload = createJoinedRunner(async () => {
  await askPageToSave();
  records.flushAll();
  await reloadPage({ keepPicture: true });
});
async function applyOptionChange(reload) {
  pushSettingsToPage();
  if (!reload || switcher.isBusy() || controller?.isSwitching()) return;
  try {
    await requestReload();
  } catch (error) {
    // The value is saved and the scene reads it at the next load; a failed load does not stop the next change's reload.
    log(`reload after an option change failed (${error?.code ?? error?.name ?? 'error'})`);
  }
}

// "When the desktop is covered" (docs/platform/01 section 7.1): saved, then applied to a desktop that is covered now.
function setWhenCovered(word) {
  if (!settingsStore.setChoices({ whenCovered: word })) return;
  log(`when the desktop is covered: ${word}`);
  controller?.reevaluateCover();
  refreshAppMenu();
}

// True on battery power, false on AC; null when it cannot be read ("Pause on battery only" then pauses).
function onBatteryPower() {
  try {
    return powerMonitor.isOnBatteryPower();
  } catch {
    return null;
  }
}

/** The graphics card(s), for example `NVIDIA (vendor 0x10de) device 0x2684 (active)`, or `unknown`. */
async function describeGpu() {
  try {
    const info = await app.getGPUInfo('basic');
    const devices = (info.gpuDevice ?? []).map(describeGpuDevice);
    return devices.length ? devices.join('; ') : 'unknown';
  } catch {
    return 'unknown';
  }
}

// "Copy diagnostics" (Settings, About): the text goes to the clipboard.
/** The facts about this build that a diagnostics text and an error report both start with. */
const appInfo = () => ({
  version: app.getVersion(),
  platform: process.platform,
  arch: process.arch,
  electron: process.versions.electron,
  chrome: process.versions.chrome,
});
async function copyDiagnostics() {
  let logLines = [];
  try {
    logLines = tailLines(fs.readFileSync(path.join(userData, 'desktop-spike.log'), 'utf8'), 80);
  } catch {
    // No log yet.
  }
  const display = screen.getPrimaryDisplay();
  const settings = readSettings();
  const sceneMenu = await requestSceneMenu();
  const bounds = controller?.getWindow()?.getBounds();
  const text = buildText(
    {
      appInfo: appInfo(),
      mode: controller?.getMode(),
      display: {
        width: display.size.width,
        height: display.size.height,
        scale: display.scaleFactor,
      },
      displays: screen.getAllDisplays().map((d) => ({
        width: d.size.width,
        height: d.size.height,
        scale: d.scaleFactor,
        primary: d.id === display.id,
      })),
      gpu: await describeGpu(),
      windowSize: controller?.getMode() === 'window' && bounds ? bounds : null,
      sceneLine: sceneMenu?.diagnostics,
      tuningKeys: Object.keys(readTuning() ?? {}),
      settings,
      usage: usageLines(usage.get()),
      logLines,
    },
    who(),
  );
  clipboard.writeText(text);
}

// Every host window (About, Settings and the error report)
// opens and closes through this one helper (app/main/host-windows.js). On a Mac in desktop mode there is no Dock icon,
// so a window opened from the tray does not take the keyboard unless the app is raised first, and closing it leaves no
// app active: the app is hidden then, so that the program the player was in is the front one again. `app.hide()` hides
// the scene's desktop window too, so it is shown again at once (without taking the focus), and the Dock icon the
// raising may have brought back is put away again.
// Test runs on the owner's own machine (DESKTOP2_TEST=1 and DESKTOP2_TEST_QUIET=1): every window is shown without the focus, so a
// full run does not take the keyboard from the owner's work. The e2e helper sets it unless it runs on CI, where the real focus
// path stays tested. Never set for a player.
const quietTestRun = process.env.DESKTOP2_TEST === '1' && process.env.DESKTOP2_TEST_QUIET === '1';
const hostWindows = createHostWindows({
  platform: process.platform,
  mode: () => controller?.getMode(),
  raiseApp: () => app.focus({ steal: true }),
  giveBackFront: () => {
    app.hide();
    const scene = controller?.getWindow();
    if (scene && !scene.isDestroyed()) scene.showInactive();
    controller?.hideDock();
  },
  log,
  quiet: quietTestRun,
});

// The update check (app/main/update-check.js, docs/platform/03 section 3.5): the one address is a constant there. The
// variable below is for a run from source and the test build only (an installed release removes every DESKTOP2_ one).
// The request goes through a session of its own (in memory, no cookies kept) that lets this one address through and
// nothing else, so it needs no hole in the page's request filter.
const updateFeed = process.env.DESKTOP2_UPDATE_URL || feedUrl(process.platform);
const updateFetch = restrictedFetch({
  fromPartition: (name) => session.fromPartition(name),
  partition: 'update-check',
  // The headers are the app's name and version and a fixed language, the same for every player (docs/platform/02 6.5).
  userAgent: `${PRODUCT_NAME}/${app.getVersion()}`,
  allow: (url) => url === updateFeed,
});
const updates = createUpdateChecker({
  check: () => checkForUpdate({ fetch: updateFetch, url: updateFeed, current: app.getVersion() }),
  current: app.getVersion(),
  enabled: () => readSettings().updateCheck,
  // Only an installed app makes the daily request by itself (a test run points it at a local server).
  canRun: () => app.isPackaged || Boolean(process.env.DESKTOP2_UPDATE_URL),
  state: createUpdateState({ file: path.join(userData, 'update.json') }),
  onChange: () => refreshAppMenu(),
  log,
  firstDelayMs: Number(process.env.DESKTOP2_UPDATE_DELAY_MS) || undefined,
});
const openDownloadPage = () => void shell.openExternal(DOWNLOAD_PAGE);

// The daily usage ping (app/main/usage-ping.js, docs/platform/07): no setting turns it off (DEC-185). Only an installed
// release sends to the server; see `pingUrl` for runs from source and the test build. A session of its own, like the
// update check's, lets this one address through, with a generic user agent and no cookies.
const pingAddress = pingUrl({
  isPackaged: app.isPackaged,
  channel,
  ping: buildInfo?.ping,
  env: process.env,
});
const pingFetch = restrictedFetch({
  fromPartition: (name) => session.fromPartition(name),
  partition: 'usage-ping',
  userAgent: PRODUCT_NAME,
  allow: (url) => url === pingAddress,
});
const usagePing = pingAddress
  ? createUsagePing({
      send: (body) => sendPing({ fetch: pingFetch, url: pingAddress, body }),
      state: createPingState({ file: path.join(userData, 'ping.json') }),
      describe: () => ({ scene: chosenScene(), mode: controller?.getMode() }),
      version: app.getVersion(),
      platform: process.platform,
      log,
      firstDelayMs: Number(process.env.DESKTOP2_PING_DELAY_MS) || undefined,
    })
  : null;
const OPEN_METEO_PAGE = 'https://open-meteo.com/';

// Wide enough that no paragraph ends with a single word on a line of its own (at 520 the Mac font left "app." alone).
const ABOUT_WIDTH = 560;

// One About window at a time (a second request brings it forward: `hostWindows.open`). Its page is built by about.js.
function showAbout() {
  const { win, isNew } = hostWindows.open('about', makeAboutWindow, { escapeCloses: true });
  if (!isNew) return;
  const icon = nativeImage.createFromPath(appIconPath);
  const dark = nativeTheme.shouldUseDarkColors;
  // For the player: what this is, the licenses, where the save is. How the menus work is in the first-launch hint.
  const paragraphs = [
    'Your desktop, alive, and quiet about it.',
    '2ndDesktop shows one living scene behind your icons or in a small window, and rests when the desktop is covered. No account, no ads.',
    'Open source (MIT license). The font is Nunito (SIL Open Font License). The art is original, drawn with an AI tool, and the sounds are made for this app.',
    'Weather data by Open-Meteo.com (open-meteo.com, CC BY 4.0), interpolated by 2ndDesktop. Only with live weather on: your place, rounded to about 11 km, is sent to Open-Meteo once an hour, and it sees your IP address. The city search sends what you type to Open-Meteo; its place names are from GeoNames (geonames.org, CC BY 4.0).',
    'Once a day it asks this project’s download page (GitHub Pages) whether a newer version exists. That request shows your IP address and carries the usual headers of a web request (this app’s name and version among them), and nothing else. “Tell me about updates” in Settings turns it off.',
    'Once a day an installed app also sends a count to this project’s server: the scene in use, the app version, the system, desktop or window, and a random number that changes each month. The server notes the country from your IP address and does not keep the address. It cannot be turned off.',
    `Your saved progress stays on this computer, in: ${displayPath(path.join(userData, 'records'), {
      platform: process.platform,
      home: os.homedir(),
      appData: app.getPath('appData'),
    })}`,
  ];
  // The window is as high as the text: measured once the page is drawn, then shown.
  win.webContents.once('did-finish-load', async () => {
    try {
      const height = await win.webContents.executeJavaScript('document.body.scrollHeight');
      if (!win.isDestroyed()) win.setContentSize(ABOUT_WIDTH, Math.ceil(height));
    } catch {
      // Keep the default height.
    }
    hostWindows.present(win);
  });
  const html = aboutHtml({
    name: PRODUCT_NAME,
    version: app.getVersion(),
    iconUrl: icon.resize({ width: 128 }).toDataURL(),
    paragraphs,
    dark,
  });
  win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}

/** A host window (host-windows.js) with the app's icon and the system's theme, on top when another window of ours is. */
function makeHostWindow(options) {
  return createHostWindow(BrowserWindow, {
    icon: nativeImage.createFromPath(appIconPath),
    dark: nativeTheme.shouldUseDarkColors,
    // Above a tank window that is always on top, which would otherwise cover it (same level as the tank on a Mac).
    alwaysOnTop: aboutStaysOnTop(BrowserWindow.getAllWindows()),
    ...options,
  });
}

const makeAboutWindow = () =>
  makeHostWindow({ title: `About ${PRODUCT_NAME}`, width: ABOUT_WIDTH, height: 360 });

// "Send error report..." (docs/platform/02 section 12.1, app/main/error-report.js): a window that shows the exact text,
// and the player decides: "Open GitHub issue" (the short facts go in the address, the whole report to the clipboard),
// "Copy report", or Cancel. The app makes no network call itself; only the player's browser does. The log is read when
// the window opens, and the text is built again here, in the main process, from what the page sends (the box's text).
const REPORT_WIDTH = 640;
const REPORT_HEIGHT = 680;
let reportLogLines = [];
let reportWindow = null;
// Tests only (DESKTOP2_TEST=1): the addresses that were to be opened, and nothing is opened.
const openedForTest = [];
function openExternalUrl(url) {
  if (process.env.DESKTOP2_TEST === '1') {
    openedForTest.push(url);
    return Promise.resolve();
  }
  return shell.openExternal(url);
}
const reportData = (what) => ({
  appInfo: appInfo(),
  mode: controller?.getMode(),
  scene: { id: chosenScene(), name: sceneName ?? undefined },
  whatHappened: what,
  logLines: reportLogLines,
});
// Only the window of the report may ask (a scene page or an About page never has this bridge, but the check is cheap).
const fromReport = (event) => Boolean(reportWindow) && event.sender === reportWindow.webContents;

function showErrorReport() {
  const { win, isNew } = hostWindows.open('error-report', makeReportWindow);
  if (!isNew) return;
  reportWindow = win;
  win.once('closed', () => {
    if (reportWindow === win) reportWindow = null;
  });
  try {
    reportLogLines = tailLines(
      fs.readFileSync(path.join(userData, 'desktop-spike.log'), 'utf8'),
      200,
    );
  } catch {
    reportLogLines = []; // No log yet.
  }
  win.webContents.once('did-finish-load', () => hostWindows.present(win));
  const html = errorReportHtml({
    name: PRODUCT_NAME,
    supportAddress: SUPPORT_ADDRESS,
    dark: nativeTheme.shouldUseDarkColors,
  });
  win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}

const makeReportWindow = () =>
  makeHostWindow({
    title: 'Send error report',
    width: REPORT_WIDTH,
    height: REPORT_HEIGHT,
    resizable: true, // the report is a text box the player may want larger
    webPreferences: { preload: path.join(import.meta.dirname, 'preload-report.cjs') },
  });

// The calls of the report window; who may call them, and what they answer when refused, is in app/main/ipc-channels.js.
const reportCalls = {
  'report:build': (_event, what) => buildReport(reportData(what), who()).text,
  'report:copy': (_event, what) => {
    clipboard.writeText(buildReport(reportData(what), who()).text);
    return true;
  },
  'report:issue': async (_event, what) => {
    const { text, facts } = buildReport(reportData(what), who());
    const url = issueUrl(facts, what, who());
    if (!url.startsWith(`${NEW_ISSUE_URL}?`)) return false;
    clipboard.writeText(text);
    try {
      await openExternalUrl(url);
      return true;
    } catch (error) {
      log(`error report: the browser did not open (${error?.message ?? error})`);
      return false;
    }
  },
  'report:copy-address': () => {
    if (!SUPPORT_ADDRESS) return false;
    clipboard.writeText(SUPPORT_ADDRESS);
    return true;
  },
  'report:cancel': () => {
    if (!reportWindow.isDestroyed()) reportWindow.close();
  },
};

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
  displayPath(path.join(userData, 'records'), {
    platform: process.platform,
    home: os.homedir(),
    appData: app.getPath('appData'),
  });

// The weather connector (v0.3, V7c; docs/platform/02 section 11). It asks the provider only while the active scene declares
// `weather@1` and a coarse place in its manifest, the player allowed it ("Use live weather", DEC-107:
// app/main/weather/allowance.js) and there is a place. A real run asks for nothing until the player has said yes. A development
// or test run can point it at a stub server with DESKTOP2_WEATHER_URL (an installed release removes that variable, dev-switches.js),
// which counts as the consent for that run (not against a saved no). The place is the saved city, or the default one.
const weatherStub = process.env.DESKTOP2_WEATHER_URL || null;
const manifestOf = (id) => sceneList.find((item) => item.id === id);
// Its own session (in memory; a request sends and keeps no cookies), as for the update check: the page's filter refuses every address on the network,
// and this session lets the forecast and the city search of the provider through and nothing else. The user agent is the same for every player.
const weatherFetch = restrictedFetch({
  fromPartition: (name) => session.fromPartition(name),
  partition: 'weather',
  userAgent: `${PRODUCT_NAME}/${app.getVersion()}`,
  allow: createWeatherFilter(weatherStub),
  // No cookies sent or kept, no redirect followed, nothing cached: the same rules as the update check.
  fixed: { redirect: 'error', cache: 'no-store', credentials: 'omit' },
});
// Electron's own fetch (of the session above): the system's proxy settings and trusted certificates (the Mac's `Re W-91`).
const providerFetch = (url, init) =>
  weatherFetch(
    weatherStub ? url.replace(/^https:\/\/[^/]+/, weatherStub.replace(/\/$/, '')) : url,
    init,
  );
const weatherIsAllowed = () => weatherAllowed(settingsStore.get(), { stub: weatherStub !== null });
const clockZoneFor = (id) =>
  clockZone(settingsStore.get(), {
    stub: weatherStub !== null,
    granted: hasWeatherGrant(manifestOf(id)),
  });
// The zone the page was last given (DEC-105): when a setting changes it, the page is loaded again.
let zoneOfPage = null;
/** What the page of the window is given: `{ rows, log }` (the live table and the log of the snow), or null (simulated, or no grant). */
const weatherTableFor = (webContents) => {
  const id = (webContents && sceneOf.get(webContents)) ?? chosenScene();
  if (!hasWeatherGrant(manifestOf(id))) return null;
  const rows = weather.rows();
  const log = weather.snowLog();
  return rows || log ? { rows, log } : null;
};
const weather = createWeatherConnector({
  cache: createWeatherCache({
    dir: userData,
    onError: (error) => log(`weather cache: write failed (${error?.code ?? error?.name})`),
  }),
  fetch: providerFetch,
  isOnline: () => net.isOnline(),
  getContext: () => ({
    active: hasWeatherGrant(manifestOf(chosenScene())),
    allowed: weatherIsAllowed(),
    place: placeOf(settingsStore.get()),
  }),
  onChange: () => {
    const win = controller?.getWindow();
    if (win && !win.isDestroyed())
      win.webContents.send('weather:table', weatherTableFor(win.webContents));
    if (placeNoticeNow()) pushSettingsToPage(); // the label gains the weather when the answer comes
    pushSettingsState(); // an open "Time and weather" says what the scene shows: the answer arrives after the click
  },
  log,
});
// The market connector (v0.5, DEC-249; scenes/market/DESIGN.md). It asks only while the active scene declares `quotes@1`, there
// is a key (saved in Settings), and the computer is neither asleep nor locked; every 3 minutes instead of 30 seconds while
// the scene is paused. A run with DESKTOP2_MARKET_URL asks a stub server instead, with a made-up key (an installed release
// removes that variable, dev-switches.js).
const marketStub = process.env.DESKTOP2_MARKET_URL || null;
const marketFetch = restrictedFetch({
  fromPartition: (name) => session.fromPartition(name),
  partition: 'market',
  userAgent: `${PRODUCT_NAME}/${app.getVersion()}`,
  allow: createMarketFilter(marketStub),
  fixed: { redirect: 'error', cache: 'no-store', credentials: 'omit' },
});
const marketRequest = (url, init) =>
  marketFetch(
    marketStub ? url.replace(/^https:\/\/[^/]+/, marketStub.replace(/\/$/, '')) : url,
    init,
  );
const sendQuotes = () => {
  const win = controller?.getWindow();
  if (win && !win.isDestroyed()) win.webContents.send('quotes:table', quotesFor(win.webContents));
};
/** What Settings was last told of the prices: the symbols the provider does not know, and how the key is doing. */
let marketTold = JSON.stringify([[], {}]);
const marketSettings = createMarketSettings({
  dir: userData,
  safeStorage,
  fetch: marketRequest,
  stub: marketStub !== null,
  onSymbols: ({ newKey = false } = {}) => {
    market.reload({ keepTable: !newKey });
    sendQuotes(); // also with no table yet: the board learns of a saved or removed key
  },
  onHoldings: sendQuotes,
  log,
});
const marketPace = () => {
  if (!hasQuotesGrant(manifestOf(chosenScene()))) return 'stop';
  if (controller?.hasPauseReason('locked') || controller?.hasPauseReason('asleep')) return 'stop';
  return controller?.isPaused() ? 'slow' : 'normal';
};
/**
 * What the board is given: `{ keySaved, keyUnreadable, quotes, holdings, references }` (`quotes` null: nothing fetched).
 * Null for any other page: the bundled board alone gets `quotes@1` (grant.js).
 */
const quotesFor = (webContents) => {
  const id = (webContents && sceneOf.get(webContents)) ?? chosenScene();
  if (!hasQuotesGrant(manifestOf(id)) || !maySeeHoldings(id)) return null;
  return { ...marketSettings.keyState(), quotes: market.quotes(), ...marketSettings.board() };
};
const market = createMarketConnector({
  fetch: marketRequest,
  isOnline: () => net.isOnline(),
  getContext: () => {
    const pace = marketPace();
    // The key is read only when it is about to be used: on a Mac that may ask for the Keychain.
    const key = pace === 'stop' ? null : marketSettings.key();
    return { pace, key, symbols: marketSettings.symbols() };
  },
  onChange: () => {
    sendQuotes();
    // The time it shows changes at most once a minute, so an open window is not drawn again with every answer.
    const told = JSON.stringify([market.unknown(), market.health()]);
    if (told !== marketTold) {
      marketTold = told;
      pushSettingsState();
    }
  },
  log,
});
// What the city box of "Time and weather" may send before the player has said yes (DEC-110): the letters typed there go to the
// provider's search, and the one guess of the city from the IP address goes to the two IP services. Nothing in a simulated
// world, and nothing in a test run that has no stub server (a test never reaches a real service).
const cityLookupAllowed = () =>
  !isSimulated(settingsStore.get()) && (weatherStub !== null || process.env.DESKTOP2_TEST !== '1');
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
/** Remembers the scene (settings.json); the connectors look again, since a scene that reads them may be the active one now. */
const activateScene = (id) => {
  const done = settingsStore.setActiveScene(id);
  weather.poke();
  market.poke();
  return done;
};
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
  const rows = weather.rows();
  const live =
    hasWeatherGrant(manifestOf(chosenScene())) &&
    weatherState(settings, { stub: weatherStub !== null, live: rows !== null }) === 'live';
  return placeNotice.get(settings, {
    rows,
    live,
    locale: app.getLocale(),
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
  if (placeNotice.show(settingsStore.get(), { locale: app.getLocale() })) pushSettingsToPage();
}
/** What decides the words about the weather of a scene: the table. */
const weatherInputs = () => ({
  stub: weatherStub !== null,
  live: weather.rows() !== null,
  locale: app.getLocale(),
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
  weather.poke(); // asks at once when it was allowed, and gives the world its simulated weather when it was not
  if (clockZoneFor(chosenScene()) !== zoneOfPage) void applyOptionChange(true);
  refreshAppMenu();
}
function settingsState() {
  const settings = readSettings();
  const scene = chosenScene();
  return settingsView({
    scene: sceneView(
      sceneList.find((item) => item.id === scene)?.name,
      sceneOptions.describe(scene),
      sceneOptions.values(scene),
    ),
    network: networkView(settingsStore.get(), {
      ...weatherInputs(),
      shows: hasWeatherGrant(manifestOf(scene)),
    }),
    world: worldView(settingsStore.get().world, { shows: hasWeatherGrant(manifestOf(scene)) }),
    market: hasQuotesGrant(manifestOf(scene))
      ? marketSettings.view(market.unknown(), market.health())
      : null,
    mode: controller?.getMode(),
    alwaysOnTop: settings.alwaysOnTop,
    launchAtLogin: launchAtLogin(),
    canLaunchAtLogin: canLaunchAtLogin(),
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
    const setWorld = (patch) => void changeWorld(patch); // saved before it returns, so the answer shows it
    applySetting(key, value, {
      setSetting,
      setWhenCovered,
      setWeatherConsent: switchLiveWeather,
      setWorld,
    });
    return settingsState();
  },
  // One option of the running scene, and "Reset to defaults": `changeSceneOption` checks the value against the manifest
  // (a value that does not fit, or an option the scene does not declare, changes nothing) and the answer is the state as it is.
  'settings-window:scene-option': async (_event, id, value) => {
    if (typeof id === 'string') await changeSceneOption(id, value);
    return settingsState();
  },
  'settings-window:scene-reset': async () => {
    await resetSceneOptions();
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
  // The market board's key and holdings (market/settings.js): the answer says what was done, with the state as it is now.
  'settings-window:market-key': async (_event, id, secret) => {
    const result = await marketSettings.saveKey(id, secret);
    return { ...result, state: settingsState() };
  },
  'settings-window:market-key-remove': () => {
    const result = marketSettings.removeKey();
    return { ...result, state: settingsState() };
  },
  'settings-window:market-change': (_event, change) => {
    const result = marketSettings.change(change);
    return { ...result, state: settingsState() };
  },
  // The city box: a search, the choice of one of its results (by number: the page never writes a place of its own), and
  // going back to the default place.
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
  // The credit link of the weather data (CC BY 4.0 asks for a link): one fixed address, never one the page names.
  'settings-window:open-meteo': () => void openExternalUrl(OPEN_METEO_PAGE),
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

// The scene switch (docs/platform/01 section 4): the old page saves, main writes the records, the choice goes to
// settings.json, and the page loads again. The tray and the macOS menu call `switchScene`.
function askPageToSave() {
  const win = controller?.getWindow();
  if (!win || win.isDestroyed()) return Promise.resolve(true);
  return new Promise((resolve) => {
    const done = (answered) => {
      clearTimeout(timer);
      ipcMain.removeListener('scene:saved', onSaved);
      resolve(answered);
    };
    const onSaved = (event) => {
      if (event.sender === win.webContents) done(true);
    };
    const timer = setTimeout(() => done(false), SAVE_TIMEOUT_MS);
    ipcMain.on('scene:saved', onSaved);
    win.webContents.send('scene:save-and-close');
  });
}
/** Loads the page of the window again (a scene switch, or the recovery of a dead page). */
async function reloadPage({ keepPicture = false } = {}) {
  // What the old scene reported is not the new scene's; the new page answers the next request.
  lastSceneMenu = null;
  allowedIds = new Set();
  return (await controller?.reloadPage({ keepPicture })) ?? false;
}
const switcher = createSceneSwitcher({
  current: chosenScene,
  canChoose: (id) => listedScenes(sceneList, { dev: devScenes }).some((scene) => scene.id === id),
  askSave: askPageToSave,
  flush: () => records.flushAll(),
  activate: activateScene,
  reload: () => reloadPage({ keepPicture: true }),
  ready: () => Boolean(controller?.getWindow()) && !controller.isSwitching(),
  log,
});
// A page that died is loaded again; the same scene three times in ten minutes gives way to the bundled one until the
// player chooses it again (docs/platform/01 section 4, DEC-74). Tests can ask for a short interval (DESKTOP2_TEST=1).
const pageRecovery = createPageRecovery({ defaultScene: DEFAULT_SCENE });
const testWatchMs =
  process.env.DESKTOP2_TEST === '1' ? Number(process.env.DESKTOP2_TEST_WATCH_MS) : 0;
pageWatch = createPageWatch({
  recovery: pageRecovery,
  sceneId: chosenScene,
  activate: activateScene,
  reload: reloadPage,
  getWindow: () => controller?.getWindow() ?? null,
  kill: (contents) => {
    try {
      contents.forcefullyCrashRenderer();
    } catch {
      process.kill(contents.getOSProcessId());
    }
  },
  isBusy: () => switcher.isBusy() || Boolean(controller?.isSwitching()),
  log,
  ...(testWatchMs > 0 ? { intervalMs: testWatchMs, answerMs: testWatchMs } : {}),
});
// The CPU and frame watchdog (docs/platform/02 section 7, DEC-163): the scene renderer's real CPU time, read from the
// system. Above a quarter of a core for a minute the scene is slowed, then loaded again, then replaced by the bundled one.
// Tests can make its times short (DESKTOP2_TEST=1, DESKTOP2_TEST_FRAME_WATCH: JSON of `FRAME_WATCH` numbers).
let frameSlowed = false;
const sceneContents = () => {
  const win = controller?.getWindow();
  return win && !win.isDestroyed() ? win.webContents : null;
};
frameWatch = createFrameWatch({
  cpuSeconds: () => {
    const contents = sceneContents();
    if (!contents || contents.isCrashed()) return null;
    const pid = contents.getOSProcessId();
    const metric = app.getAppMetrics().find((m) => m.pid === pid);
    return metric?.cpu?.cumulativeCPUUsage ?? null;
  },
  sceneId: chosenScene,
  defaultScene: DEFAULT_SCENE,
  setSlowed: (slowed) => {
    if (slowed === frameSlowed) return;
    frameSlowed = slowed;
    sceneContents()?.send('scene:frame-slow', slowed);
  },
  reload: () => reloadPage({ keepPicture: true }),
  activate: (id) => {
    const written = activateScene(id);
    refreshAppMenu();
    return written;
  },
  isBusy: () => {
    const contents = sceneContents();
    return (
      switcher.isBusy() ||
      Boolean(controller?.isSwitching()) ||
      pageWatch.isRecovering() ||
      !contents ||
      contents.isLoading() ||
      Boolean(contents.isDevToolsOpened?.())
    );
  },
  log,
  limits: process.env.DESKTOP2_TEST === '1' ? testFrameWatchLimits() : {},
});
function testFrameWatchLimits() {
  try {
    const parsed = JSON.parse(process.env.DESKTOP2_TEST_FRAME_WATCH ?? '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}
async function switchScene(id) {
  const result = await switcher.switchTo(id);
  if (result.ok) {
    frameWatch.chosen(id);
    pageRecovery.reset(id);
    refreshAppMenu();
  }
  return result;
}
// Tests only (DESKTOP2_TEST=1): the end-to-end tests have no other way to choose a scene from outside the menu.
if (process.env.DESKTOP2_TEST === '1') {
  globalThis.__desktop2Test = {
    switchScene,
    setWhenCovered,
    changeSceneOption,
    resetSceneOptions,
    changeWorld,
    menuTemplate: () => buildMenuTemplate(),
    about: showAbout,
    errorReport: showErrorReport,
    settings: showSettings,
    openedUrls: () => [...openedForTest],
    frameWatch: () => ({ ...frameWatch.state(), slowed: frameSlowed }),
  };
}

const menuSettings = () => ({
  scenes: listedScenes(sceneList, { dev: devScenes }).map(({ id, name }) => ({ id, name })),
  activeScene: chosenScene(),
  mode: controller?.getMode(),
  alwaysOnTop: readSettings().alwaysOnTop,
  updateVersion: updates.available(),
  // Only for a scene that reads the weather: what it shows now.
  weather: hasWeatherGrant(manifestOf(chosenScene()))
    ? shownWeather(settingsStore.get(), weatherInputs())
    : null,
});
const menuHandlers = () => ({
  setMode: (mode) => controller.setMode(mode),
  setSetting,
  about: showAbout,
  openSettings: () => void showSettings(),
  openDownloadPage,
  switchScene: (id) => void switchScene(id),
});

async function buildMenuTemplate() {
  const handlers = {
    ...menuHandlers(),
    action: (id) => {
      if (!allowedIds.has(id)) return;
      usage.activity(); // a tray menu action counts as player activity
      soundGate.opened('menu'); // before the scene hears it, so its answer can be heard
      controller.getWindow()?.webContents.send('scene:action', id);
    },
    quit: () => app.quit(),
  };
  const icons = menuIcons({
    dir: path.join(root, 'assets', 'menu'),
    platform: process.platform,
    dark: nativeTheme.shouldUseDarkColors,
    createFromPath: (file) => nativeImage.createFromPath(file),
  });
  const sceneMenu = await requestSceneMenu();
  return buildTrayTemplate(sceneMenu, menuSettings(), fallbackNote, handlers, icons);
}

// The application menu (the macOS menu bar). Windows has none, and Electron's default menu is not used anywhere: it
// carries Reload and Developer Tools. The macOS menu is built again when something it shows changes (a setting, the
// mode, the window gaining focus, which also catches Launch at login being changed in System Settings).
function refreshAppMenu() {
  pushSettingsState(); // an open Settings window follows what the tray and the system change
  if (process.platform !== 'darwin' || !app.isReady()) return;
  Menu.setApplicationMenu(
    Menu.buildFromTemplate(
      buildAppMenuTemplate(menuSettings(), menuHandlers(), { dev: isDev, sceneName }),
    ),
  );
}

// The calls of the scene's page (preload.cjs). Who may call each one, how its arguments are checked and how often, is the
// table of app/main/ipc-channels.js; the handlers below get only calls that passed it.
let startupLogged = false;
// The player used a scene in this run: the first-launch hint is not shown again, whichever scene is loaded next.
let hintAnswered = false;
const pageCalls = {
  'app:info': (event) => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    mode: controller.getMode(),
    // The scene this page was assigned (the same one its record calls use).
    activeScene: sceneOf.get(event.sender) ?? chosenScene(),
    // The frame watchdog halved this scene's frame cap (DEC-163); a reload keeps it.
    frameSlowed,
    hintAnswered,
    tuning: readTuning(),
    // Test runs only (DESKTOP2_TEST=1): a fixed random seed, and time that moves only when a test steps the scene.
    test:
      process.env.DESKTOP2_TEST === '1'
        ? {
            seed: process.env.DESKTOP2_SEED ? Number(process.env.DESKTOP2_SEED) >>> 0 : null,
            manualTime: process.env.DESKTOP2_MANUAL_TIME === '1',
          }
        : null,
  }),
  // The hourly table of the weather for the page that asks: only a scene with the grant is given one.
  'weather:table': (event) => weatherTableFor(event.sender),
  // The market's prices with the holdings: only a scene with the quotes grant is given them.
  'quotes:table': (event) => quotesFor(event.sender),
  // The options in the answer are those of the scene the main process assigned to the page that asks.
  'settings:get': (event) => {
    const id = sceneOf.get(event.sender) ?? chosenScene();
    zoneOfPage = clockZoneFor(id);
    const world = pageWorld(settingsStore.get());
    const mayHavePlace = !world && hasPlaceGrant(manifestOf(id)); // a simulated world uses no city
    return {
      sound: readSettings().sound,
      options: sceneOptions.values(id),
      // The saved city, only for a scene that is granted the place; null means the default one.
      place: mayHavePlace ? (settingsStore.get().place ?? null) : null,
      // The simulated world the player chose (`{season, weather, startedAt}`), or null: real time.
      world,
      // The city's own time zone while the scene's clock follows it, else null (the computer's clock).
      clockZone: zoneOfPage,
      // The label of a place just chosen: `{text, until}` for a minute, else null (DEC-114).
      placeNotice: placeNoticeNow(),
    };
  },
  // The scene of a record call is the one the main process assigned to the page that asks (`sceneOf`, above); no call
  // carries an id, so a scene reaches only its own record.
  'record:load': (event, generation) => {
    const id = sceneOf.get(event.sender, generation);
    return id ? records.load(id) : { status: 'missing' };
  },
  // The renderer sends the whole record on every change, main writes it after one second of quiet, and `before-quit` writes
  // whatever is still waiting. A save over the limit of the table is not lost: the newest one is kept and goes through when
  // the second ends, because the scene relies on the next call to carry its last state.
  'record:save': (event, record, generation) => {
    const id = sceneOf.get(event.sender, generation);
    if (!id || !records.queue(id, record)) log(`record:save refused (${id ?? 'no scene'})`);
  },
  // A record the renderer had to repair or replace: main keeps the original next to it and says if it could not.
  // Every call is a synchronous write with `fsync`, and a scene needs it once, when it repairs a record.
  'record:keep-copy': (event, record, generation) => {
    const id = sceneOf.get(event.sender, generation);
    const result = id ? records.keepCopy(id, record) : { ok: false, reason: 'no_scene' };
    if (!result.ok) {
      log(`record:keep-copy of ${id ?? 'no scene'} failed (${result.code ?? result.reason})`);
    }
  },
  'window:minimize': (event) => BrowserWindow.fromWebContents(event.sender)?.minimize(),
  'window:close': (event) => BrowserWindow.fromWebContents(event.sender)?.close(),
  'menu:open': async (event) => {
    const template = await buildMenuTemplate();
    Menu.buildFromTemplate(template).popup({
      window: BrowserWindow.fromWebContents(event.sender) ?? undefined,
    });
  },
  'scene:ready': (_event, info) => {
    if (typeof info?.name === 'string' && info.name !== sceneName) {
      sceneName = info.name.slice(0, 40);
      refreshAppMenu(); // the Tank menu of the macOS menu bar is named after the scene
    }
    controller.rendererReady();
    // The time from the start of the process to a running tank, once per start.
    if (!startupLogged) {
      startupLogged = true;
      usage.startup(process.uptime() * 1000);
    }
  },
  // The scene threw while it started, or on every frame: it counts like a page that died (docs/platform/01 section 4).
  // A late call of the page that a switch is replacing is not counted against the new scene.
  'scene:failed': (event, generation) => {
    const id = sceneOf.get(event.sender, generation);
    if (id && id === chosenScene()) pageWatch.failed('the scene failed');
  },
  'diag:activity': () => usage.activity(),
  'hint:answered': () => {
    hintAnswered = true;
  },
  // Lines from the page are limited to 20 a second each (docs/platform/02 section 4) and cut and cleaned by the table
  // (`pageLine`), whatever the preload did.
  'diag:visibility': (_event, state) => log(`renderer visibility: ${state}`),
  'diag:fps': (_event, fps) => {
    log(`renderer frame rate: ${fps} fps`);
    usage.frameRate(fps);
  },
  'diag:error': (_event, text) => {
    log(`renderer error: ${text}`);
    usage.error(`renderer: ${text}`);
  },
  'diag:note': (_event, text) => log(`renderer: ${text}`),
};

registerChannels(
  ipcMain,
  { ...pageCalls, ...settingsCalls, ...reportCalls },
  {
    log,
    isFrom: {
      // A page the main process gave a scene before it loaded (`loadRenderer`): a host window never has one.
      scene: (event) => sceneOf.get(event.sender) !== null,
      sceneWindow: (event) => event.sender === controller?.getWindow()?.webContents,
      settings: fromSettings,
      report: fromReport,
    },
  },
);

app.whenReady().then(async () => {
  if (!gotLock) return;
  // No permissions and no request outside the app's own files (the dev server in a development run), for every window.
  installSessionPolicy({
    session: session.defaultSession,
    app,
    allow: createRequestFilter({
      rendererDir: path.join(root, 'dist', 'renderer'),
      devUrl,
      caseInsensitive: process.platform === 'win32',
    }),
    log: (message) => log(message),
  });
  await session.defaultSession.setProxy(refusingProxy({ devUrl }));
  serveScenePage(protocol, {
    rendererDir: path.join(root, 'dist', 'renderer'),
    log: (message) => log(message),
  });
  controller = createDesktopController({
    preloadPath: path.join(import.meta.dirname, 'preload.cjs'),
    iconPath: appIconPath,
    quiet: quietTestRun,
    loadRenderer,
    log,
    onModeChanged: (mode, reason) => {
      fallbackNote = reason ? FALLBACK_NOTE : null;
      log(`mode is now ${mode}${reason ? ` (${reason})` : ''}`);
      // The mode is remembered for the next launch; a forced mode (development, tests) is not.
      if (rememberMode) settingsStore.setChoices(settingsForMode(mode, reason));
      crashRestart.set(mode === 'desktop');
      syncPointerPolling();
      refreshAppMenu();
    },
    onPausedChanged: () => {
      syncPointerPolling();
      market.poke(); // covered or uncovered: the other pace
    },
    getAlwaysOnTop: () => readSettings().alwaysOnTop,
    shouldPauseWhenCovered: () =>
      shouldPauseWhenCovered(readSettings().whenCovered, onBatteryPower()),
    startedAtLogin: startedAtLogin(),
    // The safe start: 'trying' goes to disk before the tank is attached to the desktop, 'ok' once it was stable.
    onAttachResult: (result) => usage.desktopResult(result),
    onDesktopAttempt: (state) => {
      if (rememberMode) settingsStore.setChoices({ desktopAttempt: state });
      log(`desktop attempt: ${state}`);
    },
    getWindowBounds: () => settingsStore.get().window ?? null,
    saveWindowBounds: (bounds) => settingsStore.setWindow(bounds),
    getDesktopDisplay: () => settingsStore.get().desktopDisplay ?? null,
    saveDesktopDisplay: (id) => settingsStore.setDesktopDisplay(id),
  });

  // Lock, sleep and suspend pause the tank; it catches up when it resumes.
  wirePowerPause(powerMonitor, controller.setPauseReason);
  weather.start();
  // After a wake or an unlock the network needs a few seconds: the connector forgives the first errors (V7b `RESUME_RETRY_MS`).
  for (const event of ['resume', 'unlock-screen']) powerMonitor.on(event, () => weather.resumed());
  market.start();
  for (const event of ['resume', 'unlock-screen']) powerMonitor.on(event, () => market.resumed());
  // After the computer wakes up or is unlocked a page may answer late: the watch leaves it alone for 30 seconds.
  for (const event of ['resume', 'unlock-screen']) {
    powerMonitor.on(event, () => {
      pageWatch.grace(30_000);
      frameWatch.loaded();
    });
  }
  // Pulling out or plugging in the charger matters to a covered desktop when "Pause on battery only" is chosen.
  for (const event of ['on-battery', 'on-ac']) {
    powerMonitor.on(event, () => controller.reevaluateCover());
  }

  createTray({
    trayDir: path.join(root, 'assets', 'tray'),
    version: app.getVersion(),
    buildMenuTemplate,
  });

  // The daily check (`canRun`, above): "Check now" works everywhere.
  updates.start();
  usagePing?.start();
  armPlaceLabelClock(); // the label that stays shows the minute of its city

  // No default menu anywhere (it has Reload and Developer Tools). Windows has no menu bar; macOS gets its own.
  if (process.platform === 'darwin') {
    // A development run is the bare Electron app, so the Dock would show Electron's icon. The 1024 px image is
    // scaled to 256 px first: set at full size it kept about 35 MB in the main process (M1, 2026-11-22), which
    // made every development-run measurement look 35 MB worse than the packaged app.
    if (!app.isPackaged) {
      const dockIcon = nativeImage
        .createFromPath(path.join(root, 'build', 'icon-mac.png'))
        .resize({ width: 256, quality: 'best' });
      if (!dockIcon.isEmpty()) app.dock?.setIcon(dockIcon);
    }
    app.on('browser-window-focus', refreshAppMenu);
    refreshAppMenu();
  } else {
    Menu.setApplicationMenu(null);
  }

  if (process.env.DESKTOP2_ATTACH_LAB === '1') {
    const names = process.env.DESKTOP2_LAB_VARIANTS?.split(',').filter(Boolean);
    await controller.runLab(
      names?.length ? names : undefined,
      Number(process.env.DESKTOP2_LAB_SECONDS) || 15,
      process.env.DESKTOP2_CHROMIUM_FLAGS || (process.env.DESKTOP2_NO_GPU === '1' ? 'no gpu' : ''),
    );
    app.quit();
    return;
  }
  if (process.env.DESKTOP2_SAMPLE === '1') startSampler(log, 10_000);
  // Measurement runs only: minimize the window after N seconds and restore it after N + 30 (DESKTOP2_TEST=1).
  const minimizeAt = Number(process.env.DESKTOP2_TEST_MINIMIZE_AT);
  if (process.env.DESKTOP2_TEST === '1' && minimizeAt > 0) {
    setTimeout(() => controller.getWindow()?.minimize(), minimizeAt * 1000);
    setTimeout(() => controller.getWindow()?.restore(), (minimizeAt + 30) * 1000);
  }
  usage.open();
  // Tests can ask for a short interval (DESKTOP2_TEST=1 only); a normal run samples once a minute.
  usage.start(
    process.env.DESKTOP2_TEST === '1'
      ? Number(process.env.DESKTOP2_DIAG_MS) || undefined
      : undefined,
  );
  const start = chooseStartMode(readSettings(), process.env.DESKTOP2_MODE);
  rememberMode = start.remember;
  if (start.reason) log(`starting in a window: ${start.reason}`);
  await controller.start(start.mode, start.reason ?? undefined);
  pageWatch.start();
  frameWatch.start();
});

app.on('second-instance', () => {
  const win = controller?.getWindow();
  if (win && controller.getMode() === 'window') {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

// Window mode: closing the window quits. Desktop mode: the tray is the only control, so never quit here.
app.on('window-all-closed', () => {
  if (!controller || controller.quitWhenAllClosed()) app.quit();
});

app.on('before-quit', () => {
  log('quitting');
  pageWatch?.stop();
  frameWatch?.stop();
  weather.stop();
  market.stop();
  usage.stop();
  usage.flush();
  usagePing?.stop();
  // A normal quit during the first 10 seconds on the desktop is not a failed attempt.
  const onQuit = rememberMode ? settingsOnQuit(settingsStore.get()) : null;
  if (onQuit) settingsStore.setChoices(onQuit);
  if (!flushRecordsOnQuit()) log('quitting with an unsaved record');
  controller?.dispose();
});

/**
 * Writes the waiting records before the app ends. A file held for a moment by an antivirus or the indexer is
 * usually free again after a short pause, so a failed write is tried again after 150 ms, up to three times in all.
 * Returns false when something is still unsaved.
 */
function flushRecordsOnQuit() {
  for (let attempt = 1; attempt <= 3; attempt++) {
    if (records.flushAll()) return true;
    if (attempt < 3) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 150);
  }
  return false;
}
