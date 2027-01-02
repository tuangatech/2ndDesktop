import { describe, expect, it } from 'vitest';
import {
  FIELD,
  HAY,
  HERD,
  animalsAt,
  canScatter,
  depthScale,
  gatherSeconds,
  haySpotAt,
  hayWeight,
} from '../game/animals.js';
import { HORSE_LIFT } from '../game/gait.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SEED = 20261121;
const START = Date.UTC(2026, 9, 20, 12, 0, 0);
const ctx = (extra = {}) => ({ seed: SEED, dayIndex: 20381, ...extra });
const at = (seconds, extra) => animalsAt(START + seconds * 1000, ctx(extra));
const byId = (animals) => Object.fromEntries(animals.map((a) => [a.id, a]));

describe('R6 the herd', () => {
  it('is always seven animals in three kinds: two horses (brown and beige), two cows and three sheep', () => {
    expect(HERD).toHaveLength(7);
    const count = (kind) => HERD.filter((a) => a.kind === kind).length;
    expect([count('horse'), count('cow'), count('sheep')]).toEqual([2, 2, 3]);
    expect(HERD.filter((a) => a.kind === 'horse').map((a) => a.coat)).toEqual(['brown', 'beige']);
    for (let s = 0; s < 3 * 3600; s += 97) expect(at(s)).toHaveLength(7);
    expect(new Set(at(0).map((a) => a.id)).size).toBe(7);
  });

  it('are only in the field in front of the fence, at every moment of a day, also at night and in a storm', () => {
    for (const still of [0, 1]) {
      for (let s = 0; s < 24 * 3600; s += 181) {
        for (const a of at(s, { still })) {
          expect(a.depth).toBeGreaterThanOrEqual(FIELD.depthMin);
          expect(a.depth).toBeLessThanOrEqual(FIELD.depthMax);
          expect(a.x).toBeGreaterThanOrEqual(FIELD.xMin);
          expect(a.x).toBeLessThanOrEqual(FIELD.xMax);
        }
      }
    }
  });

  it('stay out of the icon strip when the scene gives bounds', () => {
    for (let s = 0; s < 3600; s += 17) {
      for (const a of at(s, { bounds: { xMin: 0.2, xMax: 0.95 } }))
        expect(a.x).toBeGreaterThanOrEqual(0.2);
    }
  });
});

describe('R6 the horses and cows do not stand on each other on any screen shape', () => {
  // The homes are shares of the width that is on the screen (`bounds`), so the same spacing holds on 16:9, 4:3 and 21:9.
  // Half widths and heights of the pictures at scale 1, and how much of them may touch before it counts as an overlap.
  const HALF = { horse: 80, cow: 75 };
  const TALL = { horse: 120 + HORSE_LIFT, cow: 95 };
  const SHAPES = [
    { xMin: 0.186, xMax: 0.814 },
    { xMin: 0.3, xMax: 0.7 },
    { xMin: 0.12, xMax: 0.88 },
  ];
  it('a horse and a cow are almost never drawn on top of each other', () => {
    for (const bounds of SHAPES) {
      let samples = 0;
      let hits = 0;
      // A sample every five minutes: a stride of one, two or three minutes gave the same hit rates (0 and 1.5% against
      // limits of 5% and 12%), so the sweep is no looser for being five times shorter.
      for (let s = 0; s < 3 * 24 * 3600; s += 300) {
        samples++;
        const big = at(s, { bounds }).filter((a) => a.kind !== 'sheep');
        const hit = big.some((a, i) =>
          big.slice(i + 1).some((b) => {
            const dx = Math.abs(a.x - b.x) * 2100;
            const wide = (HALF[a.kind] * a.scale + HALF[b.kind] * b.scale) * 0.8;
            const front = a.depth > b.depth ? a : b;
            const dy = Math.abs(a.depth - b.depth) * 185;
            return dx < wide && dy < TALL[front.kind] * front.scale * 0.6;
          }),
        );
        if (hit) hits++;
      }
      expect(hits / samples).toBeLessThan(bounds.xMax - bounds.xMin < 0.5 ? 0.12 : 0.05); // a 4:3 window is crowded
    }
  });
});

