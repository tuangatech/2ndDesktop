// The one helper that opens and closes every host window and every host dialog (docs/platform/01 section 10 "Host
// windows" and 11.1; v0.3 V4): About, the message box of "Check for updates...", and later Settings, consent and the
// error report. It keeps the state (which windows are open, whether a dialog is up) and decides *when* to act; the
// Electron calls that do the acting are passed in, so this file is plain Node and unit-tested.
//
// Why a helper (the Mac's measurements, `platform/05` 10 and the hand look at PR 132): on macOS the app has no Dock
// icon in desktop mode. A window or a box opened from the tray then does not take the keyboard unless the app is
// brought to the front first (`app.focus({ steal: true })`), and closing it leaves no app active: the front is not
// given back to the program the player was in. So on open the app is raised, and when the last host window or dialog
// closes in desktop mode on a Mac the front is given back (`app.hide()` and the Dock-icon retry, in `giveBackFront`).
// In window mode, and on Windows, nothing of that is needed: the tank's own window is the front app, or the system
// puts the focus back itself.
//
// Every host window opens only after a player action, never at launch or on a timer: that is the callers' rule, and
// this file never opens anything by itself.
//
// `createHostWindow` below makes such a window; Electron's `BrowserWindow` is passed in, like the other Electron calls.
import { secureWebPreferences } from './web-preferences.js';

/**
 * @param {object} options
 * @param {string} options.platform  `process.platform`
 * @param {() => string|undefined} options.mode  'desktop' or 'window' (the display mode now)
 * @param {() => void} options.raiseApp  bring the app to the front (`app.focus({ steal: true })`); macOS only is asked
 * @param {() => void} options.giveBackFront  hide the app so that the previous program is front again, put the Dock icon
 *        away and show the scene's desktop window again (`main.js`); asked only in desktop mode on a Mac
 * @param {(line: string) => void} [options.log]
 * @param {boolean} [options.quiet]  show the windows without taking the focus or raising the app (test runs on the owner's own
 *        machine only, so a full run does not take the keyboard from their work; never set for a player)
 */
export function createHostWindows({
  platform,
  mode,
  raiseApp,
  giveBackFront,
  log = () => {},
  quiet = false,
}) {
  const isMac = platform === 'darwin';
  /** @type {Map<string, any>} id -> window */
  const windows = new Map();
  let dialogs = 0;

  const alive = (win) => Boolean(win) && !(win.isDestroyed?.() ?? false);
  const raise = () => {
    if (isMac) raiseApp();
  };
  // A window that was made but never shown (its page did not load) holds nothing: only the ones in view count.
  const shown = () => [...windows.values()].filter((w) => alive(w) && (w.isVisible?.() ?? true));
  /** After the last host window or dialog: give the front back, where it is lost (desktop mode on a Mac). */
  function release() {
    if (shown().length > 0 || dialogs > 0) return;
    if (isMac && mode() === 'desktop') {
      try {
        giveBackFront();
      } catch (error) {
        log(`host window: giving the front back failed (${error?.name ?? 'error'})`);
      }
    }
  }

  /** Shows a host window in front, with the keyboard. Call it when the window is ready to be seen. */
  function present(win) {
    if (!alive(win)) return;
    if (quiet) {
      win.showInactive();
      return;
    }
    raise();
    win.show();
    win.focus();
  }

  return {
    /**
     * The window with this id, made by `create` the first time and brought forward every time after (a second request
     * never makes a second window). The window is shown by `present`, which the creator calls when it is ready, except
     * that an existing window is presented here. Escape closes it only when `escapeCloses` is set (About, Settings): a window
     * with a text box (the error report) must not throw away what was typed on a stray Escape. `escapeCloses` may be a
     * function asked at each Escape: a page that uses Escape itself (a list in Settings) says so, and the window stays.
     * @param {string} id
     * @param {() => any} create  makes the BrowserWindow, hidden (`show: false`)
     * @param {{escapeCloses?: boolean | (() => boolean)}} [options]
     * @returns {{win: any, isNew: boolean}}
     */
    open(id, create, { escapeCloses = false } = {}) {
      const existing = windows.get(id);
      if (alive(existing)) {
        present(existing);
        return { win: existing, isNew: false };
      }
      windows.delete(id);
      const win = create();
      windows.set(id, win);
      win.on('closed', () => {
        if (windows.get(id) === win) windows.delete(id);
        release();
      });
      if (escapeCloses) {
        win.webContents?.on('before-input-event', (_event, input) => {
          if (input.type !== 'keyDown' || input.key !== 'Escape') return;
          if (typeof escapeCloses === 'function' && !escapeCloses()) return;
          win.close();
        });
      }
      return { win, isNew: true };
    },

    present,

    /**
     * Runs one host dialog (a native message box): the app is raised first, and the front is given back after it closes.
     * @template T
     * @param {() => Promise<T>} run
     * @returns {Promise<T>}
     */
    async dialog(run) {
      raise();
      dialogs += 1;
      try {
        return await run();
      } finally {
        dialogs -= 1;
        release();
      }
    },

    /** The open windows, for the dialog's parent and for tests. */
    isOpen: (id) => alive(windows.get(id)),
    openCount: () => windows.size + dialogs,
  };
}

/**
 * What every host window of the app has (About, the error report, Settings): made hidden, one size for its content, no
 * document window (no minimize, maximize or full screen), sandboxed, and it may go nowhere else.
 * @param {new (options: object) => any} BrowserWindow
 * @param {object} options
 * @param {string} options.title
 * @param {number} options.width  of the content
 * @param {number} options.height  of the content
 * @param {boolean} [options.resizable]
 * @param {unknown} options.icon
 * @param {boolean} options.dark  the theme of the system now
 * @param {boolean} options.alwaysOnTop
 * @param {Record<string, unknown>} [options.webPreferences]  the window's own (`preload`, `spellcheck`)
 */
export function createHostWindow(
  BrowserWindow,
  { title, width, height, resizable = false, icon, dark, alwaysOnTop, webPreferences },
) {
  const win = new BrowserWindow({
    width,
    height,
    useContentSize: true,
    show: false,
    title,
    icon,
    resizable,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop,
    backgroundColor: dark ? '#1e1e1e' : '#ffffff',
    webPreferences: secureWebPreferences(webPreferences),
  });
  // A page the host loads itself is not stopped by this: only the page going somewhere by itself.
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  return win;
}
