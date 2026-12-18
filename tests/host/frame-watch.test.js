import { describe, expect, it } from 'vitest';
import { FRAME_WATCH, createFrameWatch } from '../../app/main/frame-watch.js';

// A clock and a renderer whose CPU use the test sets: `pct` percent of one core from now on.
function setup({ scene = 'farmhouse', busy = false } = {}) {
  let at = 1_000_000;
  let cpu = 0;
  let pct = 0;
  let current = scene;
  const calls = { slowed: [], reloads: 0, activated: [], lines: [] };
  const watch = createFrameWatch({
    cpuSeconds: () => cpu,
    sceneId: () => current,
    defaultScene: 'fishtank',
    setSlowed: (on) => calls.slowed.push(on),
    reload: async () => {
      calls.reloads++;
      cpu = 0; // a new renderer
      return true;
    },
    activate: (id) => {
      calls.activated.push(id);
      current = id;
      return true;
    },
    isBusy: () => busy,
    log: (line) => calls.lines.push(line),
    now: () => at,
  });
  /** Moves the clock by `ms`, reading every 5 s as the timer would. */
  const run = async (ms) => {
    for (let t = 0; t < ms; t += FRAME_WATCH.intervalMs) {
      at += FRAME_WATCH.intervalMs;
      cpu += (pct / 100) * (FRAME_WATCH.intervalMs / 1000);
      await watch.check();
    }
  };
  return {
    watch,
    calls,
    run,
    use: (value) => (pct = value),
    setBusy: (value) => (busy = value),
    choose: (id) => {
      current = id;
      watch.chosen(id);
    },
  };
}

const slowedNow = (calls) => calls.slowed.at(-1) === true;

describe('createFrameWatch', () => {
  it('leaves a scene alone that stays under the limit', async () => {
    const t = setup();
    t.use(50);
    await t.run(20 * 60_000);
    expect(slowedNow(t.calls)).toBe(false);
    expect(t.calls.reloads).toBe(0);
    expect(t.calls.lines).toEqual([]);
  });

  it('halves the frame rate after a minute above the limit, not before', async () => {
    const t = setup();
    t.use(90);
    await t.run(55_000);
    expect(slowedNow(t.calls)).toBe(false);
    await t.run(10_000);
    expect(slowedNow(t.calls)).toBe(true);
    expect(t.calls.lines[0]).toMatch(
      /^frame watch: farmhouse uses 90% of one core over 60 s; its frame rate is halved$/,
    );
    expect(t.calls.reloads).toBe(0);
  });

  it('does not act on a short burst that averages under the limit over the minute', async () => {
    const t = setup();
    t.use(5);
    await t.run(40_000);
    t.use(100); // 10 s at 100% in a minute at 5% is about 21%
    await t.run(10_000);
    t.use(5);
    await t.run(60_000);
    expect(t.calls.lines).toEqual([]);
  });

  it('steps up: slowed, then loaded again after 3 minutes, then replaced by the bundled scene', async () => {
    const t = setup();
    t.use(90);
    await t.run(65_000);
    expect(slowedNow(t.calls)).toBe(true);
    await t.run(FRAME_WATCH.stepMs - 10_000);
    expect(t.calls.reloads).toBe(0); // the slowing is given its 3 minutes
    await t.run(15_000);
    expect(t.calls.reloads).toBe(1);
    expect(slowedNow(t.calls)).toBe(true); // a reload keeps the scene slowed
    // After the reload: the settling time, a new minute, and the step's 3 minutes.
    await t.run(FRAME_WATCH.stepMs + 30_000);
    expect(t.calls.activated).toEqual(['fishtank']);
    expect(t.calls.reloads).toBe(2);
    expect(slowedNow(t.calls)).toBe(false); // the bundled scene starts from nothing
    expect(t.calls.lines.at(-1)).toMatch(/the bundled scene fishtank takes its place$/);
  });

  it('never replaces the bundled scene: it stays slowed, and says so once', async () => {
    const t = setup({ scene: 'fishtank' });
    t.use(90);
    await t.run(15 * 60_000);
    expect(t.calls.activated).toEqual([]);
    expect(t.calls.reloads).toBe(1);
    expect(slowedNow(t.calls)).toBe(true);
    expect(t.calls.lines.filter((line) => line.includes('it stays slowed'))).toHaveLength(1);
  });

  it('a scene that calms down after the slowing goes no further', async () => {
    const t = setup();
    t.use(90);
    await t.run(65_000);
    t.use(30);
    await t.run(10 * 60_000);
    expect(t.calls.reloads).toBe(0);
    expect(slowedNow(t.calls)).toBe(true); // it stays slowed until the scene changes
  });

  it('starts from nothing when the player chooses a scene', async () => {
    const t = setup();
    t.use(90);
    await t.run(65_000);
    t.choose('fishtank');
    expect(slowedNow(t.calls)).toBe(false);
    expect(t.watch.state()).toMatchObject({ scene: 'fishtank', step: 0, use: null });
  });

  it('counts nothing while busy, nor in the first seconds after a load', async () => {
    const t = setup({ busy: true });
    t.use(90);
    await t.run(5 * 60_000);
    expect(t.calls.lines).toEqual([]);
    t.setBusy(false);
    t.watch.loaded();
    await t.run(FRAME_WATCH.settleMs + 55_000);
    expect(t.calls.lines).toEqual([]); // the settling time, then a window not full yet
    await t.run(10_000);
    expect(t.calls.lines).toHaveLength(1);
  });

  it('starts a new count when the renderer was replaced (its CPU time went down)', () => {
    let cpu = 100;
    let at = 0;
    const watch = createFrameWatch({
      cpuSeconds: () => cpu,
      sceneId: () => 'farmhouse',
      defaultScene: 'fishtank',
      setSlowed: () => {},
      reload: () => true,
      activate: () => true,
      now: () => at,
    });
    for (const [t, c] of [
      [0, 100],
      [30_000, 101],
      [35_000, 0.5],
      [100_000, 1],
    ]) {
      at = t;
      cpu = c;
      void watch.check();
    }
    // 0.5 s of CPU in 65 s: under 1%, not the -99 s a count across the two renderers would give.
    expect(watch.state().use).toBeCloseTo((0.5 / 65) * 100, 3);
  });
});
