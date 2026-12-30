// The animals of the farm house (scenes/farmhouse/DESIGN.md rules R6 to R8 and R12): seven in three kinds, only in the
// field in front of the fence, bigger when near. Pure, and a function of the time: where an animal is at a moment comes
// from the seed and the clock, not from a walk that a frame counter adds up, so a pause or a jump of the clock settles at
// once and nothing about them is saved (R1, R6).
//
// The field is one rectangle in the scene's own units: `x` from 0 (left) to 1 (right) across the painted width, `depth`
// from 0 at the fence to 1 at the bottom of the screen (the animals keep to the back three quarters, `FIELD.depthMax`). The size follows the depth (R7): `depthScale`.
//
// The homes and ranges in `x` below are shares of the width that is on the screen for the animals (`bounds`: the part of
// the field between the edges of the screen, less the icon strip), not of the painted width: on a narrow or a wide screen
// the herd keeps its order and its spacing instead of piling up against the edge it was clamped to (the cow and the
// brown horse overlapped on a 16:9 screen, `Re W-47`).

import { progressOf, visibility, walked } from './barn.js';
import { along, inPile, outOf, wayRound } from './detour.js';
import { HORSE_LIFT } from './gait.js';
import { clamp, lerp, smooth, unit } from './hash.js';
import { LIE, lieSpell, lieWeight } from './lie.js';
import { GROUND_DEPTH, NOMINAL, TURN_LIMIT, headingOf, restsAt, roam } from './roam.js';

// Each animal roams a wide zone of the field (R6, DEC-66). The two horses have the left and right halves of the width and
// the back of the field, the two cows the left and right halves and the front, so two of a kind never meet (a gap of 0.14
// of the width between their zones) and a horse and a cow are kept apart in depth by `keepApart` below. `home` is where
// the region of a cycle is drawn towards, `speed` is the pace in design units a second.
const BIG = { cycle: 240, stops: 13, stay: 0.1, pull: 0.2, local: [0.22, 0.42], minStop: 14 };
const zone = (x, depth, home, speed) => ({ ...BIG, x, depth, home, speed });
/** A sheep roams a small zone round its place in the flock (shares); the flock's centre roams the field (below). */
const SHEEP = {
  cycle: 150,
  stops: 6,
  stay: 0.25,
  minStop: 12,
  pull: 0,
  x: [-0.06, 0.06],
  depth: [-0.09, 0.09],
  home: [0, 0],
  local: [0.03, 0.08],
  speed: 30,
};
/** Seven animals, in three kinds: two horses (brown and beige), two cows, three sheep (no names, R6). */
export const HERD = Object.freeze([
  {
    id: 'horse-brown',
    kind: 'horse',
    coat: 'brown',
    home: [0.22, 0.25],
    roam: zone([0.03, 0.43], [0.06, 0.36], [0.22, 0.22], 45),
  },
  {
    id: 'horse-beige',
    kind: 'horse',
    coat: 'beige',
    home: [0.78, 0.25],
    roam: zone([0.57, 0.97], [0.04, 0.36], [0.78, 0.22], 45),
  },
  {
    id: 'cow-1',
    kind: 'cow',
    coat: 'brown-white',
    home: [0.2, 0.62],
    roam: zone([0.03, 0.43], [0.4, 0.74], [0.2, 0.6], 39),
  },
  {
    id: 'cow-2',
    kind: 'cow',
    coat: 'tan-white',
    home: [0.8, 0.62],
    roam: zone([0.57, 0.97], [0.4, 0.74], [0.8, 0.6], 39),
  },
  { id: 'sheep-1', kind: 'sheep', coat: 'white', flock: [-0.08, -0.06], lag: 0, roam: SHEEP },
  { id: 'sheep-2', kind: 'sheep', coat: 'white', flock: [0, 0.16], lag: 1.6, roam: SHEEP },
  { id: 'sheep-3', kind: 'sheep', coat: 'white', flock: [0.07, -0.12], lag: 3.2, roam: SHEEP },
]);
/** The sheep stay in a loose flock whose centre roams the field on its own, slowly. */
const FLOCK = Object.freeze({
  id: 'flock',
  home: [0.5, 0.4],
  roam: {
    cycle: 300,
    stops: 5,
    stay: 0.3,
    minStop: 15,
    pull: 0.3,
    x: [0.12, 0.88],
    depth: [0.24, 0.52],
    home: [0.5, 0.4],
    local: [0.2, 0.25],
    speed: 39,
  },
});

/** The field in front of the fence: never at the fence line itself, and never too near the screen (an animal at the bottom
 * of the screen is too big and too many: the owner asked for them a bit farther away). */
