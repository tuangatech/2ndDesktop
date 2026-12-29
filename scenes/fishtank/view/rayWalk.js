// How the little stingray gets about (DEC-121). Pure functions on plain objects, so they can be unit-tested;
// Stingray.js draws it. It is scenery, like the crab: not saved or fed, ignores fish, food and the pointer and changes
// no game numbers. It lies on the sand, then swims a stretch, climbing and diving through the water and turning round in
// an arc, and comes down to rest; a click makes it take off. Now and then, instead of swimming off, it noses along the
// sand, or digs itself in until only its eyes show and then shakes off (DEC-228). Positions and speeds are in units (a
// unit is height / 320), times in seconds, angles in radians.

import { clamp, ease, wrapPi as wrap } from '../../../shared/math.js';
import { makeRng } from '../../../shared/rng.js';
import { visual } from './visualConfig.js';

const cfg = visual.ray;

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
  // What it does besides swimming has its own numbers, so the swimming is the same until the first of them.
  const whim = makeRng((seed ^ 0x3c6ef372) >>> 0);
  return {
    rng,
    whim,
    idle: whim.range(...cfg.activityFirst), // plain resting and swimming still to do before the next of them
    time: 0, // seconds into rooting or digging in
    length: 0, // how long it roots, or lies buried
    next: 0, // when the next puff is due
    sunk: 0, // 0 in sight, 1 under the sand
    /** The sand it raises in this step. @type {null|'nose'|'dig'|'shake'} */
    puff: null,
    shaking: false,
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
    /** @type {'rest'|'glide'|'flee'|'root'|'bury'} */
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
  if (ray.sunk > 0.2) ray.shaking = true; // the sand comes off it in a cloud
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

/** The end of a rest: it starts to nose along the sand, or to dig in. */
function startActivity(ray, widthUnits) {
  const { left, right } = span(widthUnits);
  ray.idle = ray.whim.range(...cfg.activityWait);
  ray.time = 0;
  ray.next = 0;
  if (ray.whim.next() < cfg.rootShare) {
    ray.mode = 'root';
    ray.length = ray.whim.range(...cfg.rootSeconds);
    // It turns round first when the side of the tank is too near to creep towards.
    const room = (dir) => (dir > 0 ? right - ray.x : ray.x - left);
    if (room(ray.dir) < cfg.rootSpeed * ray.length && room(-ray.dir) > room(ray.dir))
      ray.dir = -ray.dir;
  } else {
    ray.mode = 'bury';
    ray.length = ray.whim.range(...cfg.lieSeconds);
  }
}

/** Sets off for another place on the sand. */
function setOff(ray, widthUnits) {
  ray.mode = 'glide';
  chooseTarget(ray, widthUnits);
  chooseHeight(ray);
}

/** Rooting: a slow creep with the nose in the sand, a puff now and then. */
function root(ray, dt) {
  ray.time += dt;
  if (ray.time >= ray.next) {
    ray.puff = 'nose';
    ray.next += cfg.puffEvery;
  }
  if (ray.time < ray.length) return;
  ray.mode = 'rest';
  ray.timer = ray.rng.range(cfg.restSeconds[0], cfg.restSeconds[1]);
}

/** Digging in with its wings, lying under the sand, then shaking it off and swimming away. */
function bury(ray, dt, widthUnits) {
  ray.time += dt;
  if (ray.time < cfg.digSeconds) {
    ray.sunk = Math.max(ray.sunk, ray.time / cfg.digSeconds);
    if (ray.time >= ray.next) {
      ray.puff = 'dig';
      ray.next += cfg.digEvery;
    }
  } else if (ray.time < cfg.digSeconds + ray.length) {
    ray.sunk = 1;
  } else {
    ray.puff = 'shake';
    setOff(ray, widthUnits);
  }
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
  ray.puff = ray.shaking ? 'shake' : null;
  ray.shaking = false;
  if (ray.mode === 'rest' || ray.mode === 'glide') ray.idle -= dt;
  if (ray.mode === 'rest') {
    ray.timer -= dt;
    if (ray.timer <= 0) {
      if (ray.idle <= 0) startActivity(ray, widthUnits);
      else setOff(ray, widthUnits);
    }
  } else if (ray.mode === 'root') {
    root(ray, dt);
    if (ray.mode === 'root') wantedSpeed = cfg.rootSpeed;
  } else if (ray.mode === 'bury') {
    bury(ray, dt, widthUnits);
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
  // Rooting, the nose goes down into the sand and works there.
  const nose =
    ray.mode === 'root'
      ? -cfg.rootPitch * (0.75 + 0.25 * Math.sin(ray.time * 6))
      : tilt * clamp(ray.lift / 20, 0, 1);
  ray.pitch += (nose - ray.pitch) * ease(3, dt);
  // Out of the sand again, however it left it.
  if (ray.mode !== 'bury') ray.sunk = Math.max(0, ray.sunk - dt / cfg.shakeSeconds);

  // Turning round goes past the viewer, and takes a moment: it never flips.
  const goal = ray.dir > 0 ? 0 : Math.PI;
  let turn = wrap(goal - ray.yaw);
  if (Math.abs(turn) > 3) turn = Math.abs(turn) * (Math.cos(ray.yaw) >= 0 ? 1 : -1);
  const rate = ray.mode === 'flee' ? cfg.fleeTurn : cfg.turn;
  ray.yaw = wrap(ray.yaw + clamp(turn, -rate * dt, rate * dt));

  ray.x = clamp(ray.x + Math.cos(ray.yaw) * ray.speed * dt, left, right);
  // The wings: a slow ripple while it lies, wide beats while it swims.
  // Climbing is work too: it beats its wings harder on the way up than on the way down.
  let effort = clamp((ray.speed + Math.max(0, ray.rise) * 0.5) / cfg.speed, 0, 1.6);
  let wings = 0.12 + 0.88 * Math.min(1, effort);
  if (ray.mode === 'bury') {
    // Fast beats throw the sand over it; under the sand it lies still.
    const digging = ray.sunk < 1;
    effort = digging ? 1.6 : 0;
    wings = digging ? 1 : 0;
  }
  ray.flap += (wings - ray.flap) * ease(2, dt);
  ray.phase =
    (ray.phase + dt * (ray.mode === 'bury' && !effort ? 0 : 1.2 + 4 * effort)) % (Math.PI * 200);
  return ray;
}
