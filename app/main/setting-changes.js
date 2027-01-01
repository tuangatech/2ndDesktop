// What a setting does once it is changed, and what the running scene is told of it: the launch-at-login item, `setSetting` of
// the tray, the menu and the Settings window, the settings the page is given, the options of the running scene (a change of
// one, "Reset to defaults", and the one reload that changes close together ask for), and "When the desktop is covered". It
// moved out of main.js whole, with nothing changed. The rest of the host is given and only called when something happens,
// so a function of main.js may be given before it is defined.
import { RESTARTED_ARG } from './crash-restart.js';
import { createJoinedRunner } from './joined-runner.js';

/**
 * @param {object} deps
 * @param {typeof import('electron').app} deps.app
 * @param {object} deps.settingsStore  the saved settings (app/main/settings.js)
 * @param {() => object} deps.readSettings
 * @param {object} deps.sceneOptions  the options of the scenes (app/main/scene-options.js)
 * @param {() => string} deps.chosenScene
 * @param {() => any} deps.getController  the desktop controller (null until it is made)
 * @param {object} deps.records  the record store
 * @param {object} deps.soundGate
 * @param {() => void} deps.startUpdateCheck  starts or stops the daily check
 * @param {() => void} deps.armPlaceLabelClock
 * @param {() => unknown} deps.placeNoticeNow
 * @param {() => boolean} deps.switcherBusy  a scene switch is under way
 * @param {() => Promise<unknown>} deps.askPageToSave
 * @param {(options: {keepPicture?: boolean}) => Promise<unknown>} deps.reloadPage
 * @param {() => void} deps.refreshAppMenu
 * @param {() => void} deps.pushSettingsState
 * @param {(message: string) => void} deps.log
 */
export function createSettingsChanges({
  app,
  settingsStore,
  readSettings,
  sceneOptions,
  chosenScene,
  getController,
  records,
  soundGate,
  startUpdateCheck,
  armPlaceLabelClock,
  placeNoticeNow,
  switcherBusy,
  askPageToSave,
  reloadPage,
  refreshAppMenu,
  pushSettingsState,
  log,
}) {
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
    if (key === 'alwaysOnTop') getController()?.applyAlwaysOnTop();
    if (key === 'updateCheck') startUpdateCheck(); // starts or stops the daily check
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
    getController()?.getWindow()?.webContents.send('settings:changed', pageSettings());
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
    if (!reload || switcherBusy() || getController()?.isSwitching()) return;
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
    getController()?.reevaluateCover();
    refreshAppMenu();
  }

  return {
    canLaunchAtLogin,
    launchAtLogin,
    startedAtLogin,
    setSetting,
    pushSettingsToPage,
    changeSceneOption,
    resetSceneOptions,
    applyOptionChange,
    setWhenCovered,
  };
}
