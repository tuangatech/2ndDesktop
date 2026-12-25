// A route on the ground for an animal that walks: a list of steps (walk to a point, stand a while) turned into where it is, which
// way it faces, how fast it goes and how far it has walked at any second of its visit (docs/scenes/lake-cast.md). Pure: the
// route is built once from numbers, and `at(s)` is a function of the second only, so a pause or a jump of the clock changes
// nothing. Distances are centimetres on the ground: x to the right, z towards the viewer; a heading of 0 is to the right and a
// quarter turn is towards the viewer.
import { clamp01, smooth, wrapPi } from '../../../shared/math.js';

/**
 * @typedef {object} Step
 * @property {[number, number]} [walk]  go to this point
 * @property {number} [speed]  cm a second (a walk)
 * @property {number} [stay]  stand this many seconds (a stay)
 * @property {number} [face]  the heading to turn to in a stay (the next walk's direction if left out)
 * @property {string} [mode]  what it does on the way or while it stays (the scene reads it)
 */

/** The share of a walk's time that it takes to get up to speed, and to slow down again, in seconds. */
const RAMP = 0.9;

/**
 * @param {[number, number]} start  where it begins
 * @param {number} heading  the way it faces at the start
 * @param {Step[]} steps
 */
export function createRoute(start, heading, steps) {
  const segments = [];
  let at = [...start];
  let t = 0;
  let walked = 0;
  let facing = heading;
  steps.forEach((step, i) => {
    if (step.walk) {
      const dx = step.walk[0] - at[0];
      const dz = step.walk[1] - at[1];
      const length = Math.hypot(dx, dz);
      const ramp = Math.min(RAMP, length / step.speed / 2);
      const duration = length / step.speed + ramp;
      const direction = Math.atan2(dz, dx);
      segments.push({
        kind: 'walk',
        t0: t,
        t1: t + duration,
        from: [...at],
        to: [...step.walk],
        length,
        speed: step.speed,
        ramp,
        direction,
        turnFrom: facing,
        before: walked,
        mode: step.mode ?? 'walk',
      });
      t += duration;
      walked += length;
      at = [...step.walk];
      facing = direction;
    } else {
      // it turns to face where it will go next (or the way it was told to) in the first moments of the stay
      let face = step.face;
      if (face === undefined) {
        const next = steps.slice(i + 1).find((s) => s.walk);
        face = next ? Math.atan2(next.walk[1] - at[1], next.walk[0] - at[0]) : facing;
      }
      segments.push({
        kind: 'stay',
        t0: t,
        t1: t + step.stay,
        from: [...at],
        to: [...at],
        length: 0,
        speed: 0,
        direction: face,
        turnFrom: facing,
        before: walked,
        mode: step.mode ?? 'stay',
      });
      t += step.stay;
      facing = face;
    }
  });
  const duration = t;

  return {
    duration,
    segments,
    /**
     * @param {number} s  seconds into the route
     * @returns {{x: number, z: number, heading: number, speed: number, walked: number, mode: string, step: number, local: number, left: number}}
     *   `local` is the seconds into the step it is in and `left` the seconds still to go in it
     */
    at(s) {
      const time = Math.max(0, Math.min(duration, s));
      let index = segments.findIndex((g) => time < g.t1);
      if (index < 0) index = segments.length - 1;
      const g = segments[index];
      const local = time - g.t0;
      const left = g.t1 - time;
      if (g.kind === 'stay') {
        const turn = smooth(clamp01(local / Math.min(1.6, Math.max(0.4, g.t1 - g.t0))));
        return {
          x: g.from[0],
          z: g.from[1],
          heading: g.turnFrom + wrapPi(g.direction - g.turnFrom) * turn,
          speed: 0,
          walked: g.before,
          mode: g.mode,
          step: index,
          local,
          left,
        };
      }
      const T = g.t1 - g.t0;
      const r = g.ramp;
      let d;
      let v;
      if (local < r) {
        d = (g.speed * local * local) / (2 * r);
        v = (g.speed * local) / r;
      } else if (local > T - r) {
        const rest = T - local;
        d = g.length - (g.speed * rest * rest) / (2 * r);
        v = (g.speed * rest) / r;
      } else {
        d = (g.speed * r) / 2 + g.speed * (local - r);
        v = g.speed;
      }
      const k = g.length === 0 ? 0 : Math.min(1, d / g.length);
      return {
        x: g.from[0] + (g.to[0] - g.from[0]) * k,
        z: g.from[1] + (g.to[1] - g.from[1]) * k,
        // it comes round to the line of the walk over its first moments (a corner is never a jump)
        heading: g.turnFrom + wrapPi(g.direction - g.turnFrom) * smooth(clamp01(local / 1.4)),
        speed: v,
        walked: g.before + d,
        mode: g.mode,
        step: index,
        local,
        left,
      };
    },
  };
}
