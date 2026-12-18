// How an animal roams the field (docs/scenes/farmhouse.md rule R6, DEC-66): freely across a wide zone of it, left and
// right, near and far and both at once, at a steady walking pace, and standing still for a long time between moves.
// Pure, and a function of the clock and the seed (R1): nothing is added up from frame to frame, so a pause or a jump of
// the clock settles at once.
//
// The time of an animal is cut into cycles (ten minutes or so). A cycle has a region of the field (a seeded point of the
// animal's zone, drawn towards its home) and a short list of stops near that region; each stop has its own length, from
// about a quarter of a minute to five, and some stops are the same place as the one before (it stays). The walk to a stop
// comes first and the rest is standing and grazing. Going from one cycle's last stop to the next cycle's first is the long
// walk across the field. The positions are shares of the width and depth of the field (as in animals.js).

import { clamp, lerp, unit } from './hash.js';

/** What a share of the width and of the depth stands for in design units, so that a walk takes the time it should. */
export const NOMINAL = Object.freeze({ width: 1300, depth: 185 });
/** The share of a stop that a walk to it may take at most. */
const WALK_SHARE = 0.9;
/** The share of a stop that the walk to it takes at most when the stops are laid out: room is kept for the turn on the spot
 * and for the curve, which is longer than the straight line. */
const PLAN_SHARE = 0.65;
/** How long a block of standing lasts before the animal may change between grazing and standing. */
const BLOCK = 45;
/** The share of the grazing and standing that is grazing. */
const GRAZE = 0.55;

/**
 * @typedef {object} RoamSpec
 * @property {[number, number]} x       the zone's width, as shares
 * @property {[number, number]} depth   the zone's depth, as shares
 * @property {[number, number]} home    where the region of a cycle is drawn towards
 * @property {number} pull              how much (0 to 1)
 * @property {[number, number]} local   how far the stops of a cycle lie from its region (x, depth)
 * @property {number} speed             design units a second
 * @property {number} cycle             seconds
 * @property {number} stops             stops in a cycle
 * @property {number} stay              the chance that a stop is the same place as the one before
 * @property {number} minStop           the shortest a stop may be, in seconds
 */

const plans = new Map();

/** The stops of one cycle and when each begins (seconds from the start of the cycle). */
function plan(seed, index, c, spec) {
  const key = `${seed}|${index}|${c}|${spec.cycle}`;
  const hit = plans.get(key);
  if (hit) return hit;
  const [x0, x1] = spec.x;
  const [d0, d1] = spec.depth;
  const cx = lerp(lerp(x0, x1, unit(seed, index, c, 41)), spec.home[0], spec.pull);
  const cd = lerp(lerp(d0, d1, unit(seed, index, c, 42)), spec.home[1], spec.pull);
  // Every stop lasts at least long enough to walk to it at the animal's pace from the one before (the first, which comes
  // after the long walk from another region of the zone, at least long enough to cross the zone), so that no walk is ever
  // quicker than the pace. The rest of the cycle is shared out by weights, mostly short and medium and a few long.
  const minStop = spec.minStop;
  const crossing = Math.hypot((x1 - x0) * NOMINAL.width, (d1 - d0) * NOMINAL.depth);
  const firstMin = Math.max(minStop, crossing / (PLAN_SHARE * spec.speed));
  const bases = Array.from({ length: spec.stops }, (_, j) => (j === 0 ? firstMin : minStop));
  const free = spec.cycle - bases.reduce((sum, v) => sum + v, 0);
  if (free <= 0) throw new Error('roam: the stops do not fit in the cycle');
  const reach = spec.speed * PLAN_SHARE * minStop; // the farthest a later stop may be from the one before
  const points = [];
  const lengths = [];
  const weights = [];
  let sum = 0;
  for (let j = 0; j < spec.stops; j++) {
    const w = 0.3 + 5 * unit(seed, index, c, j, 45) ** 3; // the cube of a number from 0 to 1
    weights.push(w);
    sum += w;
  }
  for (let j = 0; j < spec.stops; j++) {
    lengths.push(bases[j] + (free * weights[j]) / sum);
    if (j > 0 && unit(seed, index, c, j, 43) < spec.stay) {
      points.push(points[j - 1]);
      continue;
    }
    const point = [
      clamp(cx + (unit(seed, index, c, j, 46) * 2 - 1) * spec.local[0], x0, x1),
      clamp(cd + (unit(seed, index, c, j, 47) * 2 - 1) * spec.local[1], d0, d1),
    ];
    if (j > 0) {
      const before = points[j - 1];
      const away = moved(before, point);
      if (away > reach) {
        const k = reach / away; // nearer along the same line (inside the zone, which is convex)
        point[0] = before[0] + (point[0] - before[0]) * k;
        point[1] = before[1] + (point[1] - before[1]) * k;
      }
    }
    points.push(point);
  }
  const starts = [];
  let t = 0;
  for (const length of lengths) {
    starts.push(t);
    t += length;
  }
  const made = { points, starts, length: spec.cycle };
  if (plans.size > 512) plans.clear();
  plans.set(key, made);
  return made;
}

