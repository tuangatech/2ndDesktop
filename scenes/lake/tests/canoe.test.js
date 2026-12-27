import { describe, expect, it } from 'vitest';
import { clash, windowEvent } from '../../../shared/events.js';
import { FAR_SHORE, place } from '../layout.js';
import { CANOE, CANOE_VISITOR, CANOE_WIND, canoeAt, canoeWeight } from '../game/canoe.js';
import { SEED, VISITORS, visitorsNow, weightOf } from '../game/life.js';
import { CANOE_ANCHOR, CANOE_SIZE, canoePicture } from '../art/canoe.js';
import { paint } from '../../../shared/picture/paint.js';

const CLEAR = { precipitation: 0, storminess: 0, wind: 0.1, cloud: 0.2 };
const snap = (weather = CLEAR, snowCover = 0) => ({ weather, snowCover });
const DAY = { night: 0, golden: 0 };
const NIGHT = { night: 1, golden: 0 };
const WIDTH = 1920;

/** The first events of the canoe. */
const events = (count = 12) => {
  const out = [];
  for (let w = 1; w < 600 && out.length < count; w++) {
    const e = windowEvent(SEED, CANOE_VISITOR, w, 1);
    if (e) out.push(e);
  }
  return out;
};
const at = (e, seconds) => ({ ...e, seconds });

describe('when the canoe comes', () => {
  it('is a visitor of the far water, in windows of 15 minutes, a visit of 6 minutes, and clashes with nobody', () => {
    expect(VISITORS).toContain(CANOE_VISITOR);
    expect(CANOE_VISITOR.period).toBe(900);
    expect(CANOE_VISITOR.span).toBe(360);
    expect(CANOE_VISITOR.span).toBeLessThan(CANOE_VISITOR.period);
    for (const other of VISITORS.filter((v) => v !== CANOE_VISITOR)) {
      expect(clash(CANOE_VISITOR, other), other.name).toBe(false);
    }
  });

  it('is wanted by day, in fair weather and with no snow, all year but rarer in the cold, never at night, in rain or in a strong wind', () => {
    expect(canoeWeight(snap(), DAY, 196)).toBe(1);
    expect(canoeWeight(snap(), DAY, 100)).toBe(1);
    expect(canoeWeight(snap(), DAY, 15)).toBeGreaterThan(0.4); // January
    expect(canoeWeight(snap(), DAY, 15)).toBeLessThan(0.6);
    expect(canoeWeight(snap(), NIGHT, 196)).toBe(0);
    expect(canoeWeight(snap({ ...CLEAR, precipitation: 0.6 }), DAY, 196)).toBe(0);
    expect(canoeWeight(snap({ ...CLEAR, wind: CANOE_WIND + 0.05 }), DAY, 196)).toBe(0);
    expect(canoeWeight(snap(CLEAR, 0.5), DAY, 15)).toBe(0);
    expect(canoeWeight(snap({ precipitation: 0, storminess: 0 }), DAY, 196)).toBe(1); // a world with no wind in it
    expect(weightOf('canoe', snap(), DAY, false, 196)).toBe(1);
    expect(weightOf('canoe', snap(), DAY, true, 196)).toBe(0);
  });

  it('comes in a good share of the day hours, and with the ducks and a butterfly together', () => {
    let canoe = 0;
    let both = 0;
    const start = Date.parse('2027-07-14T09:00:00-04:00');
    for (let ms = start; ms < start + 8 * 3600e3; ms += 10_000) {
      const now = visitorsNow(ms, (name) => weightOf(name, snap(), DAY, false, 196));
      if (now.canoe) canoe++;
      if (now.canoe && now.ducks) both++;
    }
    const share = canoe / ((8 * 3600e3) / 10_000);
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.4);
    expect(both).toBeGreaterThan(0);
  });
});