describe('R7 near and far', () => {
  it('the size follows the depth: about 0.7 at the fence to 1.05 at the nearest they go', () => {
    expect(depthScale(0.35)).toBeCloseTo(0.85, 2); // the barn's depth: as it was
    expect(depthScale(FIELD.depthMax) / depthScale(FIELD.depthMin)).toBeGreaterThan(1.4);
    expect(depthScale(FIELD.depthMax) / depthScale(FIELD.depthMin)).toBeLessThan(1.7); // it was 2.3 before DEC-153
    for (const a of at(1234)) expect(a.scale).toBeCloseTo(depthScale(a.depth), 10);
    const all = Array.from({ length: 500 }, (_, i) => at(i * 173).map((a) => a.scale)).flat();
    expect(Math.min(...all)).toBeGreaterThanOrEqual(0.66);
    expect(Math.max(...all)).toBeLessThanOrEqual(1.1);
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(0.25); // they really use the depth
  });

  it('are listed back to front', () => {
    for (let s = 0; s < 2000; s += 53) {
      const depths = at(s).map((a) => a.depth);
      expect(depths).toEqual([...depths].sort((x, y) => x - y));
    }
  });

  it('face left or right only', () => {
    for (let s = 0; s < 5000; s += 41)
      for (const a of at(s)) expect(['left', 'right']).toContain(a.facing);
  });
});