/** The stop before stop `j` of cycle `c`, and the stop itself: where the walk of that segment goes from and to. */
function segment(seed, index, c, j, spec) {
  const now = plan(seed, index, c, spec);
  const from = j > 0 ? now.points[j - 1] : plan(seed, index, c - 1, spec).points[spec.stops - 1];
  return { from, to: now.points[j] };
}

/** A walk that starts and ends gently and goes at a steady pace in between: position (0 to 1) at progress f (0 to 1). */
function ease(f, a = 0.18) {
  if (f <= 0) return 0;
  if (f >= 1) return 1;
  if (f < a) return (f * f) / (2 * a * (1 - a));
  if (f > 1 - a) return 1 - ((1 - f) * (1 - f)) / (2 * a * (1 - a));
  return (f - a / 2) / (1 - a);
}

/**
 * How much longer a share of the depth is on the ground than on the screen: the field is seen from a low angle, so a step
 * towards the viewer looks short. It decides which way the nose points when an animal walks across and into the depth.
 */
export const GROUND_DEPTH = 2.4;

/** The way a walk goes on the ground, as an angle: 0 to the right, a quarter turn (PI / 2) towards the viewer, PI to the left. */
export const headingOf = (from, to) =>
  Math.atan2((to[1] - from[1]) * NOMINAL.depth * GROUND_DEPTH, (to[0] - from[0]) * NOMINAL.width);

const moved = (from, to) =>
  Math.hypot((to[0] - from[0]) * NOMINAL.width, (to[1] - from[1]) * NOMINAL.depth);

/** How fast an animal turns on the spot (radians a second): a quarter turn takes a little over a second. */
export const TURN_RATE = 1.4;
/** The most it turns on the spot before it walks off: what is left of a bigger turn it makes on the way, in a curve. */
export const TURN_MAX = Math.PI / 2;

const TAU = Math.PI * 2;
/** An angle brought to between -PI and PI. */
const wrap = (angle) => angle - TAU * Math.round(angle / TAU);
/** A place on the ground, in units: the depth is longer on the ground than it looks (`GROUND_DEPTH`). */
const onGround = (p) => [p[0] * NOMINAL.width, p[1] * NOMINAL.depth * GROUND_DEPTH];
/**
 * The shortest radius a walk may bend with, in ground units: a short walk with a big turn to make turns more on the spot first,
 * so that no animal yaws round while it strides.
 */
const BEND = 70;
/** How long it stops between two sweeps of a turn that is more than a quarter on the spot (seconds). */
const PAUSE = 0.5;
/** A move of under this many units (design units, `NOMINAL`) is a shuffle: no turn, no curve, the nose stays. */
const SHUFFLE = 12;
/** The samples of a curve's length, to walk it at a steady pace. */
const STEPS = 16;

/**
 * The way an animal goes from one stop to the next, as a function of how much of it is walked (0 to 1, by length): it
 * first turns on the spot, by at most a quarter turn (`TURN_MAX`), and walks off along a smooth curve that starts in the
 * way it faces and ends in the way of the walk. A turn of up to a quarter is all made on the spot and the walk is
 * straight; a bigger one (up to a half) is a quarter on the spot and the rest on the way, so that no animal turns on its
 * heels in one go, nor slides sideways while the body is still coming round. A walk too short to bend that far (`BEND`)
 * has more of the turn made on the spot.
 * @param {number} facing  the way it faces before (radians)
 * @param {number[]} from  where it stands (shares)
 * @param {number[]} to    where it goes (shares)
 */
