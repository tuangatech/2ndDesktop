import { describe, expect, it } from 'vitest';
import { windowEvent } from '../../../shared/events.js';
import { METEOR, METEOR_VISITOR, meteorAt, meteorWeight } from '../game/meteor.js';
import { FAR_SHORE, DESIGN } from '../layout.js';
import { SEED, VISITORS, visitorsNow, weightOf } from '../game/life.js';

const CLEAR = { precipitation: 0, storminess: 0, cloud: 0.1 };
const snap = (weather = CLEAR) => ({ weather, snowCover: 0 });
const NIGHT = { night: 1, golden: 0 };
const NOON = { night: 0, golden: 0 };

/** The first events of the shooting star (windows 1 to `count` that have one), each ready to be put at `seconds`. */
function events(count = 60) {
  const out = [];
  for (let w = 1; out.length < count && w < 5000; w++) {
    const event = windowEvent(SEED, METEOR_VISITOR, w, 1);
    if (event) out.push(event);
  }
  return out;
}
const at = (event, seconds) => ({ ...event, seconds });
const frames = (event, width = 1920) => {
  const out = [];
  for (let s = 0; s <= METEOR_VISITOR.span; s += 0.05) {
    const m = meteorAt(at(event, s), width);
    if (m) out.push({ s, ...m });
  }
  return out;
};

describe('when the shooting star comes', () => {
  it('is the rarest of the sky: a window of 5 minutes, one in six, over in a few seconds', () => {
    expect(VISITORS.at(-1)).toBe(METEOR_VISITOR);
    expect(METEOR_VISITOR.period).toBe(300);
    expect(METEOR_VISITOR.chance).toBeCloseTo(1 / 6, 6);
    expect(METEOR_VISITOR.span).toBeLessThan(METEOR_VISITOR.period);
    // rarer than a fish and a flock, so it wins where it meets one (shared/events.js)
    const rate = (v) => v.chance / v.period;
    expect(rate(METEOR_VISITOR)).toBeLessThan(rate(VISITORS[0]));
    expect(rate(METEOR_VISITOR)).toBeLessThan(rate(VISITORS[1]));
  });

  it('is wanted on a clear night, never by day, in rain or under a thick cloud', () => {
    expect(meteorWeight(snap(), NIGHT)).toBeGreaterThan(0.8);
    expect(meteorWeight(snap(), NOON)).toBe(0);
    expect(meteorWeight(snap(), { night: 0.6, golden: 0 })).toBe(0); // the sky is not dark yet
    expect(meteorWeight(snap({ ...CLEAR, cloud: 0 }), NIGHT)).toBeGreaterThan(
      meteorWeight(snap({ ...CLEAR, cloud: 0.5 }), NIGHT),
    );
    expect(meteorWeight(snap({ ...CLEAR, cloud: 0.7 }), NIGHT)).toBe(0);
    expect(meteorWeight(snap({ ...CLEAR, precipitation: 0.3 }), NIGHT)).toBe(0);
    expect(meteorWeight(snap({ ...CLEAR, storminess: 0.5 }), NIGHT)).toBe(0);
    expect(weightOf('meteor', snap(), NIGHT, false, 100)).toBeGreaterThan(0.8);
    expect(weightOf('meteor', snap(), NIGHT, true, 100)).toBe(0); // reduced motion: none
  });

  it('shows in about one window in six of a clear night, never twice in one window', () => {
    let seen = 0;
    const windows = 3000;
    for (let w = 0; w < windows; w++) {
      if (windowEvent(SEED, METEOR_VISITOR, w, 1)) seen++;
    }
    expect(seen / windows).toBeGreaterThan(1 / 6 - 0.03);
    expect(seen / windows).toBeLessThan(1 / 6 + 0.03);
    // through the clock: one at a time, the visitor appears by name
    const ms = events(1)[0].start + 1000;
    expect(visitorsNow(ms, () => 1).meteor).not.toBeNull();
    expect(visitorsNow(ms - 600000, () => 0).meteor).toBeNull(); // weight 0: none
  });
});

