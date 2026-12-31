// Display mode controller.
// Desktop mode: the tank fills one display (the main one, or the one the player chose, DEC-139), behind the icons and all windows.
// Window mode: a small frameless window.
// Switching re-creates the window, which is simpler and safer than re-parenting a live one.

import { BrowserWindow, app, screen } from 'electron';
import {
  coverWindowsWin,
  coveredShare,
  isShowDesktopMac,
  MAC_COVER_SHARE,
  WIN_COVER_SHARE,
} from './cover.js';
import { KEEP_AFTER_READY_MS, KEEP_AT_MOST_MS, pictureStyle, takePicture } from './old-picture.js';
import { WINDOW_RULES, fitWindowToDisplays, sizeLimitsFor } from './placement.js';
import { secureWebPreferences } from './web-preferences.js';

// How long the window must be still before its position and size are written to the settings.
const SAVE_BOUNDS_MS = 500;
// A desktop attach counts as good when it is still in place this long after the tank was attached and ready.
const STABLE_MS = 10_000;
// Ways to attach a Chromium window to the Windows desktop. The attach test tries
// them and the one that works becomes the default.
const VARIANTS = {
  base: { transparent: true },
  layered: { transparent: false, layered: true },
  'layered-transparent': { transparent: true, layered: true },
  opaque: { transparent: false },
  'in-workerw': { transparent: false, layered: true, parent: 'workerw' },
  // "+show": the window is shown as a normal top-level window first, so that Chromium starts drawing,
  // and is moved onto the desktop afterwards. (Showing a window through Win32 alone may leave Chromium's
  // compositor thinking the window is hidden.)
  'base+show': { transparent: true, showFirst: true },
  'layered+show': { transparent: false, layered: true, showFirst: true },
  'opaque+show': { transparent: false, showFirst: true },
  'in-workerw+show': { transparent: false, layered: true, parent: 'workerw', showFirst: true },
};
// The attach test showed that Chromium only draws in the attached window when it was shown as a normal
// window first ("+show"). The measurement is in `docs/platform/05` section 5.1.
const DEFAULT_VARIANT = 'opaque+show';
const CHECK_MS = 2000;
// After an Explorer restart the desktop takes a few seconds to come back; the attach is tried again every
// RETRY_MS, and the app falls back to window mode after MAX_FAILURES failures within FAILURE_WINDOW_MS.
const RETRY_MS = 3000;
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 60_000;

/**
 * @param {object} deps
 * @param {string} deps.preloadPath
 * @param {(win: BrowserWindow, mode: string, extra?: object) => Promise<void>} deps.loadRenderer
 * @param {(message: string) => void} deps.log
 * @param {(mode: string, reason?: string) => void} deps.onModeChanged
 * @param {(paused: boolean) => void} [deps.onPausedChanged]  called when the tank starts or stops being paused
 * @param {() => boolean} [deps.getAlwaysOnTop]  the "Always on top" setting (window mode only)
 * @param {() => boolean} [deps.shouldPauseWhenCovered]  does a covered desktop stop the drawing now? The setting "When the desktop is covered" and the power state decide (cover-policy.js); the default is the quiet one
 * @param {boolean} [deps.startedAtLogin]  the first window is shown without taking focus
 * @param {boolean} [deps.quiet]  every tank window is shown without taking focus (test runs on the owner's own machine only, `main.js`)
 * @param {(result: {ok: boolean, layout?: string, ms?: number, reason?: string}) => void} [deps.onAttachResult]  the outcome of each attach (diagnostics)
 * @param {(state: 'trying' | 'ok') => void} [deps.onDesktopAttempt]  the safe start: 'trying' before an attach, 'ok' after it was stable
 * @param {() => ({x: number, y: number, width: number, height: number} | null)} [deps.getWindowBounds]  the remembered window rectangle
 * @param {(bounds: {x: number, y: number, width: number, height: number}) => void} [deps.saveWindowBounds]
 * @param {() => (number | null)} [deps.getDesktopDisplay]  the id of the display the player chose for desktop mode (DEC-139); null: the main display
 * @param {(id: number) => void} [deps.saveDesktopDisplay]
 */
