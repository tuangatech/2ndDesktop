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
    const was = j > 1 ? lastWay(points, j) : null;
    if (was !== null && unit(seed, index, c, j, 48) < STEP) {
      // A short step on, a few strides with a small turn, in place of a stop far off.
      const side = unit(seed, index, c, j, 49) < 0.5 ? -1 : 1;
      const off = side * TURN_MAX * unit(seed, index, c, j, 50);
      const length = Math.min(reach, lerp(60, 160, unit(seed, index, c, j, 51)));
      points.push(
        stepFrom(points[j - 1], was, off, length, [x0, x1], [d0, d1]) ??
          stepFrom(points[j - 1], was, -off, length, [x0, x1], [d0, d1]) ??
          points[j - 1],
      );
      continue;
    }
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
      // An animal seldom turns right back: a stop that lies far behind it is laid to the side instead, or not moved to.
      points.push(was === null ? point : ahead(before, point, was, [x0, x1], [d0, d1]));
      continue;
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

/** The way of the last walk among the stops `points[0..j-1]` (none if it never moved far). */
function lastWay(points, j) {
  for (let k = j - 1; k > 0; k--)
    if (moved(points[k - 1], points[k]) > SHUFFLE) return headingOf(points[k - 1], points[k]);
  return null;
}

/** A walk shorter than this (ground units) has no room for a turn of more than `TURN_MAX`: it is not made (DEC-152). */
const SHORT = 90;

/** The shortest step worth walking (ground units): a smaller one is a shuffle with no stride. */
const NUDGE = 45;
/** The share of the stops that are a short step instead (DEC-155): a few strides ahead, with a small turn. */
const STEP = 0.4;

/**
 * The point `length` ground units from `from` that lies `off` (radians) to one side of the way `was`, brought into the
 * zone; null if it has no room for a step of at least `NUDGE`.
 */
function stepFrom(from, was, off, length, [x0, x1], [d0, d1]) {
  const a = was + off;
  const point = [
    clamp(from[0] + (length * Math.cos(a)) / NOMINAL.width, x0, x1),
    clamp(from[1] + (length * Math.sin(a)) / (NOMINAL.depth * GROUND_DEPTH), d0, d1),
  ];
  const gone = Math.hypot(
    (point[0] - from[0]) * NOMINAL.width,
    (point[1] - from[1]) * NOMINAL.depth * GROUND_DEPTH,
  );
  return gone >= NUDGE && Math.abs(wrap(headingOf(from, point) - was)) <= TURN_MAX + 0.02
    ? point
    : null;
}

/**
 * A short step for an animal that wanted to go `away` units a way that needs a big turn: instead it turns a little (at most
 * `TURN_MAX`, towards the side it wanted) and takes a short step that way, so it stays on its feet and its next stop,
 * which turns further, is nearer to the way it wanted. When the step has no room in the zone it stays.
 */
function nudge(from, was, turn, away, xs, ds) {
  const length = Math.max(away, NUDGE);
  for (const side of [Math.sign(turn), -Math.sign(turn)])
    for (const off of [TURN_MAX, TURN_MAX / 2]) {
      const point = stepFrom(from, was, side * off, length, xs, ds);
      if (point) return point;
    }
  return from;
}

/**
 * The stop `to` for an animal that stands at `from` and last went the way `was`: `to` itself if the turn to it is small
 * enough, else the point as far away that lies `PLAN_TURN` off the way it went (on the side it would turn to), if that is
 * inside the zone and not a turn that is too big either, else `from` (it stays).
 */