describe('the canoe on the water', () => {
  it('is not there before or after its visit', () => {
    for (const e of events(4)) {
      expect(canoeAt(at(e, -1), WIDTH)).toBeNull();
      expect(canoeAt(at(e, CANOE_VISITOR.span), WIDTH)).toBeNull();
      expect(canoeAt(at(e, 100), WIDTH)).not.toBeNull();
    }
  });

  it('fades in and out over a few seconds and is whole between', () => {
    for (const e of events(6)) {
      expect(canoeAt(at(e, 0), WIDTH).alpha).toBe(0);
      expect(canoeAt(at(e, CANOE.fade / 2), WIDTH).alpha).toBeGreaterThan(0);
      expect(canoeAt(at(e, CANOE.fade / 2), WIDTH).alpha).toBeLessThan(1);
      expect(canoeAt(at(e, 100), WIDTH).alpha).toBe(1);
      expect(canoeAt(at(e, CANOE_VISITOR.span - 0.5), WIDTH).alpha).toBeLessThan(0.1);
    }
  });

  it('lies just in front of the far shore, small in depth, and stays on the lake whichever way it drifts', () => {
    for (const e of events(40)) {
      for (const s of [0, 90, 180, 270, 359]) {
        const c = canoeAt(at(e, s), WIDTH);
        expect(c.y).toBeGreaterThan(FAR_SHORE + 5);
        expect(c.y).toBeLessThan(FAR_SHORE + 22);
        expect(c.scale).toBeGreaterThan(0.9);
        expect(c.scale).toBeLessThan(1.1);
        const x = c.x - place('centre', 0, WIDTH);
        expect(x).toBeGreaterThanOrEqual(CANOE.reach[0] - 1);
        expect(x).toBeLessThanOrEqual(CANOE.reach[1] + 1);
      }
    }
  });

  it('drifts slowly the same way all the visit and never turns round, and its bow points the way it goes', () => {
    for (const e of events(30)) {
      const first = canoeAt(at(e, 10), WIDTH);
      let last = first;
      for (let s = 10.5; s < 350; s += 0.5) {
        const now = canoeAt(at(e, s), WIDTH);
        const step = now.x - last.x;
        expect(Math.abs(step)).toBeLessThan(0.3); // 0.35 units a second, 0.5 s
        if (step !== 0) expect(Math.sign(step)).toBe(Math.sign(now.x - first.x));
        expect(now.facing).toBe(first.facing);
        last = now;
      }
      const moved = last.x - first.x;
      expect(Math.abs(moved)).toBeGreaterThan(100);
      expect(Math.sign(moved)).toBe(-first.facing); // facing 1 is the picture as drawn, its bow to the left
    }
  });

  it('bobs a little and the ring of its float comes round every few seconds, without a jump', () => {
    const e = events(1)[0];
    let before = canoeAt(at(e, 20), WIDTH);
    let wraps = 0;
    for (let s = 20.1; s < 60; s += 0.1) {
      const now = canoeAt(at(e, s), WIDTH);
      expect(Math.abs(now.y - before.y)).toBeLessThan(0.1);
      expect(Math.abs(now.roll)).toBeLessThan(0.02);
      if (now.ring < before.ring) wraps++;
      else expect(now.ring - before.ring).toBeLessThan(0.05);
      before = now;
    }
    expect(wraps).toBeGreaterThanOrEqual(4);
  });

  it('is a function of the second only, and on a wider screen keeps its place from the middle', () => {
    const e = events(1)[0];
    expect(canoeAt(at(e, 77.7), WIDTH)).toEqual(canoeAt(at(e, 77.7), WIDTH));
    const wide = canoeAt(at(e, 77.7), 2400);
    const narrow = canoeAt(at(e, 77.7), WIDTH);
    expect(wide.x - narrow.x).toBeCloseTo((2400 - WIDTH) / 2, 6);
  });

  it('is of both ways: some drift to the left, some to the right', () => {
    const faces = new Set(events(30).map((e) => canoeAt(at(e, 50), WIDTH).facing));
    expect([...faces].sort()).toEqual([-1, 1]);
  });
});

describe('the picture of the canoe', () => {
  const picture = canoePicture();

  it('is about 92 units long and 70 high around the water line, small enough to be far', () => {
    expect(picture.width).toBeCloseTo(CANOE_SIZE.width, 1);
    expect(picture.height).toBeCloseTo(CANOE_SIZE.height, 1);
    expect(picture.width).toBeGreaterThan(120);
    expect(picture.width).toBeLessThan(150);
    expect(picture.pixelWidth).toBeLessThan(700); // a few hundred kilobytes
    expect(CANOE_ANCHOR.x).toBe(0.5);
    expect(CANOE_ANCHOR.y).toBeGreaterThan(0.7);
    expect(CANOE_ANCHOR.y).toBeLessThan(0.85);
  });

  it('is plain drawing operations with finite numbers, the same each time, and paints on a canvas', () => {
    expect(picture.ops.length).toBeGreaterThan(30);
    expect(canoePicture().ops).toEqual(picture.ops);
    for (const op of picture.ops) {
      expect(['path', 'ellipse', 'rect']).toContain(op.t);
      for (const v of Object.values(op))
        if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
      if (op.t === 'path') expect(op.d).not.toMatch(/NaN|undefined|Infinity/);
    }
    // painting calls the canvas without throwing, with a recorder that stands in for it
    const calls = [];
    const ctx = new Proxy(
      {},
      {
        get: (_, name) =>
          name === 'createLinearGradient'
            ? () => ({ addColorStop() {} })
            : (...args) => calls.push([name, args]),
        set: () => true,
      },
    );
    globalThis.Path2D ??= class {};
    paint(ctx, picture.ops);
    expect(calls.length).toBeGreaterThan(30);
  });
});