export const FIELD = Object.freeze({ depthMin: 0.04, depthMax: 0.74, xMin: 0.04, xMax: 0.96 });
/** Scatter hay (R12): seconds to gather, to eat, and to wander off again; and the pause after a use. */
export const HAY = Object.freeze({ gather: 8, eat: 60, leave: 20, pause: 30, spot: [0.5, 0.52] });

/** The size of an animal at a depth: about 0.68 at the fence to 1.07 at the nearest they go, 1.6 times as big near as far;
 * the size at the barn's depth (a depth of 0.35) is as before, 0.85 (R7, DEC-153; it was 0.5 + depth, 2.3 times). */
export const depthScale = (depth) => 0.66 + 0.55 * depth;

/** Where the animals sleep or shelter: near home, a seeded spot for the day. */
function restSpot(seed, spec, index, centre, dayIndex) {
  const base = spec.flock ? [centre[0] + spec.flock[0], centre[1] + spec.flock[1]] : spec.home;
  return [
    base[0] + (unit(seed, index, dayIndex, 31) * 2 - 1) * 0.03,
    base[1] + (unit(seed, index, dayIndex, 32) * 2 - 1) * 0.04,
  ];
}

/**
 * How far into a Scatter hay use a moment is, as the weight of the gathering: 0 outside, rising over the time to gather,
 * 1 while they eat (a minute), falling over 20 seconds.
 * @param {number} ms
 * @param {number|null} startedAt  epoch ms of the use, or null
 */
export function hayWeight(ms, startedAt, gather = HAY.gather) {
  if (startedAt === null || startedAt === undefined) return 0;
  const t = (ms - startedAt) / 1000;
  if (t < 0 || t >= gather + HAY.eat + HAY.leave) return 0;
  if (t < gather) return smooth(t / gather);
  if (t < gather + HAY.eat) return 1;
  return smooth((gather + HAY.eat + HAY.leave - t) / HAY.leave);
}

/**
 * Whether "Scatter hay" can be used now: a pause of half a minute after the last use has ended eating (R12).
 * @param {number} ms
 * @param {number|null} lastStartedAt
 */
export function canScatter(ms, lastStartedAt, gather = HAY.gather) {
  if (lastStartedAt === null || lastStartedAt === undefined) return true;
  return (ms - lastStartedAt) / 1000 >= gather + HAY.eat + HAY.pause;
}

/** How far in front of an animal's hooves its muzzle is when its head is down to eat, in design units at scale 1: measured
 * on the 3D bodies (animal3d/), with the size each is drawn at. */
const MUZZLE = Object.freeze({ horse: 68, cow: 49, sheep: 32 });
/** How far from the middle of the pile a muzzle reaches into it from a side (units at scale 1; the pile is about 55 each way). */
const BITE = 28;
/** The width of the painted field in design units: what a share of `x` is on the screen. */
const PAINTED_WIDTH = 2100;
/** How far round from facing the viewer the one behind the pile is turned, away from the bigger of the two at its sides (radians). */
const BEHIND_TURN = 0.8;
/** A moment in px of the nominal field, for "the closest": a share of the width is not a share of the depth. */
const px = (dx, dy) => Math.hypot(dx * NOMINAL.width, dy * NOMINAL.depth);

/**
 * Who comes to the hay and where each one eats (R12, DEC-112): the closest horse, the closest cow and the closest sheep to the
 * pile at the moment it was put out, three animals; the others go on with their day. Each one stands so that its muzzle is
 * in the pile: the one that comes from farthest left eats from the left, the one from farthest right from the right, and
 * the third from behind, its head towards the viewer. A function of the positions at that moment only.
 * @param {{x: number, depth: number}[]} from  where each animal of `HERD` is when the hay is put out
 * @returns {Map<number, {x: number, depth: number, heading: number}>}  the index in `HERD` of each guest, its place at
 *          the pile and the way it faces there
 */
function hayGuests(from, spot) {
  const chosen = [];
  for (const kind of ['horse', 'cow', 'sheep']) {
    let best = -1;
    let bestDistance = Infinity;
    HERD.forEach((spec, index) => {
      if (spec.kind !== kind) return;
      const d = px(from[index].x - spot[0], from[index].depth - spot[1]);
      if (d < bestDistance) [best, bestDistance] = [index, d];
    });
    if (best >= 0) chosen.push(best);
  }
  chosen.sort((a, b) => from[a].x - from[b].x || a - b);
  const picked = new Map();
  chosen.forEach((index, order) => {
    const side = order === 0 ? -1 : order === chosen.length - 1 ? 1 : 0;
    const depth = spot[1] + (side === 0 ? -0.09 : 0.015);
    const reach = MUZZLE[HERD[index].kind];
    let heading = side < 0 ? 0 : Math.PI;
    let away = side * (BITE + reach); // from the pile's middle to the hooves, units at scale 1
    if (side === 0) {
      // Its body goes to the side of the smaller neighbour, so that the bigger one does not hide it.
      const [left, right] = [chosen[0], chosen.at(-1)].map((i) => MUZZLE[HERD[i].kind]);
      heading = Math.PI / 2 + (left > right ? BEHIND_TURN : -BEHIND_TURN);
      away = -Math.cos(heading) * reach;
    }
    picked.set(index, {
      x: spot[0] + (away * depthScale(depth)) / PAINTED_WIDTH,
      depth,
      heading,
    });
  });
  return picked;
}