function ahead(from, to, was, [x0, x1], [d0, d1]) {
  if (moved(from, to) <= SHUFFLE) return to;
  const way = headingOf(from, to);
  const turn = wrap(way - was);
  const away = Math.hypot(
    (to[0] - from[0]) * NOMINAL.width,
    (to[1] - from[1]) * NOMINAL.depth * GROUND_DEPTH,
  );
  if (Math.abs(turn) <= TURN_MAX || (Math.abs(turn) <= PLAN_TURN && away >= SHORT)) return to;
  if (away < SHORT) return nudge(from, was, turn, away, [x0, x1], [d0, d1]);
  // The ways it may go instead, the nearest to the one it wanted first; a point outside the zone is brought into it.
  for (const side of [Math.sign(turn), -Math.sign(turn)]) {
    for (const off of [PLAN_TURN, (PLAN_TURN * 2) / 3, PLAN_TURN / 3]) {
      const a = was + side * off;
      const point = [
        clamp(from[0] + (away * Math.cos(a)) / NOMINAL.width, x0, x1),
        clamp(from[1] + (away * Math.sin(a)) / (NOMINAL.depth * GROUND_DEPTH), d0, d1),
      ];
      const gone = Math.hypot(
        (point[0] - from[0]) * NOMINAL.width,
        (point[1] - from[1]) * NOMINAL.depth * GROUND_DEPTH,
      );
      if (gone >= SHORT && Math.abs(wrap(headingOf(from, point) - was)) <= PLAN_TURN) return point;
    }
  }
  return from;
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
export const TURN_MAX = Math.PI / 3;
/** No turn of an animal is ever more than this in one go (a third of a circle): a bigger change of way is walked as a wide
 * curve, and the stops are laid out so that it seldom comes to that (DEC-152). */
export const TURN_LIMIT = (2 * Math.PI) / 3;
/** How far from the way it went before a new stop is let lie, when the stops of a cycle are laid out. */
const PLAN_TURN = (100 * Math.PI) / 180;

const TAU = Math.PI * 2;
/** An angle brought to between -PI and PI. */
const wrap = (angle) => angle - TAU * Math.round(angle / TAU);
/** A place on the ground, in units: the depth is longer on the ground than it looks (`GROUND_DEPTH`). */
const onGround = (p) => [p[0] * NOMINAL.width, p[1] * NOMINAL.depth * GROUND_DEPTH];
/**
 * The shortest radius a walk may bend with, in ground units: a short walk with a big turn to make turns more on the spot first,
 * so that no animal yaws round while it strides.
 */
const BEND = 80;
/** How far (a share of the field) a curve may run out of the zone before it is not walked. */
const EDGE = 0.01;
/** The smallest circle a walk is curved on (ground units); a walk that would need a smaller one turns on the spot instead. */
const TIGHT = 48;
/** How fast an animal turns on the spot when the turn is more than `TURN_MAX` (radians a second): a half turn takes 3.5 s. */
const SLOW_TURN = 0.9;
/** A move of under this many units (design units, `NOMINAL`) is a shuffle: no turn, no curve, the nose stays. */
const SHUFFLE = 20;

/**
 * The way an animal goes from one stop to the next, as a function of how much of it is walked (0 to 1, by length). It
 * first turns on the spot, by at most a sixth of a circle (`TURN_MAX`). If the stop lies ahead of that, it walks straight
 * to it. If it lies more to the side or behind, it walks round a circle of the radius `BEND` (or a smaller one if the stop
 * is near) until it faces the stop, and then straight on: a wide curve, never a swing round on its heels, so that no
 * turn of it is faster than a walk (`TURN_LIMIT`: a third of a circle at once at the most).
 * @param {number} facing  the way it faces before (radians)
 * @param {number[]} from  where it stands (shares)
 * @param {number[]} to    where it goes (shares)
 */
function curvedPath(facing, from, to, straight) {
  const p0 = onGround(from);
  const p3 = onGround(to);
  const d = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
  const along = Math.atan2(p3[1] - p0[1], p3[0] - p0[0]);
  const turn = wrap(along - facing);
  let onSpot = Math.min(Math.abs(turn), TURN_MAX);
  // A walk too short for a curve of that bend (its circle would be smaller than `TIGHT`) is not curved: the animal turns
  // all the way round on the spot, slowly (`SLOW_TURN`), and walks straight.
  const more = Math.abs(turn) - onSpot;
  if (more > 0 && (straight || Math.min(BEND, d / (2 * Math.sin(more))) < TIGHT))
    onSpot = Math.abs(turn);
  const rate = onSpot > TURN_MAX ? SLOW_TURN : TURN_RATE;
  const start = facing + Math.sign(turn) * onSpot;
  const side = Math.sign(turn) || 1;
  // The circle it walks round (centre on the side it turns to) and where it leaves it for the straight way to the stop.
  const rest = wrap(along - start); // how much it still has to turn, less than a half circle and on the side of `side`
  let radius = 0;
  let sweep = 0;
  let leave = 0;
  let line = d;
  let centre = p0;
  let begin = 0;
  let way = along;
  if (Math.abs(rest) > 1e-6) {
    const across = Math.abs(Math.sin(rest)) * d; // how far to the side of the way it faces the stop lies
    radius = Math.min(BEND, across > 0 ? (d * d) / (2 * across) : BEND);
    centre = [p0[0] - side * radius * Math.sin(start), p0[1] + side * radius * Math.cos(start)];
    const gap = Math.hypot(p3[0] - centre[0], p3[1] - centre[1]);
    line = Math.sqrt(Math.max(0, gap * gap - radius * radius));
    const toStop = Math.atan2(p3[1] - centre[1], p3[0] - centre[0]);
    begin = start - side * (Math.PI / 2); // the polar angle of the start on the circle
    const off = toStop - side * Math.atan2(line, radius); // the polar angle where it leaves the circle
    sweep = (((side * (off - begin)) % TAU) + TAU) % TAU;
    leave = off;
    way = off + side * (Math.PI / 2);
  }
  const arc = radius * sweep;
  const length = arc + line;
  const exit = [centre[0] + radius * Math.cos(leave), centre[1] + radius * Math.sin(leave)];
  return {
    /** The way it goes at the end of the walk. */
    exit: wrap(arc > 0 ? way : along),
    /** How long it turns on the spot, in seconds. */
    hold: onSpot / rate,
    /** Its way a moment into the turn on the spot. */
    turning: (u) => wrap(facing + Math.sign(turn) * Math.min(onSpot, rate * u)),
    /** How much longer the way is than the straight line. */
    stretch: d > 0 ? length / d : 1,
    /** @returns {{x: number, depth: number, heading: number}} where it is after `s` of the way */
    walked(s) {
      const l = Math.min(1, Math.max(0, s)) * length;
      let point;
      let heading;
      if (l < arc) {
        const phi = begin + (side * l) / radius;
        point = [centre[0] + radius * Math.cos(phi), centre[1] + radius * Math.sin(phi)];
        heading = phi + side * (Math.PI / 2);
      } else if (arc > 0) {
        const k = l - arc;
        point = [exit[0] + k * Math.cos(way), exit[1] + k * Math.sin(way)];
        heading = way;
      } else {
        point = [p0[0] + l * Math.cos(along), p0[1] + l * Math.sin(along)];
        heading = along;
      }
      return {
        x: point[0] / NOMINAL.width,
        depth: point[1] / (NOMINAL.depth * GROUND_DEPTH),
        heading: wrap(heading),
      };
    },
  };
}

/**
 * `curvedPath`, or a straight walk after a turn on the spot if `plain` is set, or if the curve would run out of the zone the
 * animal roams in (the field is not wide in depth: a curve of that bend bulges across it, and the walls then bend the way
 * of the body).
 */
function walkPath(facing, from, to, spec, plain = false) {
  if (plain) return curvedPath(facing, from, to, true);
  const path = curvedPath(facing, from, to, false);
  if (path.stretch <= 1.0001) return path;
  const [x0, x1] = spec.x;
  const [d0, d1] = spec.depth;
  for (let k = 1; k < 10; k++) {
    const at = path.walked(k / 10);
    if (at.x < x0 - EDGE || at.x > x1 + EDGE || at.depth < d0 - EDGE || at.depth > d1 + EDGE)
      return curvedPath(facing, from, to, true);
  }
  return path;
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

/** The cycles that the way an animal faces is followed over (the way it faces hardly depends on what came long before). A
 * run of cycles starts at a multiple of this, where the way of its last walk is taken as the way it faces, so that the
 * answer is a function of the time alone, whatever was asked before. */
const FOLLOW = 4;

/** Whether the walk of stop `j` of cycle `c` is the last before a run of cycles starts anew: it is straight, so that it ends in
 * the way the new run takes the animal to face. */
const endsRun = (c, j, spec) =>
  j === spec.stops - 1 && (((c + 1) % FOLLOW) + FOLLOW) % FOLLOW === 0;

/** The way an animal faces when stop `j` of cycle `c` begins: the way its last walk ended. */
function facingAt(seed, index, c, j, spec, fallback) {
  const made = plan(seed, index, c, spec);
  made.facing ??= [];
  if (made.facing[j] !== undefined) return made.facing[j];
  let way;
  if (j > 0) way = facingAfter(seed, index, c, j - 1, spec, fallback);
  else if (((c % FOLLOW) + FOLLOW) % FOLLOW !== 0)
    way = facingAfter(seed, index, c - 1, spec.stops - 1, spec, fallback);
  else way = lastHeading(seed, index, c - 1, spec.stops - 1, spec) ?? fallback;
  made.facing[j] = way;
  return way;
}

/** The way an animal faces at the end of the walk of stop `j` of cycle `c` (the way it faced before, if it has no walk). */
function facingAfter(seed, index, c, j, spec, fallback) {
  const was = facingAt(seed, index, c, j, spec, fallback);
  const seg = segment(seed, index, c, j, spec);
  return moved(seg.from, seg.to) > SHUFFLE
    ? walkPath(was, seg.from, seg.to, spec, endsRun(c, j, spec)).exit
    : was;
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
  const before = facingAt(seed, index, c, j, spec, facing === 'right' ? 0 : Math.PI);

  // A walk of any length turns first and then goes by its path; a step too small to turn for is a plain move.
  const path = distance > SHUFFLE ? walkPath(before, from, to, spec, endsRun(c, j, spec)) : null;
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
    if (f >= 1) heading = path.exit;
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
