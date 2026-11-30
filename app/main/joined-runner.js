// Runs a task once for requests that come close together (docs/platform/01 section 11.2: "changes that come close together
// are one reload"). The first request starts a short wait; every request that arrives during the wait is part of the same
// run; one that arrives while the task is running asks for the next run, which starts when this one is over. A run that
// fails does not stop the later ones (the next run starts all the same), and the callers of that run get the error.
// Plain Node, so it is unit-tested.

/**
 * @param {() => Promise<void>|void} task
 * @param {{joinMs?: number, wait?: (ms: number) => Promise<void>}} [options]
 * @returns {() => Promise<void>}  `request()`: resolves when the run that covers this request is over
 */
export function createJoinedRunner(
  task,
  { joinMs = 150, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = {},
) {
  let queued = false;
  let last = Promise.resolve();
  return function request() {
    if (queued) return last;
    queued = true;
    // `.catch` first: a run that failed leaves `last` rejected, and `.then` on a rejected promise would never run.
    last = last
      .catch(() => {})
      .then(async () => {
        await wait(joinMs);
        queued = false;
        await task();
      });
    return last;
  };
}
