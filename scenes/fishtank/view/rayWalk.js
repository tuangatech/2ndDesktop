// How the little stingray gets about (DEC-121). Pure functions on plain objects, so they can be unit-tested;
// Stingray.js draws it. It is scenery, like the crab: not saved or fed, ignores fish, food and the pointer and changes
// no game numbers. It lies on the sand, then swims a stretch, climbing and diving through the water and turning round in
// an arc, and comes down to rest; a click makes it take off. Positions and speeds are in units (a unit is height / 320), times in seconds, angles in radians.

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
    rise: 0, // units per second, up is positive
    pitch: 0, // the nose up (positive) or down
    aim: 0, // the height it is swimming to
    aimTimer: 0,
    ceiling: Infinity,
    speed: 0,
    /** @type {'rest'|'glide'|'flee'} */
    mode: 'rest',
    // The first rest is short, so the ray is seen moving soon after the tank opens.
    timer: rng.range(2, 5),
    phase: rng.range(0, Math.PI * 2),
    flap: 0,
  };
}

/** The highest and the lowest height it swims to, in a tank with that much water. */
const heights = (ray) => {
  const top = Math.min(cfg.lift[1], ray.ceiling);
  return { low: Math.min(cfg.lift[0], top), top };
};

/** Another height, in the other half of the water from the one it is at, so that it is seen to rise and sink. */
function chooseHeight(ray) {
  const { low, top } = heights(ray);
  const middle = (low + top) / 2;
  ray.aim = ray.lift < middle ? ray.rng.range(middle, top) : ray.rng.range(low, middle);
  ray.aimTimer = ray.rng.range(cfg.aimSeconds[0], cfg.aimSeconds[1]);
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
  ray.aim = Math.min(Math.max(ray.lift + 30, cfg.fleeLift), heights(ray).top);
  ray.aimTimer = cfg.aimSeconds[1];
}

/** Rises or sinks towards `wanted`, never faster than it can and never past it. */
function climbTo(ray, wanted, dt) {
  const most = ray.mode === 'flee' ? cfg.fleeClimb : cfg.climb;
  const rise = clamp((wanted - ray.lift) * 1.2, -most, most);
  ray.rise += (rise - ray.rise) * ease(ray.mode === 'flee' ? 4 : 2, dt);
  const gap = wanted - ray.lift;
  ray.lift = Math.max(0, ray.lift + clamp(ray.rise * dt, Math.min(gap, 0), Math.max(gap, 0)));
}

/**
 * Advances the ray by `dt` seconds in a tank `widthUnits` wide. It never leaves the margins, and never goes higher than
 * `ceiling` units above where it rests.
 */
export function stepRay(ray, dt, widthUnits, ceiling = Infinity) {
  const { left, right } = span(widthUnits);
  ray.ceiling = ceiling;
  let wantedSpeed = 0;
  let wantedLift = 0;
  if (ray.mode === 'rest') {
    ray.timer -= dt;
    if (ray.timer <= 0) {
      ray.mode = 'glide';
      chooseTarget(ray, widthUnits);
      chooseHeight(ray);
    }
  } else {
    const fleeing = ray.mode === 'flee';
    // A tank that got narrower may have left the spot outside it.
    ray.target = clamp(ray.target, left, right);
    // Measured along the way it goes, so a long step that passes the spot still ends the glide.
    const toGo = (ray.target - ray.x) * ray.dir;
    // The higher it is, the sooner it starts down, so that it arrives at the sand and not above it. Once there, the
    // height it wants is nothing: it stops here, and any share of its aim would hold it above the sand for good.
    const near = toGo < cfg.arrive ? 0 : clamp(toGo / Math.max(cfg.settle, ray.lift * 1.2), 0, 1);
    ray.aimTimer -= dt;
    if (ray.aimTimer <= 0 && near === 1) chooseHeight(ray);
    wantedSpeed =
      toGo < cfg.arrive ? 0 : (fleeing ? cfg.fleeSpeed : cfg.speed) * (0.25 + 0.75 * near);
    wantedLift = Math.min(ray.aim, heights(ray).top) * near;
    if (toGo < cfg.arrive && ray.lift < 1.5) {
      ray.mode = 'rest';
      ray.timer = ray.rng.range(cfg.restSeconds[0], cfg.restSeconds[1]);
    }
  }
  ray.speed += (wantedSpeed - ray.speed) * ease(ray.mode === 'flee' ? 4 : 1.5, dt);
  climbTo(ray, Math.min(wantedLift, ceiling), dt);
  // The nose follows the climb; close to the sand it stays flat, so the tail does not go into it.
  const tilt = clamp(Math.atan2(ray.rise, Math.max(ray.speed, 12)), -cfg.pitchMax, cfg.pitchMax);
  ray.pitch += (tilt * clamp(ray.lift / 20, 0, 1) - ray.pitch) * ease(3, dt);

  // Turning round goes past the viewer, and takes a moment: it never flips.
  const goal = ray.dir > 0 ? 0 : Math.PI;
  let turn = wrap(goal - ray.yaw);
  if (Math.abs(turn) > 3) turn = Math.abs(turn) * (Math.cos(ray.yaw) >= 0 ? 1 : -1);
  const rate = ray.mode === 'flee' ? cfg.fleeTurn : cfg.turn;
  ray.yaw = wrap(ray.yaw + clamp(turn, -rate * dt, rate * dt));

  ray.x = clamp(ray.x + Math.cos(ray.yaw) * ray.speed * dt, left, right);
  // The wings: a slow ripple while it lies, wide beats while it swims.
  // Climbing is work too: it beats its wings harder on the way up than on the way down.
  const effort = clamp((ray.speed + Math.max(0, ray.rise) * 0.5) / cfg.speed, 0, 1.6);
  ray.flap += (0.12 + 0.88 * Math.min(1, effort) - ray.flap) * ease(2, dt);
  ray.phase = (ray.phase + dt * (1.2 + 4 * effort)) % (Math.PI * 200);
  return ray;
}
