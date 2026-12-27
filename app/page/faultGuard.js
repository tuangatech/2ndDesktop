// A scene that throws on a frame must not stop the frames (docs/platform/01 section 4, DEC-203): PixiJS asks for the next
// frame only after its listeners have returned, so one error would freeze the picture for good. The call is made behind
// this guard: one bad frame is written to the log and the scene goes on; a scene that keeps failing is given up, and the
// main process loads the page again as for a page that died (app/main/page-recovery.js). Pure, so it is unit-tested.

/** Failed frames in a row that give the scene up: 1/6 s in a window (60 fps), 1/3 s on the desktop (30), 1 s at 10 fps. */
export const FAULT_LIMIT = 10;

/**
 * @param {object} deps
 * @param {(error: unknown) => void} deps.report  the first error of the page, once
 * @param {() => void} deps.fail  the call failed `limit` times in a row, once
 * @param {number} [deps.limit]
 * @returns {(call: () => void) => void}
 */
export function createFaultGuard({ report, fail, limit = FAULT_LIMIT }) {
  let inARow = 0;
  let reported = false;
  let failed = false;
  return (call) => {
    if (failed) return;
    try {
      call();
      inARow = 0;
    } catch (error) {
      if (!reported) {
        reported = true;
        report(error);
      }
      if (++inARow < limit) return;
      failed = true;
      fail();
    }
  };
}