export function createDesktopController({
  preloadPath,
  iconPath,
  loadRenderer,
  log,
  onModeChanged,
  onPausedChanged,
  getAlwaysOnTop = () => false,
  shouldPauseWhenCovered = () => true,
  startedAtLogin = false,
  quiet: quietRun = false,
  getWindowBounds = () => null,
  saveWindowBounds = () => {},
  getDesktopDisplay = () => null,
  saveDesktopDisplay = () => {},
  onDesktopAttempt = () => {},
  onAttachResult = () => {},
}) {
  let mode = null;
  let win = null;
  let attachment = null;
  let monitor = null;
  let displayTimer = null;
  let switching = false;
  // Starts and mode changes run one at a time, in the order they were asked for: a second change in the middle of the
  // first would replace the window that the first is still setting up.
  // With nothing under way a change starts at once: a window that closes because of it must not quit the app.
  let underWay = null;
  function inTurn(task) {
    const run = (underWay ? underWay.then(task, task) : task()).finally(() => {
      if (underWay === run) underWay = null;
    });
    underWay = run;
    return run;
  }
  // Set on quit, so a window that closes because the app is quitting is not re-created.
  let quitting = false;
  let quietStart = startedAtLogin;
  let covered = false;
  let lastWinKey = '';
  // Why the tank is paused: 'cover' (a window covers the desktop), 'hidden' (window mode: minimized
  // or hidden), 'locked' (screen locked) and 'asleep' (suspended; app/main/power-pause.js). The renderer is told only when
  // "paused or not" changes.
  const pauseReasons = new Set();
  function setPauseReason(reason, on) {
    const before = pauseReasons.size > 0;
    if (on) pauseReasons.add(reason);
    else pauseReasons.delete(reason);
    const after = pauseReasons.size > 0;
    if (before !== after) {
      win?.webContents.send('scene:pause', after);
      onPausedChanged?.(after);
    }
  }
  let failures = [];
  // Writes a window rectangle that is still waiting to be saved (before the window goes away without closing).
  let flushBounds = () => {};
  // Safe start: the attach is trusted after the window is in place, the renderer has said it is ready, and
  // STABLE_MS have passed without the window being replaced.
  let attachedOk = false;
  let rendererIsReady = false;
  let stableTimer = null;
  function clearStable() {
    clearTimeout(stableTimer);
    stableTimer = null;
    attachedOk = false;
    rendererIsReady = false;
  }
  function armStable() {
    if (!attachedOk || !rendererIsReady || stableTimer || mode !== 'desktop') return;
    const current = win;
    stableTimer = setTimeout(() => {
      stableTimer = null;
      if (win === current && mode === 'desktop' && !quitting) onDesktopAttempt('ok');
    }, STABLE_MS);
  }
  let win32 = null; // app/main/desktop-win.js, loaded only on Windows
  let mac = null; // app/main/desktop-mac.js, loaded only on macOS
  let lastShareLogged = -1;

  const isWindows = process.platform === 'win32';
  const isMac = process.platform === 'darwin';

  // The display desktop mode is on (DEC-139): the one the window was on when the player chose "Show on desktop" (or double-clicked
  // its header), remembered between launches. A display that is not there now (a screen unplugged) gives the main display for as
  // long as it is away; the choice is kept, so the screen is used again when it returns.
  let desktopDisplayId = null;
  function desktopDisplay() {
    const id = desktopDisplayId ?? getDesktopDisplay();
    return screen.getAllDisplays().find((d) => d.id === id) ?? screen.getPrimaryDisplay();
  }

  function displayRect() {
    const bounds = desktopDisplay().bounds;
    return isWindows ? screen.dipToScreenRect(null, bounds) : { ...bounds };
  }

  // The page cannot tell where its screen starts among all of them, and `screen.availLeft` counts from the main one. So
  // it is told with its address (app/page/safeArea.js, DEC-229).
  function screenOrigin() {
    const { x, y } = desktopDisplay().bounds;
    return { screenX: x, screenY: y };
  }

  // The same, with the size and the work area, in the shape `computeSafeArea` takes: what a page that is already open is
  // told when the screen changes under it (DEC-240).
  function screenNumbers() {
    const { bounds, workArea } = desktopDisplay();
    return {
      origin: { x: bounds.x, y: bounds.y },
      screen: {
        width: bounds.width,
        height: bounds.height,
        availLeft: workArea.x,
        availTop: workArea.y,
        availWidth: workArea.width,
        availHeight: workArea.height,
      },
    };
  }

  function baseWebPreferences() {
    // Sounds answer something the player did, also a tray action that came without a click in the window.
    return secureWebPreferences({
      preload: preloadPath,
      autoplayPolicy: 'no-user-gesture-required',
      // The scene page has no text field to check; the checker and its dictionaries are not loaded (DEC-148).
      spellcheck: false,
    });
  }

  function lockDown(target) {
    // Only a reload of the same page is allowed: the tank reloads itself after a lost graphics context.
    target.webContents.on('will-navigate', (event) => {
      if (event.url !== target.webContents.getURL()) event.preventDefault();
    });
    target.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    // A content policy does not govern WebRTC: a page can still send datagrams to any address through it. With this policy
    // the page gathers no address and reaches no peer (docs/platform/05 section 12, case c; docs/platform/02 section 3, DEC-168).
    target.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  }

  // Window rules: 3:2, between 360 x 240 and 1200 x 800 and never larger than the display it is on.
  // Placement is decided once, at launch, by the pure fitWindowToDisplays (app/main/placement.js).
  function windowOptions(testSize) {
    // Screenshots and tests can ask for any size (DESKTOP2_TEST=1 only); the normal rules do not apply.
    if (testSize) {
      const [width, height] = testSize.split('x').map(Number);
      return {
        x: 20,
        y: 20,
        width,
        height,
        minWidth: 100,
        minHeight: 100,
        maxWidth: 10000,
        maxHeight: 10000,
      };
    }
    const placed = fitWindowToDisplays(
      getWindowBounds(),
      screen.getAllDisplays(),
      screen.getPrimaryDisplay(),
    );
    return { ...placed, ...sizeLimitsFor(screen.getDisplayMatching(placed).workArea) };
  }

  // Remembers the window rectangle (debounced) and keeps the size limits right for the display it is on.
  function trackWindowBounds(target) {
    let timer = null;
    const save = () => {
      clearTimeout(timer);
      timer = null;
      if (target.isDestroyed()) return;
      saveWindowBounds(target.getNormalBounds());
    };
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(save, SAVE_BOUNDS_MS);
    };
    const limits = () => {
      if (target.isDestroyed()) return;
      const { minWidth, minHeight, maxWidth, maxHeight } = sizeLimitsFor(
        screen.getDisplayMatching(target.getBounds()).workArea,
      );
      target.setMinimumSize(minWidth, minHeight);
      target.setMaximumSize(maxWidth, maxHeight);
    };
    target.on('resize', later);
    target.on('move', later);
    target.on('moved', limits);
    // Closing quits the app, so the last position is written at once.
    target.on('close', save);
    target.on('closed', () => clearTimeout(timer));
    flushBounds = () => {
      if (timer) save();
    };
  }

  // On Windows at a fractional scale (125%, 150%) the system rounds a window rectangle outwards, so a window made
  // with the saved size came out a few pixels larger, and the saved size grew at every start. The request is
  // corrected until the window reports the size that was wanted (measured: 420 x 280 is asked for to get 421 x 281).
  function settleBounds(target) {
    if (!isWindows || !win) return;
    let request = { ...target };
    for (let attempt = 0; attempt < 4; attempt++) {
      win.setBounds(request);
      const got = win.getBounds();
      const dw = target.width - got.width;
      const dh = target.height - got.height;
      if (dw === 0 && dh === 0) return;
      request = { ...request, width: request.width + dw, height: request.height + dh };
    }
  }

  async function startWindowMode() {
    if (isMac) {
      clearTimeout(dockTimer);
      dockTimer = null;
      app.dock?.show();
    }
    const testSize = process.env.DESKTOP2_TEST === '1' ? process.env.DESKTOP2_WINDOW_SIZE : null;
    const options = windowOptions(testSize);
    win = new BrowserWindow({
      ...options,
      frame: false,
      resizable: true,
      show: false,
      ...(iconPath ? { icon: iconPath } : {}),
      backgroundColor: '#14507c',
      webPreferences: baseWebPreferences(),
    });
    lockDown(win);
    if (!testSize) {
      // The 3:2 lock is macOS only: on Windows, setAspectRatio counts the invisible frame of the window (about 8 px)
      // and the window lost a few pixels at every start. Without it the size round-trips exactly.
      if (isMac) win.setAspectRatio(WINDOW_RULES.ratio);
      settleBounds({ x: options.x, y: options.y, width: options.width, height: options.height });
      trackWindowBounds(win);
    }
    // Started at login: show the window without taking focus from what the player is doing.
    const quiet = quietStart || quietRun;
    quietStart = false;
    win.once('ready-to-show', () => (quiet ? win?.showInactive() : win?.show()));
    applyAlwaysOnTop();
    for (const name of ['minimize', 'hide']) win.on(name, () => setPauseReason('hidden', true));
    for (const name of ['restore', 'show']) win.on(name, () => setPauseReason('hidden', false));
    const current = win;
    win.on('closed', () => {
      if (win === current) win = null;
    });
    // A double click on the header strip (DEC-140): the strip is a drag region of the system, which answers a double click on its
    // own by maximizing the window (Windows and the Mac alike), and the page never sees it. A window that fills the screen is
    // what the desktop is, so the maximize is taken as "Show on desktop" and the window is not left maximized.
    win.on('maximize', () => {
      if (win !== current || switching) return;
      log('the window was maximized (a double click on the header); showing on the desktop');
      setImmediate(() => setMode('desktop').catch((e) => log(`switch to desktop failed: ${e}`)));
    });
    await loadRenderer(win, 'window');
    if (pauseReasons.size > 0) win?.webContents.send('scene:pause', true);
  }

  async function startDesktopMode(variantName = DEFAULT_VARIANT, lab = false, tag = '') {
    const variant = VARIANTS[variantName] ?? VARIANTS[DEFAULT_VARIANT];
    clearStable();
    if (!lab) onDesktopAttempt('trying');
    const bounds = desktopDisplay().bounds;
    // A window that is shown first starts small, in a corner, so the player sees no full-screen flash.
    const small = isWindows && variant.showFirst;
    const options = {
      x: small ? bounds.x + bounds.width - 264 : bounds.x,
      y: small ? bounds.y + bounds.height - 174 : bounds.y,
      width: small ? 240 : bounds.width,
      height: small ? 150 : bounds.height,
      frame: false,
      resizable: false,
      focusable: false,
      hasShadow: false,
      show: false,
      skipTaskbar: true,
      // In the attach test the window is green, so "Chromium paints nothing" can be told from "only the page background".
      backgroundColor: lab ? '#00aa00' : '#14507c',
      webPreferences: baseWebPreferences(),
    };
    if (isWindows) options.transparent = variant.transparent;
    if (isMac) {
      options.type = 'desktop';
      // Without this macOS keeps the window below the menu bar, though it is asked for the whole screen: it stood lower by
      // the menu bar's height, and as much of the bottom of the scene was off the screen (DEC-245).
      options.enableLargerThanScreen = true;
    }
    win = new BrowserWindow(options);
    lockDown(win);
    const current = win;
    win.on('closed', () => {
      if (win !== current) return;
      win = null;
      attachment = null;
      // On Windows the child window is destroyed when Explorer rebuilds the desktop (Win+D, restart).
      if (!quitting && !switching && mode === 'desktop') {
        log('desktop window was destroyed; creating it again in 1 second');
        setTimeout(() => {
          if (!quitting && !switching && mode === 'desktop' && !win)
            restartDesktop('window destroyed').catch((e) => log(`restart failed: ${e}`));
        }, 1000);
      }
    });
    try {
      const extra = lab ? { lab: '1', variant: variantName, tag } : {};
      await loadRenderer(win, 'desktop', { ...screenOrigin(), ...extra });
    } catch (error) {
      if (win !== current) return; // the window went away while it was loading
      throw error;
    }
    // After every wait: the window may have been destroyed or replaced by another one, which is not ours to attach.
    if (win !== current) return;

    if (isWindows) {
      win32 ??= await import('./desktop-win.js');
      if (variant.showFirst) {
        win.showInactive();
        await new Promise((resolve) => setTimeout(resolve, 200));
        if (win !== current) return;
      }
      const result = win32.attachToDesktop(win.getNativeWindowHandle(), displayRect(), variant);
      log(`variant ${variantName}: desktop tree: ${win32.describeDesktopTree()}`);
      if (!result.ok) {
        log(`attach failed (${variantName}): ${result.reason}`);
        if (!lab) onAttachResult({ ok: false, reason: result.reason });
        if (!lab && !recordFailure(result.reason)) {
          // Explorer may still be starting (after a restart there is no desktop yet): try again soon.
          log(`trying again in ${RETRY_MS / 1000} seconds`);
          const old = win;
          win = null;
          attachment = null;
          old?.destroy();
          setTimeout(() => {
            if (!quitting && !switching && mode === 'desktop' && !win)
              restartDesktop('retry').catch((e) => log(`retry failed: ${e}`));
          }, RETRY_MS);
        }
        return;
      }
      attachment = result;
      if (!lab) onAttachResult({ ok: true, layout: result.layout, ms: result.ms });
      log(
        `attached (${variantName}): layout=${result.layout} layered=${result.layered} in ${result.ms} ms (hwnd ${result.hwnd})`,
      );
    } else if (isMac) {
      // A failed load leaves only the Space check of Chromium (full-screen apps); the tank still works.
      mac ??= await import('./desktop-mac.js').catch((error) => {
        log(`cover check unavailable: ${error}`);
        return false;
      });
      if (win !== current) return;
      win.setVisibleOnAllWorkspaces(true);
      win.setIgnoreMouseEvents(true);
      win.setBounds(bounds);
      win.showInactive();
      hideDock();
      // Where the window really is, and where it was asked to be: the two differed, and the log did not show it (DEC-245).
      log(
        `macOS desktop window shown at ${JSON.stringify(win.getBounds())}, asked for ${JSON.stringify(bounds)}`,
      );
    } else {
      win.showInactive();
    }
    if (!lab) {
      startMonitor();
      attachedOk = true;
      armStable();
    }
    if (isWindows && attachment) {
      const hwnd = attachment.hwnd;
      setTimeout(() => {
        if (win && mode === 'desktop')
          log(
            `window geometry: ${win32.describeWindow(hwnd)} content ${JSON.stringify(win.getContentBounds())} display ${JSON.stringify(displayRect())}`,
          );
      }, 2500);
    }
  }

  // macOS ignores a Dock hide early in a launch: on M1 (macOS 27.2) the first call at start had no effect, and one
  // a second later worked. So it is checked and repeated every half second, for up to 5 seconds, while the tank is
  // still on the desktop.
  let dockTimer = null;
  function hideDock(triesLeft = 10) {
    clearTimeout(dockTimer);
    dockTimer = null;
    if (!app.dock || mode !== 'desktop' || quitting) return;
    app.dock.hide();
    if (!app.dock.isVisible()) return;
    if (triesLeft <= 0) {
      log('the Dock icon could not be hidden');
      return;
    }
    dockTimer = setTimeout(() => hideDock(triesLeft - 1), 500);
  }

  /** Counts a failure. Returns true when there were too many and the app fell back to window mode. */
  function recordFailure(reason) {
    const now = Date.now();
    failures = failures.filter((t) => now - t < FAILURE_WINDOW_MS);
    failures.push(now);
    if (failures.length >= MAX_FAILURES) {
      fallbackToWindow(reason);
      return true;
    }
    return false;
  }

  function fallbackToWindow(reason) {
    log(`falling back to window mode: ${reason}`);
    stopMonitor();
    clearStable();
    const old = win;
    win = null;
    attachment = null;
    old?.destroy();
    mode = 'window';
    onModeChanged('window', reason);
    startWindowMode().catch((error) => log(`window mode failed: ${error}`));
  }

  async function restartDesktop(reason) {
    log(`re-creating desktop window (${reason})`);
    stopMonitor();
    const old = win;
    win = null;
    attachment = null;
    old?.destroy();
    await startDesktopMode();
  }

  function startMonitor() {
    stopMonitor();
    monitor = setInterval(() => {
      if (!win || mode !== 'desktop') return;
      if (isWindows && attachment) {
        if (!win32.isStillAttached(attachment)) {
          if (!recordFailure('detached') && mode === 'desktop')
            restartDesktop('detached').catch((e) => log(`restart failed: ${e}`));
          return;
        }
        let nowCovered = false;
        try {
          // Every visible window of the desktop display, as on the Mac (DEC-45): the share of the work area (the
          // screen without the taskbar) that they hide together, in physical pixels.
          const workArea = screen.dipToScreenRect(null, desktopDisplay().workArea);
          const windows = coverWindowsWin(win32.listWindows(), process.pid);
          const share = coveredShare(windows, workArea, process.pid);
          nowCovered = share >= WIN_COVER_SHARE;
          // Written when the share moves by a tenth or the decision changes, with the big windows (class and size,
          // never a title), so the log shows why a pause did or did not happen.
          const key = `${Math.floor(share * 10)}|${nowCovered}`;
          if (key !== lastWinKey) {
            lastWinKey = key;
            const total = workArea.width * workArea.height;
            const big = windows
              .filter((w) => w.bounds.width * w.bounds.height >= 0.1 * total)
              .slice(0, 4)
              .map(
                (w) =>
                  `${w.className} ${w.bounds.width}x${w.bounds.height}@${w.bounds.x},${w.bounds.y}`,
              );
            log(
              `windows hide ${Math.round(share * 100)}% of the desktop; covered=${nowCovered}${big.length ? ` (${big.join('; ')})` : ''}`,
            );
          }
        } catch (error) {
          log(`cover check failed: ${error}`);
        }
        setCovered(nowCovered);
      } else if (isMac && mac) {
        let nowCovered = false;
        try {
          const display = desktopDisplay();
          const windows = mac.listWindows();
          // With Show Desktop active the desktop is visible, even where windows are still reported over it.
          const share = isShowDesktopMac(windows, display.bounds)
            ? 0
            : coveredShare(windows, display.workArea, process.pid);
          nowCovered = share >= MAC_COVER_SHARE;
          // Logged in steps of a tenth, so the log shows why a pause did or did not happen without a line every check.
          const step = Math.floor(share * 10);
          if (step !== lastShareLogged) {
            lastShareLogged = step;
            log(`windows hide ${Math.round(share * 100)}% of the desktop; covered=${nowCovered}`);
          }
        } catch (error) {
          log(`cover check failed: ${error}`);
        }
        setCovered(nowCovered);
      }
    }, CHECK_MS);
  }

  function setCovered(nowCovered) {
    if (nowCovered === covered) return;
    covered = nowCovered;
    if (covered) {
      log(
        shouldPauseWhenCovered()
          ? 'desktop is covered: pausing'
          : 'desktop is covered: not pausing (setting)',
      );
    } else {
      log('desktop is visible: resuming');
    }
    applyCover();
  }

  // `covered` is a fact about the screen; whether it pauses is the player's setting, so the two are kept apart.
  function applyCover() {
    setPauseReason('cover', covered && shouldPauseWhenCovered());
  }

  // The setting or the power state changed while the desktop may be covered: decide again.
  function reevaluateCover() {
    if (!covered) return;
    const pauses = shouldPauseWhenCovered();
    if (pauses !== pauseReasons.has('cover')) {
      log(
        pauses ? 'covered desktop: pausing (setting)' : 'covered desktop: drawing again (setting)',
      );
    }
    applyCover();
  }

  function stopMonitor() {
    if (monitor) clearInterval(monitor);
    monitor = null;
    covered = false;
    lastShareLogged = -1;
    lastWinKey = '';
    pauseReasons.delete('cover');
  }

  function onDisplayChange() {
    if (mode !== 'desktop' || !win) return;
    clearTimeout(displayTimer);
    displayTimer = setTimeout(() => {
      const bounds = desktopDisplay().bounds;
      log(`display changed; resizing to ${bounds.width}x${bounds.height}`);
      if (isWindows && attachment) win32.moveOnDesktop(attachment, displayRect());
      else win?.setBounds(bounds);
      // A Dock or taskbar that appears, moves or grows changes the work area and leaves the bounds as they are, so no
      // `resize` reaches the page: it is told (DEC-240).
      win?.webContents.send('scene:screen-changed', screenNumbers());
    }, 500);
  }

  for (const name of ['display-metrics-changed', 'display-added', 'display-removed']) {
    screen.on(name, onDisplayChange);
  }

  /** `reason` says why the mode is not the one that was asked for (the desktop was skipped or failed). */
  async function startIn(nextMode, reason) {
    mode = nextMode;
    if (mode === 'desktop') await startDesktopMode();
    else await startWindowMode();
    onModeChanged(mode, reason);
  }

  /** The attach test: show each variant for a while so the result can be judged by eye. */
  async function runLab(names = Object.keys(VARIANTS), seconds = 15, tag = '') {
    mode = 'desktop';
    for (const name of names) {
      log(`LAB: variant ${name} for ${seconds} s`);
      stopMonitor();
      const old = win;
      win = null;
      attachment = null;
      switching = true;
      old?.destroy();
      await startDesktopMode(name, true, tag);
      await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    }
    log('LAB: finished');
  }

  function rememberDesktopDisplay(id) {
    desktopDisplayId = id;
    saveDesktopDisplay(id);
  }

  const start = (nextMode, reason) => inTurn(() => startIn(nextMode, reason));
  const setMode = (nextMode) => inTurn(() => changeMode(nextMode));

  async function changeMode(nextMode) {
    if (quitting || nextMode === mode) return;
    log(`switching to ${nextMode} mode`);
    switching = true;
    try {
      stopMonitor();
      clearStable();
      if (mode === 'window') flushBounds();
      const old = win;
      if (nextMode === 'desktop' && mode === 'window' && old && !old.isDestroyed()) {
        rememberDesktopDisplay(screen.getDisplayMatching(old.getBounds()).id);
      }
      win = null;
      attachment = null;
      old?.destroy();
      failures = [];
      pauseReasons.delete('hidden');
      pauseReasons.delete('cover');
      await startIn(nextMode);
    } finally {
      switching = false;
    }
  }

  // Above other windows in window mode. macOS uses the "floating" level, which stays below full-screen
  // apps; Windows may show it above them, which the operating system allows. Desktop mode ignores the setting.
  function applyAlwaysOnTop() {
    if (!win || win.isDestroyed() || mode !== 'window') return;
    if (getAlwaysOnTop()) win.setAlwaysOnTop(true, isMac ? 'floating' : undefined);
    else win.setAlwaysOnTop(false);
  }

  // The picture of the window before a page was loaded again, put behind the new page by a style (old-picture.js) and taken away
  // a moment after the scene says it is ready (the page fades the scene in over it), or after KEEP_AT_MOST_MS.
  let heldPicture = null;
  function holdOldPicture(contents, picture) {
    const css = pictureStyle(picture);
    if (!css) return;
    const held = { contents, key: null, timer: null, gone: false };
    heldPicture = held;
    contents.once('dom-ready', () => {
      if (held.gone) return;
      contents
        .insertCSS(css)
        .then((key) => {
          held.key = key;
          if (held.gone) contents.removeInsertedCSS(key).catch(() => {});
        })
        .catch(() => {});
    });
    held.timer = setTimeout(dropOldPicture, KEEP_AT_MOST_MS);
  }
  function scheduleOldPictureDrop(ms) {
    if (!heldPicture) return;
    clearTimeout(heldPicture.timer);
    heldPicture.timer = setTimeout(dropOldPicture, ms);
  }
  function dropOldPicture() {
    const held = heldPicture;
    heldPicture = null;
    if (!held) return;
    held.gone = true;
    clearTimeout(held.timer);
    if (held.key !== null && !held.contents.isDestroyed()) {
      held.contents.removeInsertedCSS(held.key).catch(() => {});
    }
  }

  return {
    start,
    runLab,
    setMode,
    applyAlwaysOnTop,
    getMode: () => mode,
    /** The rectangle desktop mode fills, in the coordinates of the screen (the chosen display, or the main one). */
    getDesktopBounds: () => ({ ...desktopDisplay().bounds }),
    getWindow: () => win,
    /** Puts the Dock icon away again (macOS, desktop mode): the host-window helper asks after it hid the app. */
    hideDock: () => hideDock(),
    isSwitching: () => switching,
    /**
     * Loads the page of the current window again, for a scene switch (docs/platform/01 section 4). The window, and on the
     * desktop its attach, stay as they are; only the page inside changes. The page's own call to `scene:ready` follows,
     * which sends the pause state again. A programmatic load is not stopped by the `will-navigate` rule above.
     * Returns false when there is no window to load.
     */
    async reloadPage({ keepPicture = false } = {}) {
      if (!win || win.isDestroyed()) return false;
      // The old picture stays under the new page until its scene has drawn (old-picture.js). Not for a page that died: it has
      // nothing to show, and a recovery must not wait for a picture.
      const picture = keepPicture ? await takePicture(win) : null;
      if (!win || win.isDestroyed()) return false;
      dropOldPicture();
      if (picture) holdOldPicture(win.webContents, picture);
      const origin = mode === 'desktop' ? screenOrigin() : {};
      await loadRenderer(win, mode, { switched: '1', ...origin });
      return true;
    },
    isPaused: () => pauseReasons.size > 0,
    /** Whether this one reason holds: 'locked', 'asleep', 'cover' ... */
    hasPauseReason: (reason) => pauseReasons.has(reason),
    setPauseReason,
    /** The cover check found the desktop covered or visible (the monitor calls this; tests call it without native code). */
    setCovered,
    /** The setting or the power state changed: decide again whether a covered desktop pauses. */
    reevaluateCover,
    /** The renderer of the current window finished starting (the safe start waits for it). */
    rendererReady() {
      rendererIsReady = true;
      scheduleOldPictureDrop(KEEP_AFTER_READY_MS);
      // A page that started again (a lost graphics context reloads it) knows nothing of a pause, and the
      // pause is otherwise sent only when it changes. Without this a covered tank drew again after a reload.
      if (pauseReasons.size > 0) win?.webContents.send('scene:pause', true);
      armStable();
    },
    /** In desktop mode the tray is the only control, so closing windows never quits. */
    quitWhenAllClosed: () => !switching && mode === 'window',
    /** Called on before-quit: stops the monitor and any re-create, before the windows close. */
    dispose() {
      quitting = true;
      clearStable();
      clearTimeout(displayTimer);
      clearTimeout(dockTimer);
      stopMonitor();
      for (const name of ['display-metrics-changed', 'display-added', 'display-removed']) {
        screen.removeListener(name, onDisplayChange);
      }
    },
  };
}