describe('R8 behaviour', () => {
  it('graze, wander and stand, and all of them are seen over a day; only a sheep lies down (DEC-142)', () => {
    const poses = new Set();
    for (let s = 0; s < 6 * 3600; s += 7)
      for (const a of at(s)) {
        poses.add(a.pose);
        if (a.pose === 'lie') expect(a.kind).toBe('sheep');
        expect(a.lie > 0).toBe(a.pose === 'lie');
      }
    expect([...poses].sort()).toEqual(['graze', 'lie', 'stand', 'walk']);
  });

  it('a sheep lies down now and then where it stands, gets up, and walks back to the flock (DEC-142)', () => {
    let lying = 0;
    let samples = 0;
    let spells = 0;
    const was = {};
    for (let s = 0; s < 6 * 3600; s += 2) {
      for (const a of at(s).filter((b) => b.kind === 'sheep')) {
        samples++;
        if (a.pose === 'lie') lying++;
        const down = a.lie > 0;
        if (down && !was[a.id]) spells++;
        if (down && was[a.id]) {
          // It does not move while it is down.
          expect(Math.abs(a.x - was[a.id].x)).toBeLessThan(1e-9);
        }
        was[a.id] = down ? a : null;
      }
    }
    // Every now and then: some spells an hour, a small share of the time.
    expect(spells).toBeGreaterThan(6 * 3);
    expect(lying / samples).toBeGreaterThan(0.02);
    expect(lying / samples).toBeLessThan(0.2);
  });

  it('hay gets a lying sheep up', () => {
    let seen = false;
    for (let s = 0; s < 3 * 3600 && !seen; s += 5) {
      const sheep = at(s).find((a) => a.pose === 'lie' && a.lie === 1);
      if (!sheep) continue;
      seen = true;
      const ms = START + s * 1000;
      const hay = animalsAt(ms, ctx({ hayStartedAt: ms - 5000 })).find((a) => a.id === sheep.id);
      expect(hay.lie).toBe(0);
      expect(hay.pose).not.toBe('lie');
    }
    expect(seen).toBe(true);
  });

  it('are a function of the time and the seed: the same moment gives the same herd, another seed another herd', () => {
    expect(at(5000)).toEqual(at(5000));
    expect(animalsAt(START, ctx({ seed: 1 }))).not.toEqual(animalsAt(START, ctx({ seed: 2 })));
  });

  it('a gap of any length lands in the right place at once: nothing is added up frame by frame', () => {
    const direct = at(8 * 3600);
    let frames;
    for (let s = 0; s <= 8 * 3600; s += 600) frames = at(s); // a scene that ran, sampled
    expect(frames).toEqual(at(8 * 3600));
    expect(direct).toEqual(frames);
  });

  it('move continuously and slowly: no jump in a tenth of a second, and a walk is never faster than a trot', () => {
    // Ground covered, in design units (the field is 2100 wide and 185 deep). On a 16:9 screen the animals' part of the width
    // is 1320 units, what a share of the width stands for in the rules (`NOMINAL`); a wider screen makes the same walk longer.
    const bounds = { xMin: 0.186, xMax: 0.814 };
    const ground = (a, b) => Math.hypot((a.x - b.x) * 2100, (a.depth - b.depth) * 185);
    let last = byId(at(0, { bounds }));
    let fastest = 0;
    for (let ms = 100; ms <= 20 * 60 * 1000; ms += 100) {
      const now = byId(animalsAt(START + ms, ctx({ bounds })));
      for (const id of Object.keys(now)) {
        const d = ground(now[id], last[id]);
        fastest = Math.max(fastest, d / 0.1);
      }
      last = now;
    }
    // No jump and no walk faster than a trot: design units per second; a horse walks at 30, a flock at 26.
    expect(fastest).toBeLessThan(95);
  });

  it('the three sheep stay in a loose flock', () => {
    for (let s = 0; s < 3 * 3600; s += 113) {
      const sheep = at(s).filter((a) => a.kind === 'sheep');
      const xs = sheep.map((a) => a.x);
      const ds = sheep.map((a) => a.depth);
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.3);
      expect(Math.max(...ds) - Math.min(...ds)).toBeLessThan(0.5);
    }
  });

  it('at night and in a storm they stand still: they go to resting places, and all stand (the sheep lie, DEC-142)', () => {
    for (const a of at(0, { still: 1 })) expect(a.pose).toBe(a.kind === 'sheep' ? 'lie' : 'stand');
    // a resting herd does not move through the night: the same resting places all day
    const place = (animals) => animals.map(({ id, x, depth }) => ({ id, x, depth }));
    expect(place(at(0, { still: 1 }))).toEqual(place(at(6 * 3600, { still: 1 })));
    const calm = byId(at(100, { still: 0 }));
    const resting = byId(at(100, { still: 1 }));
    expect(Object.keys(calm).some((id) => calm[id].x !== resting[id].x)).toBe(true);
  });
});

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