/** Which of two kinds stands behind the other when they would overlap: horses behind sheep behind cows. */
const RANK = { horse: 0, sheep: 1, cow: 2 };
/** Half the width and the height of each kind's picture, in design units at scale 1. */
const HALF = { horse: 80, sheep: 36, cow: 75 };
const TALL = { horse: 120 + HORSE_LIFT, sheep: 62, cow: 95 };

/**
 * A horse, a cow and a sheep do not stand on each other: when two of different kinds are side by side (in x), the one that
 * belongs behind (`RANK`) is moved back and the other forward until the one in front no longer hides most of the other's
 * body. The push grows smoothly as they come side by side and ends as they part, and the order never changes, so nothing
 * jumps; an animal at the edge of the field is not pushed out of it, the other takes the rest. Positions are shares.
 * @param {{kind: string, x: number, depth: number}[]} list  moved in place
 */
function keepApart(list) {
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (a.kind === b.kind) continue;
        const [back, front] = RANK[a.kind] < RANK[b.kind] ? [a, b] : [b, a];
        const side =
          (HALF[a.kind] * depthScale(a.depth) + HALF[b.kind] * depthScale(b.depth)) * 0.8;
        const w = smooth((1 - (Math.abs(a.x - b.x) * NOMINAL.width) / (side * 3.4)) * 0.9);
        if (w <= 0) continue;
        const gap = (TALL[front.kind] * depthScale(front.depth) * 0.7) / NOMINAL.depth;
        const deficit = Math.max(0, gap - (front.depth - back.depth)) * w;
        if (deficit <= 0) continue;
        let pushBack = Math.min(deficit / 2, back.depth - FIELD.depthMin);
        const pushFront = Math.min(deficit - pushBack, FIELD.depthMax - front.depth);
        pushBack = Math.min(deficit - pushFront, back.depth - FIELD.depthMin);
        back.depth -= pushBack;
        front.depth += pushFront;
      }
    }
  }
}

/** How far behind and in front of the pile's middle an animal keeps as it passes, in ground units: behind, a little less
 * than the one that eats there stands off it, so that its place is outside; in front, more, since one that passes close in
 * front hides the hay and seems to wade through it. */
const PILE_BEHIND = 39;
const PILE_BEFORE = 62;
/** The pile as an animal of a kind has to go round it: to each side as far as it stands to eat, so that its body clears it. */
export const pileFor = (kind, spot) => ({
  a: (BITE + MUZZLE[kind]) * depthScale(spot[1]),
  b: (PILE_BEHIND + PILE_BEFORE) / 2,
  ahead: (PILE_BEFORE - PILE_BEHIND) / 2,
});
/** A place of the field as ground units from the middle of the pile, and back. */
const fromPile = (x, depth, spot) => [
  (x - spot[0]) * PAINTED_WIDTH,
  (depth - spot[1]) * SCREEN.depth * GROUND_DEPTH,
];
const onField = ([across, deep], spot) => [
  spot[0] + across / PAINTED_WIDTH,
  spot[1] + deep / (SCREEN.depth * GROUND_DEPTH),
];

/** Seconds between two looks at where the others would go while the hay is out, and the time one takes to step out of a
 * pile that was put down on it (and back). */
const LOOK_AHEAD = 0.5;
const STEP_OUT = 3;
const rounds = new Map();

/**
 * The stretches of a Scatter hay use in which each animal that does not come to eat would be in the pile, looked up once
 * for a use: when it would go in and come out (seconds from the start), and the way round between the two.
 */
