// The CPU and frame watchdog (docs/platform/02 section 7, DEC-163): the backstop for a scene that draws too much. The
// frame cap lives in the page, where a scene can undo it (`host.app.ticker`), so the main process reads what the scene's
// renderer really costs: its CPU time from the operating system (`app.getAppMetrics()`), which no page can change.
//
// A scene above `limitPct` of one core (60%) over a minute is, in steps:
//   1. slowed: the host halves its frame cap (the page hears it, and a reload keeps it), and the log says so;
//   2. loaded again once, if it is still above the limit 3 minutes after that;
//   3. replaced by the bundled scene, if it is still above after that. The bundled scene itself is never replaced: it
//      stays slowed, and the log says so once.
// The count starts again for a new scene. It does not count while the page loads or is switched, for a while after
// a load (shaders and pictures are made at the start), or while the DevTools are open. Plain Node: the Electron parts
// are passed in, so it is unit-tested.

export const FRAME_WATCH = Object.freeze({
  /** How often the CPU time is read. */
  intervalMs: 5_000,
  /** The span the use is averaged over. */
  windowMs: 60_000,
  /**
   * Percent of one core. The bundled scenes' renderer used 7 to 10% on the Mac (M4 Pro, settled, DEC-163), the empty
   * scene as much: a slower computer may need three or four times that. A runaway loop is 80 to 100%.
   */
  limitPct: 60,
  /** How long a step is given before the next one. */
  stepMs: 3 * 60_000,
  /** Nothing is counted this long after a page load. */
  settleMs: 15_000,
});

/**
 * @param {object} deps
 * @param {() => number|null} deps.cpuSeconds  the scene renderer's CPU time since it started, or null (no page)
 * @param {() => string} deps.sceneId  the scene the page runs now
 * @param {string} deps.defaultScene  the bundled scene, never replaced
 * @param {(slowed: boolean) => void} deps.setSlowed  tells the page (and its next load) to halve its frame cap
 * @param {() => Promise<boolean>|boolean} deps.reload  loads the page again
 * @param {(id: string) => boolean} deps.activate  makes a scene the active one
 * @param {() => boolean} [deps.isBusy]  a load, a switch, the DevTools: nothing is counted
 * @param {(line: string) => void} [deps.log]
 * @param {() => number} [deps.now]
 * @param {(fn: () => void, ms: number) => any} [deps.setTimer]
 * @param {(handle: any) => void} [deps.clearTimer]
 * @param {Partial<typeof FRAME_WATCH>} [deps.limits]
 */
export function createFrameWatch({
  cpuSeconds,
  sceneId,
  defaultScene,
  setSlowed,
  reload,
  activate,
  isBusy = () => false,
  log = () => {},
  now = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  limits = {},
}) {
  const { intervalMs, windowMs, limitPct, stepMs, settleMs } = { ...FRAME_WATCH, ...limits };
  /** Readings of the CPU time, oldest first: `{at, cpu}`. */
  let readings = [];
  let scene = null;
  let step = 0; // 0 nothing done, 1 slowed, 2 loaded again, 3 the bundled scene can only stay slowed
  let stepAt = 0;
  let quietUntil = 0;
  let timer = null;
  let stopped = true;

  const forget = () => {
    readings = [];
  };

  function startOver(id) {
    scene = id;
    step = 0;
    forget();
    setSlowed(false);
  }

  /** The use over the last window, in percent of one core, or null while the window is not full yet. */
  function usePct() {
    if (readings.length < 2) return null;
    const first = readings[0];
    const last = readings[readings.length - 1];
    const span = last.at - first.at;
    if (span < windowMs) return null;
    return ((last.cpu - first.cpu) / (span / 1000)) * 100;
  }

  async function act(pct) {
    const shown = `${pct.toFixed(0)}% of one core over ${Math.round(windowMs / 1000)} s`;
    const at = now();
    // A step is given its time; the window goes on sliding meanwhile, so the next step looks at the last minute of it.
    if (step > 0 && at - stepAt < stepMs) return;
    forget();
    if (step === 0) {
      step = 1;
      stepAt = at;
      setSlowed(true);
      log(`frame watch: ${scene} uses ${shown}; its frame rate is halved`);
      return;
    }
    if (step === 1) {
      step = 2;
      stepAt = at;
      quietUntil = at + settleMs;
      log(`frame watch: ${scene} still uses ${shown} with its frame rate halved; loading it again`);
      await reload();
      return;
    }
    if (step === 2 && scene !== defaultScene) {
      const from = scene;
      log(
        `frame watch: ${from} still uses ${shown} after a reload; the bundled scene ${defaultScene} takes its place`,
      );
      const written = activate(defaultScene);
      if (!written) log('frame watch: the choice of the bundled scene could not be written');
      startOver(defaultScene);
      quietUntil = at + settleMs;
      await reload();
      return;
    }
    if (step === 2) {
      step = 3;
      log(`frame watch: the bundled scene ${scene} still uses ${shown}; it stays slowed`);
    }
  }

  /** One reading. */
  async function check() {
    const id = sceneId();
    if (id !== scene) startOver(id);
    const at = now();
    if (isBusy() || at < quietUntil) {
      forget();
      return;
    }
    const cpu = cpuSeconds();
    if (cpu === null || !Number.isFinite(cpu)) {
      forget();
      return;
    }
    // A new renderer (a reload, a crash) starts its count from nothing.
    if (readings.length && cpu < readings[readings.length - 1].cpu) forget();
    readings.push({ at, cpu });
    while (readings.length > 2 && at - readings[1].at >= windowMs) readings.shift();
    const pct = usePct();
    if (pct !== null && pct > limitPct && step < 3) await act(pct);
  }

  function schedule() {
    if (stopped) return;
    timer = setTimer(async () => {
      try {
        await check();
      } catch (error) {
        log(`frame watch: ${error?.code ?? error?.name ?? 'error'}`);
      }
      schedule();
    }, intervalMs);
  }

  return {
    start() {
      if (!stopped) return;
      stopped = false;
      schedule();
    },
    stop() {
      stopped = true;
      clearTimer(timer);
    },
    /** A page was loaded (any load): its first seconds are not counted. */
    loaded() {
      quietUntil = now() + settleMs;
      forget();
    },
    /** The player chose a scene: whatever it is, it starts from nothing. */
    chosen(id) {
      startOver(id);
    },
    state: () => ({ scene, step, use: usePct() }),
    check, // tests
  };
}