describe('R12 Scatter hay', () => {
  const FIRST = START + 5000;
  const run = (s) => animalsAt(FIRST + s * 1000, ctx({ hayStartedAt: FIRST }));

  it('weight rises, holds for about a minute of eating, and falls', () => {
    expect(hayWeight(FIRST - 1000, FIRST)).toBe(0);
    expect(hayWeight(FIRST, null)).toBe(0);
    expect(hayWeight(FIRST + (HAY.gather / 2) * 1000, FIRST)).toBeGreaterThan(0.3);
    expect(hayWeight(FIRST + (HAY.gather / 2) * 1000, FIRST)).toBeLessThan(0.7);
    expect(hayWeight(FIRST + (HAY.gather + 30) * 1000, FIRST)).toBe(1);
    expect(HAY.eat).toBe(60);
    expect(hayWeight(FIRST + (HAY.gather + HAY.eat + HAY.leave) * 1000, FIRST)).toBe(0);
  });

  /** The three that come: the ones that are eating in the middle of the use. */
  const guestsOf = (startedAt) =>
    animalsAt(startedAt + (HAY.gather + 30) * 1000, ctx({ hayStartedAt: startedAt }))
      .filter((a) => a.pose === 'eat')
      .map((a) => a.id);
  /** A distance in the unit of the ring round the pile: 1 is on the ring, 0 is in the middle of the hay. */

  it('the closest horse, the closest cow and the closest sheep come and eat at the pile, the other four go on (DEC-112)', () => {
    const eating = run(HAY.gather + 30);
    const guests = eating.filter((a) => a.pose === 'eat');
    expect(guests.map((a) => a.kind).sort()).toEqual(['cow', 'horse', 'sheep']);
    for (const a of guests) {
      expect(Math.abs(a.x - HAY.spot[0])).toBeLessThan(0.15);
      expect(Math.abs(a.depth - HAY.spot[1])).toBeLessThan(0.15);
    }
    expect(new Set(guests.map((a) => `${a.x.toFixed(3)},${a.depth.toFixed(3)}`)).size).toBe(3); // not on each other
    // The four others are where they would be with no hay at all (none of them is in the way of the pile here).
    const others = byId(eating.filter((a) => a.pose !== 'eat'));
    const free = byId(animalsAt(FIRST + (HAY.gather + 30) * 1000, ctx()));
    expect(Object.keys(others)).toHaveLength(4);
    for (const id of Object.keys(others)) expect(others[id]).toEqual(free[id]);
    // They wander again afterwards, as if the hay had never been used.
    const after = run(HAY.gather + HAY.eat + HAY.leave + 120);
    expect(after).toEqual(
      animalsAt(FIRST + (HAY.gather + HAY.eat + HAY.leave + 120) * 1000, ctx()),
    );
  });

  it('those that come are the closest of their kind to the pile when it is put out', () => {
    for (let k = 0; k < 40; k++) {
      const started = START + 3600_000 + k * 61_000;
      const near = (kind) =>
        animalsAt(started, ctx())
          .filter((a) => a.kind === kind)
          .map((a) => ({
            id: a.id,
            d: Math.hypot((a.x - HAY.spot[0]) * 1300, (a.depth - HAY.spot[1]) * 185),
          }))
          .sort((a, b) => a.d - b.d)[0].id;
      expect(guestsOf(started).sort()).toEqual(['cow', 'horse', 'sheep'].map(near).sort());
    }
  });

  it('each one goes to its place, round the pile if need be, and ends with its mouth in the hay', () => {
    for (let k = 0; k < 80; k++) {
      const started = START + 7200_000 + k * 131_000;
      const guests = guestsOf(started);
      // One step of the herd for all the guests together (each was computed once for each guest).
      const tracks = Object.fromEntries(guests.map((id) => [id, []]));
      for (let ms = 0; ms <= HAY.gather * 1000; ms += 250) {
        const now = byId(animalsAt(started + ms, ctx({ hayStartedAt: started })));
        for (const id of guests) tracks[id].push(now[id]);
      }
      for (const id of guests) {
        const track = tracks[id];
        const end = track.at(-1);
        // It never moves away from where it is going, and does not keep turning round.
        let last = Math.hypot(track[0].x - end.x, (track[0].depth - end.depth) * 0.6);
        for (const a of track) {
          const now = Math.hypot(a.x - end.x, (a.depth - end.depth) * 0.6);
          expect(now).toBeLessThanOrEqual(last + 0.003);
          last = now;
        }
        // Its muzzle, so far in front of its hooves the way it faces, is in the pile (about 55 units each way at scale 1).
        const muzzle = { horse: 68, cow: 49, sheep: 32 }[end.kind];
        const across = ((end.x - HAY.spot[0]) * 2100) / end.scale + Math.cos(end.heading) * muzzle;
        expect(Math.abs(across)).toBeLessThan(40);
        const turns = track.filter((a, i) => i > 0 && a.facing !== track[i - 1].facing).length;
        expect(turns).toBeLessThanOrEqual(2);
      }
    }
  }, 30_000);

  it('they walk to the hay without a jump, from wherever they are', () => {
    const guests = guestsOf(FIRST);
    let last = byId(run(-0.1)); // a tenth of a second before, like every step after it
    for (let ms = 0; ms <= (HAY.gather + HAY.eat + HAY.leave) * 1000; ms += 100) {
      const now = byId(animalsAt(FIRST + ms, ctx({ hayStartedAt: FIRST })));
      for (const id of guests)
        expect(Math.hypot(now[id].x - last[id].x, now[id].depth - last[id].depth)).toBeLessThan(
          0.02,
        );
      last = now;
    }
  });

  it('nobody walks through the hay, and nobody rushes to it', () => {
    let passersBy = 0;
    // Collected and asserted once: an expect with its own message at every step cost seconds.
    const wading = [];
    const rushing = [];
    for (let k = 0; k < 60; k++) {
      const hayStartedAt = START + 1800_000 + k * 977_000;
      const haySpot = haySpotAt(0.15 + ((k * 37) % 70) / 100, 0.15 + ((k * 13) % 50) / 100);
      const context = ctx({ hayStartedAt, haySpot });
      context.hayGather = gatherSeconds(hayStartedAt, haySpot, context);
      // The pile as it is drawn, on the ground: about 50 units to each side of its middle and 20 to the front and back.
      const inHay = (a) =>
        Math.hypot(
          ((a.x - haySpot[0]) * 2100) / (50 * (depthScale(haySpot[1]) / depthScale(HAY.spot[1]))),
          ((a.depth - haySpot[1]) * 444) / 20,
        ) < 1;
      const under = animalsAt(hayStartedAt, ctx())
        .filter(inHay)
        .map((a) => a.id); // the hay is put down on it
      let last = byId(animalsAt(hayStartedAt, context));
      for (let s = 0.25; s <= context.hayGather + HAY.eat; s += 0.25) {
        const now = animalsAt(hayStartedAt + s * 1000, context);
        for (const a of now) {
          if (!under.includes(a.id) && inHay(a)) wading.push(`${a.id}, use ${k}, ${s} s`);
          const b = last[a.id];
          const speed = Math.hypot((a.x - b.x) * 2100, (a.depth - b.depth) * 444) / 0.25;
          if (!(speed < 150)) rushing.push(`${a.id}, use ${k}, ${s} s: ${speed}`);
        }
        last = byId(now);
        if (s % 1 === 0)
          passersBy += animalsAt(hayStartedAt + s * 1000, ctx()).filter(
            (a) => a.pose !== 'eat' && inHay(a) && !under.includes(a.id),
          ).length;
      }
    }
    expect(wading).toEqual([]);
    expect(rushing).toEqual([]);
    // the look means something: left to themselves, animals do cross these places
    expect(passersBy).toBeGreaterThan(0);
  }, 60_000);

  it('one that only passes walks round the pile and then stands: it does not creep with its legs walking', () => {
    let waited = 0;
    const crept = [];
    for (let k = 0; k < 60; k++) {
      const hayStartedAt = START + 1800_000 + k * 977_000;
      const haySpot = haySpotAt(0.15 + ((k * 37) % 70) / 100, 0.15 + ((k * 13) % 50) / 100);
      // With a barn, as the scene calls it.
      const barn = { door: [0.12, 0.3], shelter: 0 };
      const context = ctx({ hayStartedAt, haySpot, barn });
      context.hayGather = gatherSeconds(hayStartedAt, haySpot, context);
      const guests = animalsAt(hayStartedAt + (context.hayGather + 30) * 1000, context)
        .filter((a) => a.pose === 'eat')
        .map((a) => a.id);
      let last = byId(animalsAt(hayStartedAt, context));
      const creeping = {};
      for (let s = 0.5; s <= context.hayGather + HAY.eat; s += 0.5) {
        const now = animalsAt(hayStartedAt + s * 1000, context);
        const free = byId(animalsAt(hayStartedAt + s * 1000, ctx({ barn })));
        for (const a of now) {
          if (guests.includes(a.id)) continue;
          const b = last[a.id];
          const speed = Math.hypot((a.x - b.x) * 2100, (a.depth - b.depth) * 444) / 0.5;
          // Only what the hay changed: its own wandering may shuffle.
          const slow = a.pose === 'walk' && free[a.id].pose !== 'walk' && speed < 5;
          creeping[a.id] = slow ? (creeping[a.id] ?? 0) + 0.5 : 0;
          if (!(creeping[a.id] < 3)) crept.push(`${a.id}, use ${k}, ${s} s`);
          if (a.pose === 'stand' && free[a.id].pose === 'walk') waited += 0.5;
        }
        last = byId(now);
      }
    }
    expect(crept).toEqual([]);
    // the look means something: some did wait for their own path to come round
    expect(waited).toBeGreaterThan(0);
  }, 60_000);

  it('a second use is refused for half a minute after the first has finished eating', () => {
    expect(canScatter(FIRST, null)).toBe(true);
    expect(canScatter(FIRST + 10_000, FIRST)).toBe(false);
    expect(canScatter(FIRST + (HAY.gather + HAY.eat) * 1000, FIRST)).toBe(false);
    expect(canScatter(FIRST + (HAY.gather + HAY.eat + HAY.pause) * 1000 - 1, FIRST)).toBe(false);
    expect(canScatter(FIRST + (HAY.gather + HAY.eat + HAY.pause) * 1000, FIRST)).toBe(true);
  });
});