function goingRound(startedAt, seconds, spot, day, guests) {
  const { seed, restDay, still, bounds, barn } = day;
  const key = [
    startedAt,
    seconds,
    ...spot,
    seed,
    restDay,
    still.toFixed(1),
    bounds.xMin,
    bounds.xMax,
    !!barn,
  ].join('|');
  let found = rounds.get(key);
  if (found) return found;
  const last = Math.ceil(seconds / LOOK_AHEAD);
  const looks = Array.from({ length: last + 1 }, (_, k) =>
    wanderAt(startedAt + k * LOOK_AHEAD * 1000, day).map((a) => fromPile(a.x, a.depth, spot)),
  );
  found = HERD.map((spec, index) => {
    if (guests.has(index)) return [];
    const pile = pileFor(spec.kind, spot);
    const list = [];
    for (let k = 0; k <= last; k++) {
      if (!inPile(looks[k][index], pile)) continue;
      const first = k;
      while (k < last && inPile(looks[k + 1][index], pile)) k++;
      const into = Math.max(0, first - 1);
      const out = Math.min(last, k + 1);
      const [enters, leaves] = [looks[into][index], looks[out][index]];
      list.push({
        from: into * LOOK_AHEAD,
        to: out * LOOK_AHEAD,
        stepsOut: inPile(enters, pile), // the pile was put down on it
        stepsBack: inPile(leaves, pile), // it is still there when the hay is gone
        way: wayRound(outOf(enters, pile), outOf(leaves, pile), pile),
      });
    }
    return list;
  });
  if (rounds.size > 8) rounds.clear();
  rounds.set(key, found);
  return found;
}

/**
 * Where an animal that would be in the pile at `t` seconds of the use is instead, or null when it would not be. It goes the
 * way round at its own pace (quicker when its own path is through sooner) and then stands where the way comes out until its
 * own path has got there: spread over a long stay it would creep along with its legs in a walk.
 */
function roundThePile(stretches, t, wanderer, spot, pace) {
  const q = stretches.find((r) => t > r.from && t < r.to);
  if (!q) return null;
  const spent = t - q.from;
  const takes = Math.min(q.to - q.from, along(q.way, 0).length / pace);
  const { at, heading, length } = along(q.way, spent / takes);
  const [x, depth] = onField(at, spot);
  const w =
    (q.stepsOut ? smooth(spent / STEP_OUT) : 1) * (q.stepsBack ? smooth((q.to - t) / STEP_OUT) : 1);
  const [across, deep] = fromPile(wanderer.x, wanderer.depth, spot);
  // A way too short to be a walk keeps the nose it has; a real one turns it in at the start and back at the end.
  const real = length > 12;
  const turn = real ? smooth(Math.min(1, spent, q.to - t)) : 0;
  return {
    x: lerp(wanderer.x, x, w),
    depth: lerp(wanderer.depth, depth, w),
    heading: aim(wanderer.own.heading, heading, turn),
    walks:
      (real && spent < takes) ||
      // Or it is on its way out of a pile put down on it, or back into where the pile was.
      (w > 0 && w < 1 && Math.hypot(at[0] - across, at[1] - deep) > 12),
  };
}

/**
 * The seven animals at a moment, back to front.
 * @param {number} ms
 * @param {{seed: number, dayIndex: number, still?: number, hayStartedAt?: number|null,
 *          bounds?: {xMin: number, xMax: number},
 *          barn?: {door: [number, number], shelter: number, leaving?: boolean}|null}} context
 *        `still` is 0 to 1: without a barn, at night and in a storm they stand still (the herd goes to its resting places);
 *        `bounds` keeps them out of the icon strip;
 *        `barn` (R13): where the door is (x and depth in the field's units) and how much the animals want shelter
 *        (`shelterAt`, 0 to 1): they walk to the door one by one, the sheep first, and fade in it; `leaving` is whether it
 *        is the morning side of the change (so they face away from the door while they come out)
 * @returns {{id: string, kind: string, coat: string, x: number, depth: number, scale: number,
 *            facing: 'left'|'right', heading: number, pose: 'walk'|'graze'|'stand'|'eat'|'lie', lie: number,
 *            alpha: number, inside: number}[]}
 *          `alpha` is how much of the animal is seen (0 in the barn) and `inside` how far in it is, 0 to 1; `lie` how far a
 *          sheep has lain down, 0 to 1 (DEC-142)
 */