describe('the streak', () => {
  it('is there only in its flight, from nothing to nothing', () => {
    for (const event of events(20)) {
      expect(meteorAt(at(event, 0), 1920)).toBeNull(); // not yet
      expect(meteorAt(at(event, METEOR_VISITOR.span), 1920)).toBeNull(); // gone before the end of the event
      const f = frames(event);
      expect(f.length).toBeGreaterThan(20);
      expect(f[0].alpha).toBeLessThan(0.15);
      expect(f.at(-1).alpha).toBeLessThan(0.15);
      expect(Math.max(...f.map((m) => m.alpha))).toBeGreaterThan(0.7);
      for (const m of f) {
        expect(m.alpha).toBeGreaterThanOrEqual(0);
        expect(m.alpha).toBeLessThanOrEqual(1);
      }
    }
  });

  it('runs along one straight line, head first, down and across, with a tail of a fixed length', () => {
    for (const event of events(30)) {
      const f = frames(event);
      const dir = Math.sign(f.at(-1).x - f[0].x);
      expect(dir).not.toBe(0);
      for (let i = 1; i < f.length; i++) {
        expect((f[i].x - f[i - 1].x) * dir).toBeGreaterThanOrEqual(0); // never back
        expect(f[i].y).toBeGreaterThanOrEqual(f[i - 1].y); // always down
      }
      for (const m of f) {
        const tail = Math.hypot(m.x - m.tx, m.y - m.ty);
        expect(tail).toBeLessThanOrEqual(METEOR.tail * m.size + 0.001);
        // the tail is behind the head
        expect((m.x - m.tx) * dir).toBeGreaterThanOrEqual(0);
      }
      // one line: the slope of the head is the slope of the tail
      const first = f[0];
      const last = f.at(-1);
      const slope = (last.y - first.y) / Math.abs(last.x - first.x);
      expect(slope).toBeGreaterThan(METEOR.slope[0] - 0.01);
      expect(slope).toBeLessThan(METEOR.slope[1] + 0.01);
    }
  });

  it('moves smoothly: no jump from one frame to the next', () => {
    for (const event of events(20)) {
      const f = frames(event);
      for (let i = 1; i < f.length; i++) {
        expect(Math.hypot(f[i].x - f[i - 1].x, f[i].y - f[i - 1].y)).toBeLessThan(60);
        expect(Math.abs(f[i].alpha - f[i - 1].alpha)).toBeLessThan(0.35);
      }
    }
  });

  it('stays on the screen of any width, in the high sky, where its reflection never shows', () => {
    for (const width of [1080, 1440, 1920, 2560, 3440]) {
      for (const event of events(40)) {
        for (const m of frames(event, width)) {
          for (const [x, y] of [
            [m.x, m.y],
            [m.tx, m.ty],
          ]) {
            expect(x).toBeGreaterThan(0);
            expect(x).toBeLessThan(width);
            expect(y).toBeGreaterThan(0);
            expect(y).toBeLessThan(METEOR.floor + 1);
            // mirrored about the far shore, the sky lands below the bottom of the screen
            expect(2 * FAR_SHORE - y).toBeGreaterThan(DESIGN.height);
          }
        }
      }
    }
  });

  it('is as faint as the stars are, and a few streaks are bright', () => {
    const [event] = events(1);
    const peak = (stars) =>
      Math.max(...frames(event).map((m) => meteorAt(at(event, m.s), 1920, stars).alpha));
    expect(peak(0.5)).toBeCloseTo(peak(1) * 0.5, 5);
    expect(peak(0)).toBe(0);
    const all = events(300).map((e) => frames(e)[0].bright);
    const share = all.filter(Boolean).length / all.length;
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.32);
    const brightOne = events(300).find((e) => frames(e)[0].bright);
    expect(frames(brightOne)[0].size).toBeGreaterThan(1);
  });

  it('is the same for the same event, whatever came before', () => {
    const [event] = events(1);
    expect(meteorAt(at(event, 0.9), 1920)).toEqual(meteorAt(at(event, 0.9), 1920));
    expect(meteorAt(at(event, 0.9), 1920)).not.toEqual(meteorAt(at(event, 1.1), 1920));
  });
});