function walkPath(facing, from, to) {
  const p0 = onGround(from);
  const p3 = onGround(to);
  const d = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
  const along = Math.atan2(p3[1] - p0[1], p3[0] - p0[0]);
  const turn = wrap(along - facing);
  // The way it faces after the turn on the spot: a quarter turn at most, and more only if the walk is too short to make
  // the rest of the turn on its way. A cubic curve that has to bend by an angle needs a length for it (its tightest radius
  // is about `0.4 d / (angle / 45 degrees) ^ 1.5` for a walk of length d), and `BEND` is the tightest an animal can go.
  const bendable = Math.min(TURN_MAX, (Math.PI / 4) * ((0.4 * d) / BEND) ** (2 / 3));
  const onSpot = Math.max(Math.min(Math.abs(turn), TURN_MAX), Math.abs(turn) - bendable);
  // The turn on the spot is made in sweeps of a quarter turn at most, with a pause between.
  const sweep = Math.min(onSpot, TURN_MAX);
  const second = onSpot - sweep;
  const rest = second > 0 ? PAUSE : 0;
  const start = facing + Math.sign(turn) * onSpot;
  const a = d / 3;
  const p1 = [p0[0] + a * Math.cos(start), p0[1] + a * Math.sin(start)];
  const p2 = [p3[0] - a * Math.cos(along), p3[1] - a * Math.sin(along)];
  const at = (f) => {
    const g = 1 - f;
    const w = [g * g * g, 3 * g * g * f, 3 * g * f * f, f * f * f];
    return [
      w[0] * p0[0] + w[1] * p1[0] + w[2] * p2[0] + w[3] * p3[0],
      w[0] * p0[1] + w[1] * p1[1] + w[2] * p2[1] + w[3] * p3[1],
    ];
  };
  const slope = (f) => {
    const g = 1 - f;
    const x = g * g * (p1[0] - p0[0]) + 2 * g * f * (p2[0] - p1[0]) + f * f * (p3[0] - p2[0]);
    const y = g * g * (p1[1] - p0[1]) + 2 * g * f * (p2[1] - p1[1]) + f * f * (p3[1] - p2[1]);
    return Math.atan2(y, x);
  };
  // How long the way is, and which part of the curve is `s` of its length.
  const lengths = [0];
  let last = p0;
  for (let k = 1; k <= STEPS; k++) {
    const q = at(k / STEPS);
    lengths.push(lengths[k - 1] + Math.hypot(q[0] - last[0], q[1] - last[1]));
    last = q;
  }
  const length = lengths[STEPS];
  const param = (s) => {
    const target = s * length;
    let k = 1;
    while (k < STEPS && lengths[k] < target) k++;
    const span = lengths[k] - lengths[k - 1];
    return (k - 1 + (span > 0 ? (target - lengths[k - 1]) / span : 0)) / STEPS;
  };
  return {
    /** How long it turns on the spot, in seconds. */
    hold: onSpot / TURN_RATE + rest,
    /** Its way a moment into the turn on the spot. */
    turning: (u) => {
      const first = Math.min(sweep, TURN_RATE * u);
      const later = Math.min(second, Math.max(0, TURN_RATE * (u - sweep / TURN_RATE - rest)));
      return wrap(facing + Math.sign(turn) * (first + later));
    },
    /** How much longer the way is than the straight line. */
    stretch: d > 0 ? length / d : 1,
    /** @returns {{x: number, depth: number, heading: number}} where it is after `s` of the way */
    walked(s) {
      const f = param(Math.min(1, Math.max(0, s)));
      const [x, y] = at(f);
      return { x: x / NOMINAL.width, depth: y / (NOMINAL.depth * GROUND_DEPTH), heading: slope(f) };
    },
  };
}

/** The way of the last walk at or before stop `j` of cycle `c`, or null if there is none in the last two cycles. */
function lastHeading(seed, index, c, j, spec) {
  for (let back = 0, cc = c, jj = j; back < 2 * spec.stops; back++) {
    const seg = segment(seed, index, cc, jj, spec);
    if (moved(seg.from, seg.to) > SHUFFLE) return headingOf(seg.from, seg.to);
    if (jj === 0) {
      cc -= 1;
      jj = spec.stops - 1;
    } else jj -= 1;
  }
  return null;
}