function herdAt(
  ms,
  {
    seed,
    dayIndex,
    restDay = dayIndex,
    still = 0,
    hayStartedAt = null,
    haySpot: spot = HAY.spot,
    hayGather = HAY.gather,
    bounds = FIELD,
    barn = null,
  },
) {
  const day = { seed, restDay, still, bounds, barn };
  const xMin = Math.max(FIELD.xMin, bounds.xMin ?? FIELD.xMin);
  const xMax = Math.min(FIELD.xMax, bounds.xMax ?? FIELD.xMax);
  const hay = hayWeight(ms, hayStartedAt, hayGather);
  const wandering = wanderAt(ms, day);
  // Scatter hay: the three guests walk from where they were when it was put out to a place at the pile, and back to where
  // they would be when it is over. Both ends are fixed points (not the animal's wandering of the moment), so the walk
  // never overshoots the pile: a straight line, or round the pile (detour.js) when the straight line would cross it.
  let guests = null;
  let before = null;
  let after = null;
  let goingIn = true;
  let others = null;
  if (hay > 0) {
    before = wanderAt(hayStartedAt, day);
    const lasts = hayGather + HAY.eat + HAY.leave;
    after = wanderAt(hayStartedAt + lasts * 1000, day);
    guests = hayGuests(before, spot);
    goingIn = (ms - hayStartedAt) / 1000 < hayGather + HAY.eat;
    others = goingRound(hayStartedAt, lasts, spot, day, guests);
  }

  const animals = HERD.map((spec, index) => {
    const { own } = wandering[index];
    let { x, depth } = wandering[index];
    // On its way to the barn an animal lets go of the hay.
    const progress = barn ? progressOf(barn.shelter, spec.id) : 0;
    const toBarn = barn ? walked(progress) : 0;
    const place = guests?.get(index) ?? null;
    const hayHere = place ? hay * (1 - toBarn) : 0;
    let facing = own.facing;
    let heading = own.heading;
    let pose = own.pose;
    // Hay or the barn get a lying sheep up at once.
    const lie = hay > 0.02 || toBarn > 0 ? 0 : wandering[index].lie;
    let step = null;
    if (place) {
      const home = goingIn ? before[index] : after[index];
      const way = wayRound(
        fromPile(home.x, home.depth, spot),
        fromPile(place.x, place.depth, spot),
        pileFor(spec.kind, spot),
      );
      step = along(way, hay);
      const [wayX, wayDepth] = onField(step.at, spot);
      x = lerp(x, wayX, 1 - toBarn);
      depth = lerp(depth, wayDepth, 1 - toBarn);
    }
    // The others go on with their day, round the pile.
    const round =
      others && !place
        ? roundThePile(
            others[index],
            (ms - hayStartedAt) / 1000,
            wandering[index],
            spot,
            spec.roam.speed,
          )
        : null;
    if (round) {
      ({ x, depth, heading } = round);
      facing = Math.cos(heading) >= 0 ? 'right' : 'left';
    }
    x = clamp(x, xMin, xMax);
    depth = clamp(depth, FIELD.depthMin, FIELD.depthMax);
    if (hayHere >= 0.97) {
      heading = place.heading;
      facing = Math.cos(heading) >= 0 ? 'right' : 'left';
    } else if (hayHere > 0.02) {
      // A short walk to the place (or from it) is no walk: it faces as it will when it eats. Going back, it walks the way
      // the other way round.
      const way = goingIn ? step.heading : aim(step.heading, step.heading + Math.PI, 1, 1);
      heading = step.length > 12 ? way : place.heading;
      facing = Math.cos(heading) >= 0 ? 'right' : 'left';
    }
    if (hayHere >= 0.97) pose = 'eat';
    else if (hayHere > 0.02) pose = 'walk';
    else if (lie > 0) pose = 'lie';
    else if (wandering.rest >= 0.5) pose = 'stand';
    if (round) pose = round.walks ? 'walk' : pose === 'walk' ? 'stand' : pose;
    if (pose === 'lie' && lie === 0) pose = 'stand'; // got up for the hay or the barn, though not a guest
    if (barn && toBarn > 0) {
      // The way to the door is a straight walk (after the clamp, so that the door is reached even at the screen's edge).
      x = lerp(x, barn.door[0], toBarn);
      depth = lerp(depth, barn.door[1], toBarn);
      const toward = x < barn.door[0] ? 'right' : 'left';
      facing = barn.leaving ? (toward === 'right' ? 'left' : 'right') : toward;
      // Towards the door going in, away from it coming out; at the door itself there is no way, and it keeps its own.
      if (px(x - barn.door[0], depth - barn.door[1]) > 6) {
        const at = [x, depth];
        heading = barn.leaving ? headingOf(barn.door, at) : headingOf(at, barn.door);
      }
      pose = toBarn > 0.995 ? 'stand' : 'walk';
    }
    return {
      id: spec.id,
      kind: spec.kind,
      coat: spec.coat,
      x,
      depth,
      scale: depthScale(depth),
      facing,
      heading,
      pose,
      lie,
      alpha: barn ? visibility(progress) : 1,
      inside: barn ? progress : 0,
    };
  });
  // Back to front: the far ones (small depth) are drawn first.
  return animals.sort((a, b) => a.depth - b.depth);
}

/** The seconds a sheep takes, after the flock stops, to come round from the way the flock faced to the way of its own steps, and
 * before it sets off to come round to the flock's again. */
const COME_ROUND = 5;

