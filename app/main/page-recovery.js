// What the main process does when the page of a scene dies (docs/platform/01 section 4, DEC-74): a killed or crashed
// renderer, or a page that hangs. The page is loaded again; if the same scene fails three times in ten minutes, the bundled
// default scene takes its place until the player chooses the other one again. Plain Node (the clock is passed in), so it is
// unit-tested. The Electron parts are in `page-watch.js`.

/** Failures of one scene inside `WINDOW_MS` that make the fall back. */
export const FAILURE_LIMIT = 3;
export const WINDOW_MS = 10 * 60_000;
/** The wait before the first and the second reload: a crash loop must not burn the processor. */
export const RELOAD_DELAYS_MS = [500, 3000];
/** When the default scene itself keeps failing there is nothing to fall back to: try again every minute. */
export const WAIT_MS = 60_000;

/**
 * @param {object} options
 * @param {string} options.defaultScene  the bundled scene that never fails over to anything else
 * @param {() => number} [options.now]
 * @param {number} [options.limit]
 * @param {number} [options.windowMs]
 */
export function createPageRecovery({
  defaultScene,
  now = Date.now,
  limit = FAILURE_LIMIT,
  windowMs = WINDOW_MS,
}) {
  /** @type {Map<string, number[]>} */
  const failures = new Map();
  /** @type {Set<string>} */
  const fellBack = new Set();
  return {
    /**
     * A page of `sceneId` died.
     * @returns {{action: 'reload', delayMs: number, attempt: number}
     *   | {action: 'fallback', scene: string, from: string}
     *   | {action: 'wait', delayMs: number}}
     */
    failed(sceneId) {
      const at = now();
      const recent = (failures.get(sceneId) ?? []).filter((t) => at - t < windowMs);
      recent.push(at);
      failures.set(sceneId, recent);
      const attempt = recent.length;
      if (attempt < limit) {
        const delayMs = RELOAD_DELAYS_MS[Math.min(attempt, RELOAD_DELAYS_MS.length) - 1];
        return { action: 'reload', delayMs, attempt };
      }
      if (sceneId === defaultScene) return { action: 'wait', delayMs: WAIT_MS };
      failures.delete(sceneId);
      fellBack.add(sceneId);
      return { action: 'fallback', scene: defaultScene, from: sceneId };
    },
    /** The player chose this scene again (or it ran well): its count starts from nothing. */
    reset(sceneId) {
      failures.delete(sceneId);
      fellBack.delete(sceneId);
    },
    /** Scenes that were replaced by the default since the app started and not chosen again. */
    fellBack: () => [...fellBack],
  };
}

/**
 * Counts the answers a page does not give. The main process asks the page a trivial question every few seconds; a page
 * whose main thread is stuck does not answer, and desktop mode takes no input, so Electron's own `unresponsive` event
 * (which waits for input) never comes.
 * @param {{misses?: number}} [options]  how many answers in a row may be missing
 */
export function createHangWatchdog({ misses = 3 } = {}) {
  let missed = 0;
  return {
    answered() {
      missed = 0;
    },
    /** True when the page has now missed too many answers in a row (the count starts again). */
    missed() {
      missed++;
      if (missed < misses) return false;
      missed = 0;
      return true;
    },
  };
}
