// How the crabs of the reef walk (DEC-120). Pure functions on plain objects, so they can be unit-tested; Crabs.js
// draws them. A crab is scenery: it is not saved, ignores fish, food and the pointer, and changes no game numbers.
// It gets out of the way of the stingray when that is low.
// It walks sideways in bursts of about a second and rests 2 to 8 seconds in between; a click on it makes it scuttle
// a few steps away from the click. Positions and speeds are in units (a unit is height / 320), times in seconds.

import { makeRng } from '../../../shared/rng.js';
import { visual } from './visualConfig.js';

const cfg = visual.crab;

/** One crab, or two: decided by the tank's seed, so the tank has the same crabs on every launch. */
export function crabCountFor(seed) {
  return makeRng((seed ^ 0x3c6ef372) >>> 0).next() < cfg.secondCrab ? 2 : 1;
}

/**
 * @param {number} seed  the tank's decor seed
 * @param {number} index  which crab
 * @param {number} widthUnits  the width of the tank in units
 * @returns {{rng: ReturnType<typeof makeRng>, x: number, dir: 1|-1, mode: 'rest'|'walk'|'scuttle', timer: number, speed: number, steps: number}}
 */
export function createCrab(seed, index, widthUnits) {
  const rng = makeRng(((seed ^ 0x1b873593) + index * 0x9e3779b1) >>> 0);
  const span = Math.max(0, widthUnits - 2 * cfg.margin);
  return {
    rng,
    // The first crab starts in the left half, a second one in the right half.
    x: cfg.margin + span * (index % 2 ? rng.range(0.55, 0.85) : rng.range(0.15, 0.45)),
    dir: rng.next() < 0.5 ? -1 : 1,
    mode: 'rest',
    // The first rest is short, so a crab is seen moving soon after the tank opens.
    timer: rng.range(0.5, 2),
    speed: 0,
    steps: 0,
  };
}

const startWalk = (crab) => {
  const { rng } = crab;
  if (rng.next() >= cfg.keepDirection) crab.dir = -crab.dir;
  crab.mode = 'walk';
  crab.timer = rng.range(cfg.walkSeconds[0], cfg.walkSeconds[1]);
  crab.speed = rng.range(cfg.speed[0], cfg.speed[1]);
};

const startRest = (crab) => {
  crab.mode = 'rest';
  crab.timer = crab.rng.range(cfg.restSeconds[0], cfg.restSeconds[1]);
  crab.speed = 0;
};

/** Advances a crab by `dt` seconds inside a tank `widthUnits` wide. Never leaves the margins. */
export function stepCrab(crab, dt, widthUnits) {
  const left = cfg.margin;
  const right = Math.max(left, widthUnits - cfg.margin);
  let remaining = dt;
  // A long frame (the tank was paused) may pass several changes of mode.
  for (let guard = 0; remaining > 0 && guard < 8; guard++) {
    const slice = Math.min(remaining, crab.timer);
    if (crab.mode !== 'rest') {
      crab.x += crab.dir * crab.speed * slice;
      if (crab.x <= left || crab.x >= right) {
        crab.x = Math.min(right, Math.max(left, crab.x));
        if (crab.mode === 'scuttle') {
          // A scuttle ends at the wall: it never runs back towards the click.
          startRest(crab);
          remaining -= slice;
          continue;
        }
        // A walking crab turns round at the side and goes on.
        crab.dir = crab.x <= left ? 1 : -1;
      }
    }
    crab.timer -= slice;
    remaining -= slice;
    if (crab.timer > 1e-9) continue;
    if (crab.mode === 'walk') startRest(crab);
    else if (crab.mode === 'scuttle' && crab.steps > 1) {
      crab.steps--;
      crab.timer = cfg.scuttleSeconds;
    } else if (crab.mode === 'scuttle') startRest(crab);
    else startWalk(crab);
  }
  // Keeps it inside after a resize that made the tank narrower.
  crab.x = Math.min(right, Math.max(left, crab.x));
}

/** A click at `fromX` (units): the crab runs a few quick steps away from it. */
export function scuttle(crab, fromX) {
  crab.dir = crab.x >= fromX ? 1 : -1;
  crab.mode = 'scuttle';
  crab.steps = cfg.scuttleSteps;
  crab.timer = cfg.scuttleSeconds;
  crab.speed = (cfg.speed[0] + cfg.speed[1]) * 0.5 * cfg.scuttleSpeed;
}

/** The stingray is low at `rayX` (units): a crab in its way scuttles off, so the two do not overlap (DEC-198). */
export function keepOff(crab, rayX, widthUnits) {
  if (Math.abs(crab.x - rayX) >= cfg.rayGap) return;
  const right = widthUnits - cfg.margin;
  const hasRoom = (side) => {
    const clear = rayX + side * cfg.rayGap;
    return clear >= cfg.margin && clear <= right;
  };
  let dir = crab.x >= rayX ? 1 : -1;
  // With no room for it between the stingray and that side, it would stay under it: it runs past, to the open sand.
  // On a narrow tank neither side may have room: it keeps to its own side and waits at the end of the sand.
  if (!hasRoom(dir) && hasRoom(-dir)) dir = -dir;
  if (dir > 0 ? crab.x >= right : crab.x <= cfg.margin) return;
  if (crab.mode === 'scuttle' && crab.dir === dir) return;
  scuttle(crab, crab.x - dir);
}

/** True while the legs are moving. */
export const isMoving = (crab) => crab.mode !== 'rest';