/** The time either side of a moment over which the way an animal really goes is measured (milliseconds). */
const LOOK = 300;
/** The painted width and the field's depth, in design units: what a share of `x` and of `depth` is on the screen. */
const SCREEN = { width: PAINTED_WIDTH, depth: 185 };

/** How far round from one angle to another, the short way: between -PI and PI. */
const gapOf = (from, to) => to - from - 2 * Math.PI * Math.round((to - from) / (2 * Math.PI));

/**
 * An angle `from` turned towards `to` by a share `w` (radians): the short way round, but the way `side` goes (1 or -1) when
 * the two are nearly opposite, so that a turn that is on its way does not turn back at the half.
 */
const aim = (from, to, w, side = 0) => {
  let gap = gapOf(from, to);
  if (side !== 0 && Math.abs(gap) > 2.6 && gap * side < 0) gap += side * 2 * Math.PI;
  const at = from + gap * w;
  return at - 2 * Math.PI * Math.round(at / (2 * Math.PI));
};

/** How far inside the animals' part of the width hay may lie (a share), so that there is room to stand round it. */
const HAY_INSET = 0.06;
/** And how far inside the field’s depth. */
const HAY_EDGE = 0.1;
/** The pace a walk to the hay may have on average, in ground units a second: they hurry to it. */
const HAY_PACE = 90;

/**
 * Where hay lies when it is asked for at (x, depth): that point, or the nearest one where it may lie.
 * @param {number} x  a share of the painted width
 * @param {number} depth
 * @param {{xMin?: number, xMax?: number}} [bounds]  the animals' part of the width
 * @returns {[number, number]}
 */
export function haySpotAt(x, depth, bounds = FIELD) {
  const lo = Math.max(FIELD.xMin, bounds.xMin ?? FIELD.xMin) + HAY_INSET;
  const hi = Math.min(FIELD.xMax, bounds.xMax ?? FIELD.xMax) - HAY_INSET;
  return [
    lo < hi ? clamp(x, lo, hi) : (lo + hi) / 2,
    clamp(depth, FIELD.depthMin + HAY_EDGE, FIELD.depthMax - HAY_EDGE),
  ];
}

/**
 * How long the three guests have to reach hay put out at `startedAt`: the usual 8 seconds, longer when one of them is so
 * far away that it would have to hurry.
 * @param {number} startedAt  epoch ms
 * @param {[number, number]} spot
 * @param {Parameters<typeof animalsAt>[1]} context
 */
export function gatherSeconds(startedAt, spot, context) {
  const free = { ...context, hayStartedAt: null };
  const from = herdAt(startedAt, free);
  // herdAt gives them back to front, and the guests are picked from a list in the order of HERD.
  const herd = HERD.map((spec) => from.find((a) => a.id === spec.id));
  let longest = 0;
  for (const [index, place] of hayGuests(herd, spot)) {
    const way = wayRound(
      fromPile(herd[index].x, herd[index].depth, spot),
      fromPile(place.x, place.depth, spot),
      pileFor(HERD[index].kind, spot),
    );
    longest = Math.max(longest, along(way, 1).length);
  }
  return Math.max(HAY.gather, longest / HAY_PACE);
}

/**
 * The seven animals at a moment, back to front, each facing the way it really goes. The rules above (the roaming, the
 * hay, the barn, the push of `keepApart`) each know a way for the nose, but their sum moves the body in another way: it
 * slid sideways while the legs stepped forward. So the way of the body is measured (where the animal is a moment after
 * and before, which is a function of the clock like the rest) and the nose follows it once it moves at a walking pace; at
 * rest the rule's own way holds (a turn on the spot, the pile it faces).
 * @param {number} ms
 * @param {Parameters<typeof herdAt>[1]} context  as `herdAt` (see above)
 * @returns {ReturnType<typeof herdAt>}
 */
export function animalsAt(ms, context) {
  const now = herdAt(ms, context);
  if (!now.some((a) => a.pose === 'walk')) return now; // nobody walks: nobody is measured
  // Only a roaming animal may step back or aside; one that goes to the hay or the barn faces the way it goes.
  const free = !context.barn && hayWeight(ms, context.hayStartedAt, context.hayGather) === 0;
  const before = herdAt(ms - LOOK, context);
  const after = herdAt(ms + LOOK, context);
  for (const a of now) {
    if (a.pose !== 'walk') continue; // one that stands and is pushed aside shuffles, it does not turn for it
    const b = before.find((q) => q.id === a.id);
    const c = after.find((q) => q.id === a.id);
    const seconds = (2 * LOOK) / 1000;
    const vx = ((c.x - b.x) * SCREEN.width) / seconds;
    const vy = ((c.depth - b.depth) * SCREEN.depth * GROUND_DEPTH) / seconds;
    const w = smooth((Math.hypot(vx, vy) - 3) / 6);
    if (w <= 0) continue;
    const way = Math.atan2(vy, vx);
    // A step back or to the side (more than a third of a circle off the nose) is a step, not a turn: the nose stays.
    if (free && Math.abs(gapOf(a.heading, way)) > TURN_LIMIT) continue;
    a.heading = aim(a.heading, way, w);
  }
  return now;
}

