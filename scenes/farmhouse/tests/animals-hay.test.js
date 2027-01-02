import { describe, expect, it } from 'vitest';
import {
  FIELD,
  HAY,
  animalsAt,
  canScatter,
  depthScale,
  gatherSeconds,
  haySpotAt,
  hayWeight,
} from '../game/animals.js';
import { START, byId, ctx } from './animals-helpers.js';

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
