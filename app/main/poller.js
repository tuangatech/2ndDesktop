// A check that runs again and again, a pause after the last one has finished (never two at once, never piled up while a
// slow one is still running). The frame watch and the page watch both ask a page every few seconds; this is their loop.
// The timer functions are passed in, so a test runs it with fake ones. Plain Node, so it is unit-tested.

/**
 * @param {object} options
 * @param {() => (void|Promise<void>)} options.tick  one check; an error it throws goes to `onError` and the loop goes on
 * @param {number} options.intervalMs  the pause between the end of one check and the start of the next
 * @param {(error: unknown) => void} options.onError
 * @param {(fn: () => void, ms: number) => any} [options.setTimer]
 * @param {(handle: any) => void} [options.clearTimer]
 * @returns {{start: () => void, stop: () => void}}
 */
export function createPoller({
  tick,
  intervalMs,
  onError,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  let timer = null;
  let stopped = true;

  function schedule() {
    if (stopped) return;
    timer = setTimer(async () => {
      try {
        await tick();
      } catch (error) {
        onError(error);
      }
      schedule();
    }, intervalMs);
  }

  return {
    /** Starts the loop; a loop that is already running goes on as it is. */
    start() {
      if (!stopped) return;
      stopped = false;
      schedule();
    },
    /** Ends the loop; a check that is running now finishes but no other follows. */
    stop() {
      stopped = true;
      clearTimer(timer);
    },
  };
}
