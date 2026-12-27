// Keeps the page of the active scene alive (docs/platform/01 section 4, DEC-74). It listens for a renderer that is gone
// (killed, crashed, out of memory) and asks the page a trivial question every few seconds, so a page stuck in a loop is
// found as well (desktop mode takes no input, so Electron's `unresponsive` event never comes). A dead page is loaded again;
// what to do after how many failures is `page-recovery.js`. The Electron objects are passed in, so this is unit-tested.

import { createPoller } from './poller.js';
import { createHangWatchdog } from './page-recovery.js';

/**
 * @param {object} deps
 * @param {{failed: (id: string) => object}} deps.recovery  `createPageRecovery()`
 * @param {() => string} deps.sceneId  the scene the page runs now
 * @param {(id: string) => boolean} deps.activate  makes a scene the active one (settings.json)
 * @param {() => Promise<boolean>} deps.reload  loads the page of the window again
 * @param {() => any} deps.getWindow  the BrowserWindow of the scene page, or null
 * @param {(webContents: any) => void} deps.kill  ends a renderer that does not answer
 * @param {() => boolean} [deps.isBusy]  true while a scene switch or a mode change loads the page itself
 * @param {(line: string) => void} [deps.log]
 * @param {number} [deps.intervalMs]  how often the page is asked
 * @param {number} [deps.answerMs]  how long an answer may take
 * @param {number} [deps.misses]  answers in a row that may be missing
 * @param {() => number} [deps.now]
 * @param {(fn: () => void, ms: number) => any} [deps.setTimer]
 * @param {(handle: any) => void} [deps.clearTimer]
 */
export function createPageWatch({
  recovery,
  sceneId,
  activate,
  reload,
  getWindow,
  kill,
  isBusy = () => false,
  log = () => {},
  intervalMs = 10_000,
  answerMs = 8_000,
  misses = 3,
  now = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  const watchdog = createHangWatchdog({ misses });
  let pending = false; // a reload is waiting for its delay
  let graceUntil = 0;

  function recover(why) {
    if (pending) return; // one recovery at a time: a kill and the event of the kill are one failure
    const scene = sceneId();
    const decision = recovery.failed(scene);
    let delayMs;
    if (decision.action === 'reload') {
      delayMs = decision.delayMs;
      log(
        `page of ${scene}: ${why}; loading it again in ${delayMs} ms (failure ${decision.attempt})`,
      );
    } else if (decision.action === 'fallback') {
      delayMs = 500;
      const written = activate(decision.scene);
      log(
        `page of ${scene}: ${why}; it failed too often, the bundled scene ${decision.scene} takes its place` +
          (written ? '' : ' (the choice could not be written)'),
      );
    } else {
      delayMs = decision.delayMs;
      log(
        `page of ${scene}: ${why}; the bundled scene keeps failing, trying again in ${delayMs} ms`,
      );
    }
    pending = true;
    setTimer(async () => {
      // From here on a failure is one of the new page: it can throw before its load has finished, and says so only once.
      pending = false;
      try {
        if (!(await reload())) log('page recovery: no window to load');
      } catch (error) {
        log(`page recovery: loading failed (${error?.code ?? error?.name ?? 'error'})`);
      } finally {
        watchdog.answered();
      }
    }, delayMs);
  }

  /** One question to the page. Returns without waiting for a page that does not answer. */
  async function check() {
    const win = getWindow();
    if (!win || win.isDestroyed() || pending || isBusy() || now() < graceUntil) return;
    const contents = win.webContents;
    if (contents.isLoading() || contents.isCrashed() || contents.isDevToolsOpened?.()) return;
    let handle = null;
    const outcome = await Promise.race([
      contents.executeJavaScript('1').then(
        () => 'answered',
        () => 'rejected', // the frame went away on its own (a navigation): no information
      ),
      new Promise((resolve) => {
        handle = setTimer(() => resolve('silent'), answerMs);
      }),
    ]);
    clearTimer(handle);
    if (outcome === 'answered') watchdog.answered();
    else if (outcome === 'silent' && watchdog.missed()) {
      log(
        `page of ${sceneId()} does not answer (${misses} questions of ${answerMs} ms); ending its renderer`,
      );
      try {
        kill(contents);
      } catch (error) {
        log(
          `page recovery: the renderer could not be ended (${error?.code ?? error?.name ?? 'error'})`,
        );
      }
      recover('the page hung');
    }
  }

  const poller = createPoller({
    tick: () => check(),
    intervalMs,
    onError: (error) => log(`page watch: ${error?.code ?? error?.name ?? 'error'}`),
    setTimer,
    clearTimer,
  });

  return {
    /** The `render-process-gone` event of the page's web contents. */
    gone(details) {
      if (details?.reason === 'clean-exit') return;
      recover(
        `its renderer is gone (${details?.reason ?? 'unknown'}, code ${details?.exitCode ?? '?'})`,
      );
    },
    /** The page runs but says that its scene does not (it threw at the start, or on every frame). */
    failed: (why) => recover(why),
    /** Starts asking the page. */
    start: () => poller.start(),
    stop: () => poller.stop(),
    /** Leaves the page alone for a while (after the computer woke up, it may answer late). */
    grace(ms) {
      graceUntil = now() + ms;
      watchdog.answered();
    },
    /** Whether a reload is waiting. */
    isRecovering: () => pending,
    check, // tests
  };
}
