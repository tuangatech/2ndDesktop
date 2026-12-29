import { describe, expect, it } from 'vitest';
import { makeRng } from '../../../shared/rng.js';
import {
  createForager,
  createPeck,
  liftOf,
  mouthDrop,
  sandY,
  stepForager,
  stepPeck,
} from '../view/peck.js';
import { startGrain, stepGrain } from '../view/sandMotion.js';
import { visual } from '../view/visualConfig.js';

const cfg = visual.peck;
const DT = 1 / 30;
const spot = { x: 100, y: 200, giveUp: 5 };

/** Steps a peck to its end; returns the lift at every touch of the sand. */
function peckThrough(peck, arriveAfter = 1) {
  const touches = [];
  for (let t = 0; t < 20 && peck.phase !== 'done'; t += DT) {
    if (stepPeck(peck, DT, t >= arriveAfter, cfg)) touches.push(liftOf(peck, cfg));
  }
  return touches;
}

describe('one peck', () => {
  it('goes, tips and touches the sand once or twice, then is done', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const peck = createPeck(makeRng(seed), cfg, spot);
      const times = peck.left;
      expect([1, 2]).toContain(times);
      const touches = peckThrough(peck);
      expect(touches).toHaveLength(times);
      // At each touch the mouth is all but on the sand.
      for (const lift of touches) expect(lift).toBeLessThan(0.05);
      expect(peck.phase).toBe('done');
    }
  });

  it('hovers while it goes and while it tips its head', () => {
    const peck = createPeck(makeRng(1), cfg, spot);
    expect(liftOf(peck, cfg)).toBe(1);
    stepPeck(peck, DT, true, cfg);
    expect(peck.phase).toBe('tip');
    expect(liftOf(peck, cfg)).toBe(1);
  });

  it('gives up when the fish never gets there', () => {
    const peck = createPeck(makeRng(1), cfg, spot);
    expect(peckThrough(peck, Infinity)).toHaveLength(0);
    expect(peck.phase).toBe('done');
  });
});

describe('where the mouth goes', () => {
  it('is lower under a fish the steeper it tips', () => {
    const mouth = { x: 0.46, y: 0.03 };
    expect(mouthDrop(mouth, 40, 0)).toBeCloseTo(1.2);
    expect(mouthDrop(mouth, 40, cfg.tip)).toBeGreaterThan(12);
  });

  it('is on the sand, lower on the screen for a fish nearer the front', () => {
    const layout = { sandTop: 275, floor: 320, height: 320 };
    const back = sandY(layout, -1, cfg.sandRow);
    const front = sandY(layout, 1, cfg.sandRow);
    expect(back).toBeGreaterThan(layout.sandTop);
    expect(front).toBeGreaterThan(back);
    expect(front).toBeLessThan(layout.height);
  });
});

describe('the forager', () => {
  const fishAt = (y, willing = true) => ({
    peck: null,
    pos: { y },
    startPeck() {
      if (willing) this.peck = {};
      return willing;
    },
  });
  const run = (forager, fish, seconds, seen = () => {}) => {
    for (let t = 0; t < seconds; t += DT) {
      stepForager(forager, DT, fish);
      seen(t);
    }
  };

  it('lets one of the two lowest fish peck, one at a time', () => {
    const fish = [fishAt(50), fishAt(200), fishAt(90), fishAt(180)];
    const forager = createForager(makeRng(3), cfg);
    run(forager, fish, 60);
    expect(fish.filter((one) => one.peck)).toHaveLength(1);
    expect([200, 180]).toContain(forager.fish.pos.y);
  });

  it('waits before the first one, and again after each', () => {
    const fish = [fishAt(100), fishAt(120)];
    const forager = createForager(makeRng(3), cfg);
    run(forager, fish, cfg.firstWait[0] - 0.1);
    expect(forager.fish).toBeNull();
    run(forager, fish, cfg.firstWait[1]);
    const one = forager.fish;
    one.peck = null;
    run(forager, fish, cfg.wait[0] - 0.1);
    expect(fish.every((other) => !other.peck)).toBe(true);
    run(forager, fish, cfg.wait[1]);
    expect(forager.fish).not.toBeNull();
  });

  it('tries again soon when no fish can, and lets go of a fish that left the tank', () => {
    const busy = [fishAt(100, false), fishAt(120, false)];
    const forager = createForager(makeRng(3), cfg);
    run(forager, busy, 30);
    expect(forager.fish).toBeNull();
    expect(forager.wait).toBeLessThanOrEqual(cfg.retrySeconds);
    const free = fishAt(100);
    run(forager, [free], 5);
    expect(forager.fish).toBe(free);
    const next = fishAt(100);
    run(forager, [next], cfg.wait[1] + 1);
    expect(forager.fish).toBe(next);
  });
});

describe('a grain of sand', () => {
  it('rises, falls back to where it lay and is gone', () => {
    const rng = makeRng(5);
    for (let i = 0; i < 40; i++) {
      const grain = startGrain({}, rng, { x: 100, y: 300, unit: 2 }, visual.puff);
      let highest = grain.y;
      let steps = 0;
      while (stepGrain(grain, DT)) {
        highest = Math.min(highest, grain.y);
        expect(grain.y).toBeLessThanOrEqual(grain.floor + 0.001);
        expect(grain.fade).toBeGreaterThan(0);
        expect(++steps).toBeLessThan(60);
      }
      expect(highest).toBeLessThan(300);
    }
  });
});
