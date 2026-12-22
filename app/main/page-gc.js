// Gives back the garbage a page makes while it starts (DEC-176). A scene builds its pictures and shapes when it starts, out
// of plain lists and arrays; they are dead a second later, but the page's collector only runs a major collection when its
// heap has grown a lot or when it has been idle for long, which on the farm house was about 25 seconds: the page held 20 MB
// more than it needs for that time (the Mac, DEC-164's way of reading: Tab 72 MB at 10 s, 54 MB at 30 s). One collection a
// few seconds after a page has loaded takes 5 to 10 ms and the page falls back to the 53 MB at once. Done from the main
// process through the debugger protocol (`HeapProfiler.collectGarbage`), so that no scene gets a way to collect or to
// start a flag. Plain Node: the timers are passed in, so it is unit-tested.

/** How long after a page has loaded its garbage is collected: the scenes have built what they need by then. */
export const PAGE_GC_DELAY_MS = 5_000;

/**
 * One collection of the page of `contents`. Never throws: a page that is gone, or that a person is already looking at
 * with the DevTools (one debugger at a time), is left alone.
 * @param {import('electron').WebContents} contents
 * @param {(line: string) => void} [log]
 * @returns {Promise<boolean>} whether a collection was made
 */
export async function collectPage(contents, log = () => {}) {
  if (contents.isDestroyed() || contents.debugger.isAttached()) return false;
  let attached = false;
  try {
    contents.debugger.attach('1.3');
    attached = true;
    await contents.debugger.sendCommand('HeapProfiler.collectGarbage');
    return true;
  } catch (error) {
    log(`page garbage collection failed: ${error?.message ?? error}`);
    return false;
  } finally {
    try {
      if (attached && !contents.isDestroyed() && contents.debugger.isAttached())
        contents.debugger.detach();
    } catch {
      // The page went away while it was being collected.
    }
  }
}

/**
 * @param {object} [deps]
 * @param {number} [deps.delayMs]
 * @param {typeof setTimeout} [deps.setTimer]
 * @param {typeof clearTimeout} [deps.clearTimer]
 * @param {(line: string) => void} [deps.log]
 */
export function createPageGc({
  delayMs = PAGE_GC_DELAY_MS,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  log = () => {},
} = {}) {
  const waiting = new Map();
  return {
    /**
     * A page has just been loaded in `contents`: collect its garbage once, `delayMs` from now. A page loaded again in the same
     * contents (a scene switch) starts the wait again; the old page is gone with its garbage.
     */
    loaded(contents) {
      clearTimer(waiting.get(contents));
      const timer = setTimer(() => {
        waiting.delete(contents);
        void collectPage(contents, log);
      }, delayMs);
      timer?.unref?.(); // the wait never keeps the app alive
      waiting.set(contents, timer);
    },
    /** Waits that are not over yet (for tests). */
    pending: () => waiting.size,
  };
}