/** How much of its place about the flock a sheep keeps while the flock walks (the rest it takes back to the flock's own place). */
const KEEP = 0.5;
/** The seconds before the flock sets off in which a sheep takes no step of its own: it stands and comes round to the flock. */
const HOLD = 6;
/** How far a sheep strays from its place in the flock, at the most (shares of the width and the depth). */
const STRAY = [0.07, 0.1];
const carried = new Map();

/**
 * Where a sheep stands about its place in the flock, and what it does there (DEC-156). In a rest of the flock it takes steps of
 * its own (its own roaming, from a start of its own for each rest, so each sheep steps at its own times and its own way); the
 * flock's walk carries it along, and over the walk it comes half way back to its place, so that no sheep strays far.
 * @returns {{x: number, depth: number, free: object | null, held: boolean, since: number, until: number}}  the place about the flock's (shares),
 *          its own roaming if the flock rests (else null), and the seconds since the flock stopped and until it sets off again
 */
function ownSteps(seed, spec, index, seconds) {
  const rests = restsAt(seed, FLOCK.roam, 100, seconds - spec.lag);
  const steps = (id, since) =>
    roam(seed, spec.roam, index, since + unit(seed, index, id, 91) * 3600);
  const soft = (v, lim) => lim * Math.tanh(v / lim);
  const shift = (id, since) => {
    const a = steps(id, since);
    const b = steps(id, 0);
    return [a.x - b.x, a.depth - b.depth];
  };
  // Where it was at the end of the last rest before, and where it starts the next: the rests before, one after the other.
  const key = `${index}|${rests.epochs.map((e) => e.id).join(',')}`;
  let held = carried.get(key);
  if (!held) {
    held = { end: [0, 0], start: [0, 0] };
    for (const { id, length } of rests.epochs) {
      const d = shift(id, Math.max(0, length - HOLD));
      held.end = [soft(held.start[0] + d[0], STRAY[0]), soft(held.start[1] + d[1], STRAY[1])];
      held.start = [held.end[0] * KEEP, held.end[1] * KEEP];
    }
    if (carried.size > 256) carried.clear();
    carried.set(key, held);
  }
  if (rests.inside) {
    const e = rests.progress;
    return {
      x: lerp(held.end[0], held.start[0], e),
      depth: lerp(held.end[1], held.start[1], e),
      free: null,
      held: false,
      since: 0,
      until: 0,
    };
  }
  const at = Math.min(rests.since, Math.max(0, rests.since + rests.until - HOLD)); // it holds still before the flock walks
  const d = shift(rests.id, at);
  return {
    x: soft(held.start[0] + d[0], STRAY[0]),
    depth: soft(held.start[1] + d[1], STRAY[1]),
    free: steps(rests.id, at),
    held: at < rests.since,
    since: rests.since,
    until: rests.until,
  };
}

/** Where a sheep of the flock is when it is not lying: its place in the flock (a moment behind the one before it, `lag`, so that
 * the sheep set off one after the other) and its own steps about it; and what it does and the way it faces there. */
function sheepAt(seed, spec, index, seconds, night = 0, flockRest = FLOCK.home) {
  const flock = roam(seed, FLOCK.roam, 100, seconds - spec.lag);
  const steps = ownSteps(seed, spec, index, seconds);
  let own;
  if (steps.free) {
    // When the flock has stopped it comes round, in a few seconds, from the way the flock faced to the way of its own.
    const own1 = smooth(steps.since / COME_ROUND) * smooth(steps.until / COME_ROUND);
    const heading = aim(flock.heading, steps.free.heading, own1);
    own = { ...steps.free, heading, facing: Math.cos(heading) >= 0 ? 'right' : 'left' };
    if (steps.held)
      Object.assign(own, { pose: 'stand', walking: false, turning: false, turned: 1 });
  } else {
    own = { ...flock, pose: flock.walking ? 'walk' : 'stand' };
  }
  return {
    at: [
      lerp(flock.x, flockRest[0], smooth(night)) + spec.flock[0] + steps.x,
      lerp(flock.depth, flockRest[1], smooth(night)) + spec.flock[1] + steps.depth,
    ],
    own,
    flock,
    steps,
  };
}

