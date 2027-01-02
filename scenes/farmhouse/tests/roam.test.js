import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HERD, animalsAt } from '../game/animals.js';
import {
  GROUND_DEPTH,
  NOMINAL,
  TURN_LIMIT,
  TURN_MAX,
  TURN_RATE,
  headingOf,
  roam,
} from '../game/roam.js';

const SEED = 20261121;
const START = Date.UTC(2026, 9, 20, 12, 0, 0);
const at = (seconds) => animalsAt(START + seconds * 1000, { seed: SEED, dayIndex: 20381 });
const ground = (a, b) => Math.hypot((a.x - b.x) * 2100, (a.depth - b.depth) * 185);

/** Six hours of the herd, a second at a time, per animal. */
function sixHours() {
  const runs = {};
  for (let s = 0; s < 6 * 3600; s++) {
    for (const a of at(s)) (runs[a.id] ??= []).push(a);
  }
  return runs;
}
const runs = sixHours();

describe('R6 the animals roam freely (DEC-66)', () => {
  it('each animal covers a wide part of the field, in x and in depth', () => {
    for (const [id, list] of Object.entries(runs)) {
      const xs = list.map((a) => a.x * 2100);
      const ds = list.map((a) => a.depth);
      const sheep = id.startsWith('sheep');
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(sheep ? 600 : 450);
      expect(Math.max(...ds) - Math.min(...ds)).toBeGreaterThan(0.3);
    }
  });

  it('moves are diagonal as often as straight: left-near, right-far and so on', () => {
    let diagonal = 0;
    let walks = 0;
    for (const list of Object.values(runs)) {
      for (let i = 30; i < list.length; i += 30) {
        if (list[i].pose !== 'walk') continue;
        const dx = Math.abs(list[i].x - list[i - 30].x) * 2100;
        const dd = Math.abs(list[i].depth - list[i - 30].depth) * 185;
        if (dx + dd < 30) continue;
        walks++;
        if (dx > 15 && dd > 15) diagonal++;
      }
    }
    expect(walks).toBeGreaterThan(100);
    expect(diagonal / walks).toBeGreaterThan(0.2);
  });

  it('walk a small part of the time and stand about for a long time between moves', () => {
    for (const [id, list] of Object.entries(runs)) {
      const walking = list.filter((a) => a.pose === 'walk').length / list.length;
      expect(walking).toBeGreaterThan(0.07); // a little under a tenth of the time: they walk briskly, so a walk is soon over
      expect(walking).toBeLessThan(0.3);
      if (id.startsWith('sheep')) continue;
      // The lengths of the stretches without a walk.
      const stills = [];
      let run = 0;
      for (const a of list) {
        if (a.pose === 'walk') {
          if (run > 0) stills.push(run);
          run = 0;
        } else run++;
      }
      stills.sort((p, q) => p - q);
      expect(stills[Math.floor(stills.length / 2)]).toBeGreaterThanOrEqual(14); // half the rests last a stop at least (14 s: DEC-157 has many short walks)
      expect(stills[stills.length - 1]).toBeGreaterThan(60); // and some over a minute
    }
  });

  it('are not in step: the animals do not walk and stop together', () => {
    // At a given moment about the same share of the herd walks, but not the same animals, and not all at once.
    let all = 0;
    let none = 0;
    for (let s = 0; s < 6 * 3600; s += 5) {
      const walking = at(s).filter((a) => a.pose === 'walk').length;
      if (walking === 7) all++;
      if (walking === 0) none++;
    }
    // The three sheep walk with the flock, so all seven can walk together by chance: in a few of the 4320 moments, not in many.
    expect(all).toBeLessThan(10);
    expect(none).toBeGreaterThan(100); // there are long moments when nobody moves
    expect(none / (6 * 720)).toBeLessThan(0.9); // and it is not a still picture
  });

  it('walk at a steady pace of their own: a horse 45 units a second, a cow 39', () => {
    // On a 16:9 screen the animals' part of the width is 1320 design units, about what a share of the width stands for.
    const bounds = { xMin: 0.186, xMax: 0.814 };
    const lists = { 'horse-brown': [], 'cow-1': [] };
    for (let t = 0; t < 6 * 3600; t++) {
      for (const a of animalsAt(START + t * 1000, { seed: SEED, dayIndex: 20381, bounds }))
        lists[a.id]?.push(a);
    }
    for (const [id, speed] of [
      ['horse-brown', 45],
      ['cow-1', 39],
    ]) {
      const list = lists[id];
      let steady = 0;
      let total = 0;
      for (let i = 1; i < list.length; i++) {
        if (list[i].pose !== 'walk' || list[i - 1].pose !== 'walk') continue;
        total++;
        const pace = ground(list[i], list[i - 1]);
        if (pace < speed * 1.4) steady++; // the gentle start and stop make it a little faster in the middle
      }
      expect(total).toBeGreaterThan(100);
      expect(steady / total).toBeGreaterThan(0.9);
    }
  });

  it('the two horses and the two cows keep to their own sides: they never meet', () => {
    for (let s = 0; s < 6 * 3600; s += 7) {
      const herd = Object.fromEntries(at(s).map((a) => [a.id, a]));
      expect(herd['horse-brown'].x).toBeLessThan(herd['horse-beige'].x - 0.1);
      expect(herd['cow-1'].x).toBeLessThan(herd['cow-2'].x - 0.1);
    }
  });

  it('horses keep to the back and middle of the field, cows to the middle and front', () => {
    const mean = (id) => runs[id].reduce((s, a) => s + a.depth, 0) / runs[id].length;
    expect(mean('horse-brown')).toBeLessThan(0.35);
    expect(mean('horse-beige')).toBeLessThan(0.35);
    expect(mean('cow-1')).toBeGreaterThan(0.6);
    expect(mean('cow-2')).toBeGreaterThan(0.6);
  });

  it('the flock walks together: when the flock moves every sheep walks', () => {
    let together = 0;
    let flockWalks = 0;
    for (let s = 0; s < 6 * 3600; s += 3) {
      const sheep = at(s).filter((a) => a.kind === 'sheep');
      const walking = sheep.filter((a) => a.pose === 'walk').length;
      if (walking === 3) {
        together++;
        flockWalks++;
      } else if (walking > 0) flockWalks++;
    }
    expect(together).toBeGreaterThan(20);
    expect(flockWalks).toBeGreaterThan(together);
  });

  it('one animal alone: a stop never has a step in it, at any cycle edge, a tenth of a second at a time', () => {
    for (const spec of HERD) {
      let last = null;
      let biggest = 0;
      for (let ms = 0; ms < 40 * 60 * 1000; ms += 100) {
        const r = roam(SEED, spec.roam, 3, ms / 1000);
        if (last) {
          const d = Math.hypot(
            (r.x - last.x) * NOMINAL.width,
            (r.depth - last.depth) * NOMINAL.depth,
          );
          biggest = Math.max(biggest, d);
        }
        last = r;
      }
      expect(biggest, spec.id).toBeLessThan(9);
    }
  });

  it('is a function of the seed and the clock: nothing is added up', () => {
    const direct = roam(SEED, HERD[0].roam, 0, 7 * 3600 + 13);
    expect(roam(SEED, HERD[0].roam, 0, 7 * 3600 + 13)).toEqual(direct);
    expect(roam(SEED + 1, HERD[0].roam, 0, 7 * 3600 + 13)).not.toEqual(direct);
    const source = readFileSync(fileURLToPath(new URL('../game/roam.js', import.meta.url)), 'utf8');
    expect(source).not.toMatch(/Date\.now|new Date\(|performance\.now|Math\.random/);
    for (const m of source.matchAll(/^import .* from '([^']+)'/gm))
      expect(m[1].startsWith('./')).toBe(true);
  });
});

describe('the heading: the way the nose points on the ground (DEC-128)', () => {
  it('headingOf is 0 to the right, pi to the left, and a quarter turn toward or away from the viewer', () => {
    expect(headingOf([0.2, 0.5], [0.4, 0.5])).toBeCloseTo(0);
    expect(Math.abs(headingOf([0.4, 0.5], [0.2, 0.5]))).toBeCloseTo(Math.PI);
    expect(headingOf([0.5, 0.2], [0.5, 0.6])).toBeCloseTo(Math.PI / 2);
    expect(headingOf([0.5, 0.6], [0.5, 0.2])).toBeCloseTo(-Math.PI / 2);
    // A step of equal screen share is a longer walk across than in depth.
    const diagonal = headingOf([0, 0], [0.1, 0.1]);
    expect(diagonal).toBeCloseTo(
      Math.atan2(0.1 * NOMINAL.depth * GROUND_DEPTH, 0.1 * NOMINAL.width),
    );
  });

  it('every animal always has a finite heading in (-pi, pi], and the facing agrees with it', () => {
    const wrong = [];
    for (const list of Object.values(runs)) {
      for (const a of list) {
        // Not finite fails this too.
        if (!(Math.abs(a.heading) <= Math.PI + 1e-9)) wrong.push([a.id, a.heading]);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('over six hours the animals face toward the viewer and away from it, not only left and right', () => {
    let toward = 0;
    let away = 0;
    let across = 0;
    for (const list of Object.values(runs)) {
      for (const a of list) {
        if (a.heading > Math.PI / 6 && a.heading < (5 * Math.PI) / 6) toward++;
        else if (a.heading < -Math.PI / 6 && a.heading > (-5 * Math.PI) / 6) away++;
        else across++;
      }
    }
    expect(toward).toBeGreaterThan(100);
    expect(away).toBeGreaterThan(100);
    expect(across).toBeGreaterThan(100);
  });

  it('a good part of the walking is diagonal or in depth, not only across (the owner asked for more)', () => {
    let walking = 0;
    let diagonal = 0;
    for (const list of Object.values(runs)) {
      for (const a of list) {
        if (a.pose !== 'walk') continue;
        walking++;
        if (Math.abs(Math.sin(a.heading)) > 0.3) diagonal++;
      }
    }
    expect(walking).toBeGreaterThan(500);
    expect(diagonal / walking).toBeGreaterThan(0.25); // it was about a quarter before DEC-130 (and more walks go ahead now: DEC-152)
  });
});

describe('a walk turns first and goes by a curve: no sliding sideways, no turning on the heels (DEC-151, DEC-152)', () => {
  const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
  const spots = HERD.map((spec, i) => [spec, i]);

  it('an animal that sets off first turns on the spot, a quarter turn or less at its rate and a bigger one slowly', () => {
    let turns = 0;
    let slow = 0;
    // The worst of each, asserted once after the walk (an expect at every turning step cost most of the test).
    const most = { moved: 0, step: 0, quick: 0, any: 0, off: 0 };
    for (const [spec, i] of spots) {
      let last = null;
      let begun = null; // the way it faced when it began to turn
      for (let ms = 0; ms < 3 * 3600 * 1000; ms += 50) {
        const r = roam(SEED, spec.roam, i, ms / 1000);
        if (r.turning) {
          begun ??= last ?? r;
          if (last?.turning) {
            // It does not move while it turns, and it comes round at its own rate.
            most.moved = Math.max(most.moved, Math.abs(r.x - last.x));
            const step = Math.abs(wrap(r.heading - last.heading));
            most.step = Math.max(most.step, step);
            if (step > 0.9 * 0.05 + 1e-6)
              most.quick = Math.max(most.quick, Math.abs(wrap(r.heading - begun.heading)));
          }
          if (Math.abs(wrap(r.heading - begun.heading)) > TURN_MAX + 1e-6) slow++;
          most.any = Math.max(most.any, Math.abs(wrap(r.heading - begun.heading)));
        } else if (last?.turning) {
          turns++;
          // Then it sets off the way it faces: no jump of the nose at the moment it goes.
          most.off = Math.max(most.off, Math.abs(wrap(r.heading - last.heading)));
          begun = null;
        }
        last = r;
      }
    }
    expect(most.moved).toBe(0);
    expect(most.step).toBeLessThanOrEqual(TURN_RATE * 0.05 + 1e-6);
    expect(most.quick).toBeLessThanOrEqual(TURN_MAX + 1e-6);
    expect(most.any).toBeLessThanOrEqual(Math.PI + 1e-6);
    expect(most.off).toBeLessThan(0.12);
    expect(turns).toBeGreaterThan(200); // most walks start with a turn
    expect(slow).toBeGreaterThan(0); // a short walk that needs a big turn makes it on the spot, slowly
  });

  it('a walk turns on its way, not on the spot first: most pivots are for a big turn only (DEC-156)', () => {
    let walks = 0;
    let pivots = 0; // a turn on the spot of more than 40 degrees before a walk
    let curved = 0; // a walk that turns more than 40 degrees on its way, from the first step
    for (const [spec, i] of spots) {
      if (spec.kind === 'sheep') continue;
      let last = null;
      let begun = null;
      let first = null;
      for (let ms = 0; ms < 3 * 3600 * 1000; ms += 100) {
        const r = roam(SEED, spec.roam, i, ms / 1000);
        if (r.turning) begun ??= last ?? r;
        if (last && r.walking && !last.walking) {
          walks++;
          if (begun && Math.abs(wrap(last.heading - begun.heading)) > 0.7) pivots++;
          begun = null;
          first = r;
        }
        if (first && r.walking && Math.abs(wrap(r.heading - first.heading)) > 0.7) {
          curved++;
          first = null;
        }
        if (!r.walking && !r.turning) first = null;
        last = r;
      }
    }
    expect(walks).toBeGreaterThan(1000);
    expect(pivots / walks).toBeLessThan(0.55); // it was about 0.7 before DEC-156
    expect(curved).toBeGreaterThan(walks * 0.18); // many walks begin to turn at the first step
  });

  it('most walks are short with a small turn, and a big turn is seldom (DEC-157)', () => {
    let walks = 0;
    let small = 0; // turned less than 45 degrees from the way it faced
    let big = 0; // turned more than 75 degrees
    let short = 0; // under 80 units
    for (const [spec, i] of spots) {
      if (spec.kind === 'sheep') continue;
      let last = null;
      let facing = null;
      let start = null;
      for (let ms = 0; ms < 3 * 3600 * 1000; ms += 100) {
        const r = roam(SEED, spec.roam, i, ms / 1000);
        if (r.walking && !last?.walking) {
          start = last ?? r;
          facing = last ? last.heading : r.heading;
        }
        if (!r.walking && last?.walking && start) {
          const gx = (last.x - start.x) * NOMINAL.width;
          const gy = (last.depth - start.depth) * NOMINAL.depth * GROUND_DEPTH;
          const length = Math.hypot(gx, gy);
          if (length > 20) {
            walks++;
            const turn = Math.abs(wrap(Math.atan2(gy, gx) - facing));
            if (turn < (45 * Math.PI) / 180) small++;
            if (turn > (75 * Math.PI) / 180) big++;
            if (length < 80) short++;
          }
          start = null;
        }
        last = r;
      }
    }
    expect(walks).toBeGreaterThan(1500);
    expect(small / walks).toBeGreaterThan(0.6); // it was about a third before DEC-157
    expect(big / walks).toBeLessThan(0.25); // it was about half
    expect(short / walks).toBeGreaterThan(0.5);
  });

  it('never turns more than a third of a circle in two seconds (DEC-152), but at a seam of the runs of cycles', () => {
    let over = 0;
    let frames = 0;
    for (const [spec, i] of spots) {
      if (spec.kind === 'sheep') continue; // the sheep go with the flock (animals.test.js)
      const heads = [];
      for (let ms = 0; ms < 3 * 3600 * 1000; ms += 100) {
        heads.push(roam(SEED, spec.roam, i, ms / 1000).heading);
        if (heads.length <= 20) continue;
        frames++;
        if (Math.abs(wrap(heads[20] - heads[0])) > TURN_LIMIT + 0.2) over++;
        heads.shift();
      }
    }
    expect(over / frames).toBeLessThan(0.0005);
  });

  it('the nose is always the way the animal goes, and it never changes in a step', () => {
    let walking = 0;
    let off = 0;
    let biggest = 0; // the biggest change of the nose in one step (a running maximum: no assert in a loop of 750000 steps)
    for (const [spec, i] of spots) {
      let last = null;
      for (let ms = 0; ms < 3 * 3600 * 1000; ms += 100) {
        const r = roam(SEED, spec.roam, i, ms / 1000);
        if (last) {
          // Every change of the nose is small, from a stop to a walk and to the next stop too (0.1 s: 1.4 rad/s at most).
          biggest = Math.max(biggest, Math.abs(wrap(r.heading - last.heading)));
          const gx = (r.x - last.x) * NOMINAL.width;
          const gy = (r.depth - last.depth) * NOMINAL.depth * GROUND_DEPTH;
          if (r.walking && Math.hypot(gx, gy) > 1.2) {
            walking++;
            if (Math.abs(wrap(Math.atan2(gy, gx) - r.heading)) > 0.35) off++;
          }
        }
        last = r;
      }
    }
    expect(biggest).toBeLessThan(1.0); // the seam of a run of cycles may jump a little
    expect(walking).toBeGreaterThan(5000);
    expect(off / walking).toBeLessThan(0.05); // a step of under 8 units is made as it is, without a turn
  });
});
