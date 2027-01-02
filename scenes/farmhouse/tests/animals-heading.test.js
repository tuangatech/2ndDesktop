import { describe, expect, it } from 'vitest';
import { animalsAt } from '../game/animals.js';
import { START, byId, ctx } from './animals-helpers.js';

describe('a walking animal faces the way its body goes (DEC-151)', () => {
  // Whatever moves it: its roaming, the push of another kind, the hay, the door of the barn. It used to slide sideways with
  // its legs stepping forward (the nose followed the rule's own way, not the sum).
  const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
  const bounds = { xMin: 0.186, xMax: 0.814 };
  const cases = {
    roaming: () => ({}),
    'the hay': () => ({ hayStartedAt: START + 600_000 }),
    dusk: (s) => ({ barn: { shelter: s / 1800, door: [0.12, 0.3], leaving: false } }),
  };
  for (const [name, extra] of Object.entries(cases)) {
    it(`when it is ${name}`, () => {
      const dt = 0.1;
      let last = null;
      let walking = 0;
      let off = 0;
      for (let s = 0; s < 1800; s += dt) {
        const now = byId(animalsAt(START + s * 1000, ctx({ bounds, ...extra(s) })));
        if (last)
          for (const id of Object.keys(now)) {
            const gx = ((now[id].x - last[id].x) * 2100) / dt;
            const gy = ((now[id].depth - last[id].depth) * 185 * 2.4) / dt;
            if (now[id].pose !== 'walk' || Math.hypot(gx, gy) < 20) continue;
            walking++;
            if (Math.abs(wrap(Math.atan2(gy, gx) - now[id].heading)) > 0.45) off++;
          }
        last = now;
      }
      expect(walking).toBeGreaterThan(2000);
      expect(off / walking).toBeLessThan(0.02);
    });
  }
});

describe('no animal turns round in one go, and the sheep face the way of the flock (DEC-152)', () => {
  const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
  const bounds = { xMin: 0.186, xMax: 0.814 };

  it('the sheep face their own ways and step at their own times, but go with the flock when it walks (DEC-156)', () => {
    let samples = 0;
    let spread = 0; // the three face well apart
    let together = 0; // all three walk at once
    let some = 0; // one or two walk
    let alike = 0; // of the three that walk at once, those that face about the same way
    for (let s = 0; s < 6 * 3600; s += 10) {
      const sheep = animalsAt(START + s * 1000, ctx({ bounds })).filter(
        (a) => a.kind === 'sheep' && a.pose !== 'lie',
      );
      if (sheep.length < 3) continue;
      samples++;
      const apart = (a, b) => Math.abs(wrap(a.heading - b.heading));
      if (sheep.some((a) => sheep.some((b) => apart(a, b) > 0.8))) spread++;
      const walking = sheep.filter((a) => a.pose === 'walk').length;
      if (walking === 3) {
        together++;
        if (sheep.every((a) => sheep.every((b) => apart(a, b) < 1.2))) alike++;
      } else if (walking > 0) some++;
    }
    expect(samples).toBeGreaterThan(1300);
    expect(spread / samples).toBeGreaterThan(0.2); // not all the same way: they look about
    expect(some).toBeGreaterThan(together); // one or two walk more often than all three: not in lockstep
    expect(together).toBeGreaterThan(5);
    expect(alike / together).toBeGreaterThan(0.6); // when the flock walks they go the same way (a sheep's own step may be one of the three)
  });

  it('the sheep keep together: each stays near its place about the flock', () => {
    let far = 0;
    let samples = 0;
    for (let s = 0; s < 3 * 3600; s += 10) {
      const sheep = animalsAt(START + s * 1000, ctx({ bounds })).filter(
        (a) => a.kind === 'sheep' && a.pose !== 'lie',
      );
      if (sheep.length < 3) continue;
      const cx = sheep.reduce((sum, a) => sum + a.x, 0) / sheep.length;
      const cd = sheep.reduce((sum, a) => sum + a.depth, 0) / sheep.length;
      for (const a of sheep) {
        samples++;
        if (Math.hypot((a.x - cx) * 2100, (a.depth - cd) * 185 * 2.4) > 260) far++;
      }
    }
    expect(far / samples).toBeLessThan(0.02);
  });

  it('what the eye sees of the heading, at a turn speed it can follow, never goes over a third of a circle in two seconds, hardly ever', () => {
    // What `Animal3D` does with the heading: it comes round at 1.1 radians a second at the most (TURN_SPEED).
    const rate = 1.1;
    const seen = {};
    const window = {};
    let frames = 0;
    let over = 0;
    for (let s = 0; s < 3 * 3600; s += 0.2) {
      for (const a of animalsAt(START + s * 1000, ctx({ bounds }))) {
        const was = seen[a.id] ?? a.heading;
        const gap = wrap(a.heading - was);
        seen[a.id] = wrap(was + Math.sign(gap) * Math.min(Math.abs(gap), rate * 0.2));
        const list = (window[a.id] ??= []);
        list.push(seen[a.id]);
        if (list.length <= 10) continue;
        frames++;
        if (Math.abs(wrap(list[10] - list[0])) > (2 * Math.PI) / 3 + 0.05) over++;
        list.shift();
      }
    }
    // The three sheep turn with the flock, so one turn of the flock is three here.
    expect(over / frames).toBeLessThan(0.0008);
  });
});