/**
 * A sheep in a spell of lying (`lie.js`), or on its walk back to the flock after one: where it is, how far down, and what
 * it does; null when it is in neither. It lies where it stood when the spell began, and walks from there to where it
 * would be now, at a sheep's pace.
 * @param {[number, number]} now  where it would be now
 */
function lieAround(seed, spec, index, seconds, now) {
  const spell = lieSpell(seed, index, seconds, (start, end) => {
    // Only where the flock has been resting a while and will rest on, and it is not taking a step of its own.
    const here = sheepAt(seed, spec, index, start);
    const { free, since, until } = here.steps;
    return (
      !!free && since >= COME_ROUND && until > end - start + 5 && !free.walking && !free.turning
    );
  });
  if (!spell) return null;
  const held = sheepAt(seed, spec, index, spell.start);
  if (seconds <= spell.end) {
    return {
      x: held.at[0],
      depth: held.at[1],
      lie: lieWeight(seconds - spell.start),
      own: { pose: 'lie', walking: false, facing: held.own.facing, heading: held.own.heading },
    };
  }
  const away = px(now[0] - held.at[0], now[1] - held.at[1]);
  const length = clamp(away / LIE.pace, 2, LIE.catchUp);
  const f = (seconds - spell.end) / length;
  if (f >= 1) return null;
  const e = smooth(f);
  const at = [lerp(held.at[0], now[0], e), lerp(held.at[1], now[1], e)];
  const own = {};
  if (away > 3) {
    // It goes back facing the way it goes, unless that is more than a third of a circle off the way it lay: a step back.
    const way = headingOf(held.at, now);
    const goes = Math.abs(gapOf(held.own.heading, way)) > TURN_LIMIT ? held.own.heading : way;
    // It comes round to it as it gets up and sets off, not at once.
    const heading = aim(held.own.heading, goes, smooth((seconds - spell.end) / 2.5));
    Object.assign(own, {
      pose: 'walk',
      walking: true,
      heading,
      facing: Math.cos(heading) >= 0 ? 'right' : 'left',
    });
  }
  return { x: at[0], depth: at[1], lie: 0, own };
}

/**
 * Where the seven animals are when they go about their day, with no hay: the roaming, the resting places, kept apart, in the
 * field's own x and depth, kept in the field.
 * @returns {{x: number, depth: number, own: object, lie: number}[] & {rest: number}}
 */
function wanderAt(ms, { seed, restDay, still, bounds, barn }) {
  const seconds = ms / 1000;
  // With a barn the animals do not stand about at night: they are in it, so there are no resting places.
  const rest = barn ? 0 : clamp(still, 0, 1);
  const flockRest = restSpot(seed, { home: FLOCK.home }, 100, FLOCK.home, restDay);
  const xMin = Math.max(FIELD.xMin, bounds.xMin ?? FIELD.xMin);
  const xMax = Math.min(FIELD.xMax, bounds.xMax ?? FIELD.xMax);

  // Where each animal roams to (shares of the width and depth), then kept from standing on another of a different kind.
  const roamed = HERD.map((spec, index) => {
    // A sheep takes short steps of its own about its place in the flock, at its own times and each its own way; when the flock
    // walks it goes with it, a moment behind the one before, facing the way the flock goes (DEC-156).
    let own;
    let x;
    let depth;
    if (spec.flock) {
      const sheep = sheepAt(seed, spec, index, seconds, rest, flockRest);
      own = sheep.own;
      [x, depth] = sheep.at;
    } else {
      own = roam(seed, spec.roam, index, seconds);
      x = own.x;
      depth = own.depth;
    }
    const resting = restSpot(seed, spec, index, flockRest, restDay);
    const toRest = smooth(rest);
    x = lerp(x, resting[0], toRest);
    depth = lerp(depth, resting[1], toRest);
    // A sheep lies down now and then where it stands, and walks back to the flock after (DEC-142); it lies at its resting
    // place too, once it is there.
    let lie = 0;
    if (spec.flock) {
      lie = smooth((rest - 0.9) / 0.1);
      if (rest === 0) {
        const lying = lieAround(seed, spec, index, seconds, [x, depth]);
        if (lying) {
          ({ x, depth, lie } = lying);
          Object.assign(own, lying.own);
        }
      }
      if (lie > 0) own.pose = 'lie';
    }
    return { kind: spec.kind, own, x, depth, lie };
  });
  keepApart(roamed);
  // From a share of the width on the screen to the field's x.
  const list = roamed.map(({ x, depth, own, lie }) => ({
    x: clamp(xMin + x * (xMax - xMin), xMin, xMax),
    depth: clamp(depth, FIELD.depthMin, FIELD.depthMax),
    own,
    lie,
  }));
  return Object.assign(list, { rest });
}
