// How the little stingray gets about (DEC-121). Pure functions on plain objects, so they can be unit-tested;
// Stingray.js draws it. It is scenery, like the crab: not saved or fed, ignores fish, food and the pointer and changes
// no game numbers. It lies on the sand, then glides a stretch just above it, turning round in an arc; a click makes it
// take off. Positions and speeds are in units (a unit is height / 320), times in seconds, angles in radians.

import { makeRng } from '../../../shared/rng.js';
import { visual } from './visualConfig.js';

const cfg = visual.ray;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const span = (widthUnits) => {
  const left = cfg.margin;
  return { left, right: Math.max(left, widthUnits - cfg.margin) };
};

/**
 * @param {number} seed  the tank's decor seed
 * @param {number} widthUnits  the width of the tank in units
 */
export function createRay(seed, widthUnits) {
  const rng = makeRng((seed ^ 0x7f4a7c15) >>> 0);
  const { left, right } = span(widthUnits);
  const dir = rng.next() < 0.5 ? -1 : 1;
  return {
    rng,
    x: left + (right - left) * rng.range(0.2, 0.8),
    target: 0,
    dir,
    yaw: dir > 0 ? 0 : Math.PI,
    lift: 0, // height above where it rests
    speed: 0,
    /** @type {'rest'|'glide'|'flee'} */
    mode: 'rest',
    // The first rest is short, so the ray is seen moving soon after the tank opens.
    timer: rng.range(2, 5),
    phase: rng.range(0, Math.PI * 2),
    flap: 0,
  };
}

/** Somewhere at least a quarter of the sand away, on either side. */
function chooseTarget(ray, widthUnits) {
  const { left, right } = span(widthUnits);
  let target = ray.x;
  for (let i = 0; i < 6; i++) {
    target = ray.rng.range(left, right);
    if (Math.abs(target - ray.x) > (right - left) * 0.25) break;
  }
  ray.target = target;
  ray.dir = target >= ray.x ? 1 : -1;
}

/** A click at `fromX` (units): it takes off and glides away from it. */
export function startle(ray, fromX, widthUnits) {
  const { left, right } = span(widthUnits);
  let away = ray.x >= fromX ? 1 : -1;
  // With its back to a side of the tank, it leaves the other way.
  if ((away > 0 && right - ray.x < cfg.fleeRoom) || (away < 0 && ray.x - left < cfg.fleeRoom))
    away = -away;
  ray.dir = away;
  ray.target = clamp(ray.x + away * ray.rng.range(cfg.fleeRoom, cfg.fleeRoom * 2.5), left, right);
  ray.mode = 'flee';
}

/** Advances the ray by `dt` seconds in a tank `widthUnits` wide. It never leaves the margins. */
export function stepRay(ray, dt, widthUnits) {
  const { left, right } = span(widthUnits);
  let wantedSpeed = 0;
  let wantedLift = 0;
  if (ray.mode === 'rest') {
    ray.timer -= dt;
    if (ray.timer <= 0) {
      ray.mode = 'glide';
      chooseTarget(ray, widthUnits);
    }
  } else {
    const fleeing = ray.mode === 'flee';
    // Measured along the way it goes, so a long step that passes the spot still ends the glide.
    const toGo = (ray.target - ray.x) * ray.dir;
    // It settles over the last stretch.
    const near = clamp(toGo / cfg.settle, 0, 1);
    wantedSpeed = (fleeing ? cfg.fleeSpeed : cfg.speed) * (0.25 + 0.75 * near);
    wantedLift = (fleeing ? cfg.fleeLift : cfg.lift) * near;
    if (toGo < cfg.arrive) {
      ray.mode = 'rest';
      ray.timer = ray.rng.range(cfg.restSeconds[0], cfg.restSeconds[1]);
    }
  }
  ray.speed += (wantedSpeed - ray.speed) * ease(ray.mode === 'flee' ? 4 : 1.5, dt);
  ray.lift += (wantedLift - ray.lift) * ease(1.6, dt);

  // Turning round goes past the viewer, and takes a moment: it never flips.
  const goal = ray.dir > 0 ? 0 : Math.PI;
  let turn = wrap(goal - ray.yaw);
  if (Math.abs(turn) > 3) turn = Math.abs(turn) * (Math.cos(ray.yaw) >= 0 ? 1 : -1);
  const rate = ray.mode === 'flee' ? cfg.fleeTurn : cfg.turn;
  ray.yaw = wrap(ray.yaw + clamp(turn, -rate * dt, rate * dt));

  ray.x = clamp(ray.x + Math.cos(ray.yaw) * ray.speed * dt, left, right);
  // The wings: a slow ripple while it lies, wide beats while it swims.
  const effort = clamp(ray.speed / cfg.speed, 0, 1.6);
  ray.flap += (0.12 + 0.88 * Math.min(1, effort) - ray.flap) * ease(2, dt);
  ray.phase = (ray.phase + dt * (1.2 + 4 * effort)) % (Math.PI * 200);
  return ray;
}