describe('the rules stay pure', () => {
  it('no file of game/ imports Pixi, the page or the host (only `shared/` and its own folder, since 2026-12-22)', () => {
    const dir = fileURLToPath(new URL('../game/', import.meta.url));
    for (const name of [
      'animals.js',
      'clockRules.js',
      'detour.js',
      'flowering.js',
      'hash.js',
      'season.js',
    ]) {
      const source = readFileSync(dir + name, 'utf8');
      const imports = [...source.matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1]);
      for (const from of imports)
        expect(from.startsWith('./') || from.startsWith('../../../shared/')).toBe(true);
      expect(source).not.toMatch(/Date\.now|new Date\(|performance\.now|Math\.random/);
    }
  });
});

describe('hay where it is asked for', () => {
  const bounds = { xMin: 0.04, xMax: 0.96 }; // a wide screen: the longest walks
  const corners = [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ].map(([x, depth]) => haySpotAt(x, depth, bounds));

  it('lies at the point asked for, or at the nearest one inside the field', () => {
    expect(haySpotAt(0.4, 0.3, bounds)).toEqual([0.4, 0.3]);
    for (const [x, depth] of corners) {
      expect(x).toBeGreaterThan(bounds.xMin);
      expect(x).toBeLessThan(bounds.xMax);
      expect(depth).toBeGreaterThan(FIELD.depthMin);
      expect(depth).toBeLessThan(FIELD.depthMax);
    }
  });

  it('three come to it wherever it lies, with more time when the walk is long', () => {
    let longest = 0;
    for (const haySpot of corners) {
      for (let k = 0; k < 60; k++) {
        const hayStartedAt = START + 3600_000 + k * 97_000;
        const context = ctx({ bounds });
        const hayGather = gatherSeconds(hayStartedAt, haySpot, context);
        longest = Math.max(longest, hayGather);
        expect(hayGather).toBeGreaterThanOrEqual(HAY.gather);
        expect(hayGather).toBeLessThan(35);
        const eating = animalsAt(
          hayStartedAt + (hayGather + 30) * 1000,
          ctx({ bounds, hayStartedAt, haySpot, hayGather }),
        ).filter((a) => a.pose === 'eat');
        expect(eating).toHaveLength(3);
        for (const a of eating) expect(Math.abs(a.x - haySpot[0])).toBeLessThanOrEqual(0.1);
      }
    }
    expect(longest).toBeGreaterThan(HAY.gather);
    expect(canScatter(START + (HAY.gather + HAY.eat + HAY.pause) * 1000, START, longest)).toBe(
      false,
    );
  });
});