/**
 * Where an animal is at `seconds`, which way its nose points and what it is doing. A walk begins with a turn on the spot
 * (`turning`) and goes along a curve (`walkPath`), so the nose is always the way the animal goes.
 * @param {number} seed
 * @param {RoamSpec} spec
 * @param {number} index  the animal's number (its own stream of numbers)
 * @param {number} seconds
 * @returns {{x: number, depth: number, facing: 'left'|'right', heading: number, pose: 'walk'|'graze'|'stand', walking: boolean,
 *            turning: boolean, turned: number, settled: number}}  `turned` is how far the turn on the spot has gone, 0 to 1
 *            (1 when it is not turning); `side` which way it turns (1 clockwise on the
 *            screen, -1 against, 0 none); `settled` the seconds since the walk of this stop ended (Infinity: it had none)
 */
export function roam(seed, spec, index, seconds) {
  const s = seconds + unit(seed, index, 20) * spec.cycle;
  const c = Math.floor(s / spec.cycle);
  const t = s - c * spec.cycle;
  const now = plan(seed, index, c, spec);
  let j = 0;
  while (j + 1 < spec.stops && now.starts[j + 1] <= t) j++;
  const end = j + 1 < spec.stops ? now.starts[j + 1] : spec.cycle;
  const length = end - now.starts[j];
  const { from, to } = segment(seed, index, c, j, spec);
  const distance = moved(from, to);

  // The way the animal faced before this stop: the way of its last walk.
  let facing = null;
  for (let back = 0, cc = c, jj = j; back < 2 * spec.stops && facing === null; back++) {
    const seg = segment(seed, index, cc, jj, spec);
    const dx = (seg.to[0] - seg.from[0]) * NOMINAL.width;
    if (Math.abs(dx) > 4) facing = dx > 0 ? 'right' : 'left';
    if (jj === 0) {
      cc -= 1;
      jj = spec.stops - 1;
    } else jj -= 1;
  }
  facing ??= unit(seed, index, 48) < 0.5 ? 'left' : 'right';
  const [pc, pj] = j > 0 ? [c, j - 1] : [c - 1, spec.stops - 1];
  const before = lastHeading(seed, index, pc, pj, spec) ?? (facing === 'right' ? 0 : Math.PI);

  // A walk of any length turns first and then goes by its path; a step too small to turn for is a plain move.
  const path = distance > SHUFFLE ? walkPath(before, from, to) : null;
  const hold = path ? Math.min(path.hold, length * 0.4) : 0;
  const u = t - now.starts[j];
  const gone = u - hold; // the seconds since it set off
  // A steady pace; a stop too short to get there at that pace is reached a little faster.
  const way = distance * (path ? path.stretch : 1);
  const walkTime = distance > 0 ? Math.min(way / spec.speed, (length - hold) * WALK_SHARE) : 0;
  const f = walkTime > 0 ? gone / walkTime : 1;
  const e = ease(f);
  const turning = path !== null && gone < 0 && hold > 0;
  const walking = walkTime > 0 && f < 1 && gone >= 0 && distance > 3;

  let x;
  let depth;
  let heading = before;
  if (path === null) {
    x = lerp(from[0], to[0], e);
    depth = lerp(from[1], to[1], e);
  } else if (turning) {
    x = from[0];
    depth = from[1];
    heading = path.turning(u * (path.hold / hold));
  } else {
    ({ x, depth, heading } = path.walked(e));
    if (f >= 1) heading = headingOf(from, to);
  }

  // The seconds since the walk of this stop ended (never, for a stop with no walk).
  const settled = path !== null && gone >= walkTime ? gone - walkTime : Infinity;

  let pose = 'walk';
  if (turning) pose = 'stand';
  else if (!walking) {
    const block = Math.floor(Math.max(0, gone - walkTime) / BLOCK);
    pose = unit(seed, index, c, j, block, 44) < GRAZE ? 'graze' : 'stand';
  }
  return {
    x,
    depth,
    facing,
    heading,
    pose,
    walking,
    turning,
    turned: turning ? u / hold : 1,
    settled,
    side: path ? Math.sign(wrap(headingOf(from, to) - before)) : 0,
  };
}
