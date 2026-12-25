// The animals that visit the shore (DESIGN.md 4.3, docs/scenes/lake-cast.md): the heron that flies in, wades and strikes at fish and
// flies off, the deer that comes down to the water to drink, the ducks that swim in a file. Pure, like `life.js`: an event of the
// clock (`shared/events.js`) and the width of the screen go in, plain numbers come out (where each is, which way it faces, how it
// moves, in the centimetres of `animal3d/`), and `animalView.js` only poses a 3D body from them. Nothing is added up from frame
// to frame, so a pause or a jump of the clock makes no difference, and a test can pin any second of a visit.
import { clamp01, lerp, smooth, wrapPi } from '../../../shared/math.js';
import { WATERLINE, bankPlace, bankScale } from '../layout.js';
import { createRoute } from './route.js';

/**
 * The windows of the animals (seconds): ten minutes each, a heron or a deer in about one in six, ducks in about one in four, and
 * every visit fits inside its window. They are rarer than a fish or a flock, so where one of them comes, no fish jumps and no
 * flock crosses (the one-visitor rule of `shared/events.js`).
 */
export const ANIMAL_VISITORS = Object.freeze([
  { name: 'heron', period: 600, chance: 1 / 6, span: 150, salt: 73 },
  { name: 'deer', period: 600, chance: 1 / 6, span: 136, salt: 74 },
  { name: 'ducks', period: 600, chance: 1 / 4, span: 220, salt: 75 },
]);

/** How many days, counting from the 1st of January (shifted for the hemisphere, `daysOf`), a thing of the year is there. */
const inYear = (days, from, to) => days >= from && days <= to;

/** Spring to autumn: from the middle of March to the end of October. */
export const WARM_SEASON = Object.freeze([75, 305]);
/** The weeks of the ducklings, from the middle of May to the end of July. */
export const DUCKLINGS = Object.freeze([135, 210]);

/**
 * How much a window of an animal is wanted by the world it starts in (a weight for the chance).
 * - the heron: mornings and evenings from spring to autumn, never in rain, at night or with snow on the ground;
 * - the deer: dawn and dusk, all year, never in rain or at night;
 * - the ducks: by day from spring to autumn, never in rain or with ice on the shore.
 * @param {string} name
 * @param {{weather: object, snowCover: number}} snapshot
 * @param {{night: number, golden: number}} tod
 * @param {number} days  the day of the year (`daysOf(...).day`)
 * @returns {number}  0 for a name that is not an animal
 */
export function animalWeight(name, snapshot, tod, days) {
  const { weather } = snapshot;
  const dry = weather.precipitation < 0.15 && weather.storminess < 0.3;
  const day = clamp01(1 - tod.night * 3);
  const warm = inYear(days, WARM_SEASON[0], WARM_SEASON[1]);
  if (name === 'heron') {
    return dry && warm && snapshot.snowCover < 0.1 ? day * (0.15 + 1.6 * tod.golden) : 0;
  }
  if (name === 'deer') return dry ? clamp01(1 - tod.night * 1.5) * (0.1 + 1.8 * tod.golden) : 0;
  if (name === 'ducks') return dry && warm && snapshot.snowCover < 0.1 ? day : 0;
  return 0;
}

/** How much of the winter coat a deer wears on a day of the year: 1 from November to March, 0 from May to September. */
export const winterCoat = (days) =>
  days < 75 || days > 300
    ? 1
    : days < 120
      ? 1 - (days - 75) / 45
      : days > 270
        ? (days - 270) / 30
        : 0;

// ---- Where things stand on the screen -----------------------------------------------------------------------------------------

/** Design units on the screen for a centimetre of a near animal (a deer is 150 cm long: about 60 units). */
export const CM = 0.44;

/** How much bigger than life each is drawn: the small ones are made a little larger so that they can be seen from across the lake. */
export const SIZE = Object.freeze({ heron: 1.08, deer: 1, hen: 1.35, drake: 1.35, duckling: 1.7 });
/** How much of a distance along the ground, towards the viewer, shows as a distance down the screen. */
export const DEPTH = 0.3;
/** How far away the far things are drawn: at this many centimetres back an animal is half as big. */
const FAR = 1800;

/** How big a thing is at `z` centimetres towards the viewer (negative is away), compared with one at 0. */
export const sizeAt = (z) =>
  z < 0 ? 1 / (1 - Math.max(z, -9000) / FAR) : 1 + Math.min(z, 3000) / 2400;
/** How far down the screen (in centimetres of a near thing) a point `z` centimetres towards the viewer is. */
const downAt = (z) => (z < 0 ? -FAR * Math.log(1 - Math.max(z, -9000) / FAR) : z + (z * z) / 4800);

/**
 * Turns a spot of the ground, in centimetres from an anchor on the screen, into where it is drawn.
 * @param {number} ax  the screen's x of the anchor, in design units
 * @param {number} ay
 * @param {number} width  the screen's width in design units
 */
function groundOf(ax, ay, width, grown = 1) {
  const base = CM * bankScale(width);
  return (x, z) => {
    const size = sizeAt(z);
    return {
      x: ax + x * base * size,
      y: ay + downAt(z) * base * DEPTH,
      scale: base * size * grown,
    };
  };
}

/** The 'fades in over `inSeconds`, out over `outSeconds` before the end' factor of a visit. */
const visible = (s, span, inSeconds, outSeconds) =>
  smooth(clamp01(s / inSeconds)) * smooth(clamp01((span - s) / outSeconds));

/** Which bank an event is at: `left` or `right`, from its first number. */
const sideOf = (event) => (event.u(0) < 0.5 ? 'left' : 'right');

const TAU = Math.PI * 2;

/** A place with its size made `k` times bigger. */
const grow = (place, k) => ({ ...place, scale: place.scale * k });

// ---- The heron ------------------------------------------------------------------------------------------------------------

/** The heron's visit: it flies in, lands in the shallows, wades and strikes, and flies away. Seconds, and centimetres. */
export const HERON = Object.freeze({
  span: 150,
  arrive: 9,
  stand: 118,
  jitter: 10,
  crouch: 1.3,
  // flight is shown slower than a real heron flies (about 9 metres a second), so that it can be watched
  from: { x: 1500, z: -2600, up: 720 },
  out: { x: 3600, z: -3600, up: 760 },
  wing: 2.1,
  water: 9,
});

/**
 * One flight: a line in the air from `a` to `b` ({x, z, up} in cm) over `[t0, t1]`, and the numbers of the body in it. `ease`
 * shapes the way along it (0 to 1), `rise` the height.
 */
function flight(s, t0, t1, a, b, ease, rise) {
  const u = clamp01((s - t0) / (t1 - t0));
  const at = (v) => {
    const k = ease(clamp01(v));
    return { x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k), up: lerp(a.up, b.up, rise(clamp01(v))) };
  };
  const p = at(u);
  const q = at(Math.min(1, u + 0.01));
  const r = at(Math.max(0, u - 0.01));
  const dt = (t1 - t0) * 0.02;
  const speed = Math.hypot(q.x - r.x, q.z - r.z) / dt;
  const climb = (q.up - r.up) / dt;
  const heading = Math.hypot(q.x - r.x, q.z - r.z) < 1e-6 ? null : Math.atan2(q.z - r.z, q.x - r.x);
  return { ...p, heading, speed, pitch: Math.atan2(climb, Math.max(30, speed)), u };
}

/**
 * The heron. It flies in from the far side of the lake, flaring its wings to land in the shallows under a bank, then wades a few
 * slow steps, stands with its neck stretched and folded in turn, and strikes at a fish a time or two; at last it crouches and
 * flies off across the lake, getting smaller as it goes.
 * @param {{u: (k: number) => number, seconds: number}} event
 * @param {number} width  the screen's width in design units
 */
export function heronAt(event, width) {
  const s = event.seconds;
  if (s < 0 || s >= HERON.span) return null;
  const side = sideOf(event);
  const ax = bankPlace(
    side,
    side === 'left' ? 300 + event.u(1) * 300 : 1230 + event.u(1) * 330,
    width,
  );
  const ay = WATERLINE + 16 + event.u(3) * 10;
  const to = groundOf(ax, ay, width, SIZE.heron);
  const dir = event.u(2) < 0.5 ? -1 : 1; // which way it faces when it stands: left or right
  const away = event.u(6) < 0.5 ? -1 : 1; // which way it flies off
  const approach = event.u(8) < 0.5 ? -1 : 1; // and which way it came from
  const off = HERON.stand + event.u(4) * HERON.jitter;
  const face = dir > 0 ? 0 : Math.PI;

  // the standing and wading: a stay, a few slow steps, strikes, looks
  const strikeAt = 14 + event.u(5) * 12;
  const steps = [
    { stay: strikeAt, mode: 'look', face },
    { walk: [dir * 70, 26], speed: 13, mode: 'wade' },
    { stay: 6, mode: 'strike' },
    { stay: 9, mode: 'look' },
    { walk: [dir * 120, 8], speed: 13, mode: 'wade' },
    { stay: 6, mode: 'strike' },
    { stay: 8, mode: 'look', face: face + (dir > 0 ? -0.5 : 0.5) },
    { walk: [dir * 165, -12], speed: 13, mode: 'wade' },
  ];
  const lead = createRoute([0, 0], face, steps).duration;
  const route = createRoute([0, 0], face, [
    ...steps,
    { stay: Math.max(2, off - HERON.arrive - lead), mode: 'look', face },
  ]);

  const frame = (over) => ({
    kind: 'heron',
    seconds: s,
    salt: event.u(7) * 6,
    alpha: 1,
    gait: 0,
    walked: 0,
    hunch: 0.5,
    strike: 0,
    look: 0,
    open: 0,
    beat: 0,
    stroke: 0,
    tuck: 0,
    dangle: 0,
    crouch: 0,
    pitch: 0,
    bank: 0,
    lift: 0,
    water: HERON.water,
    mirror: 1,
    ...over,
  });
  const at = (p) => {
    const place = to(p.x, p.z);
    return { x: place.x, y: place.y, scale: place.scale };
  };

  if (s < HERON.arrive) {
    // the flight in: down out of the distance, wings beating, slowing and flaring at the end
    const from = { x: approach * HERON.from.x, z: HERON.from.z, up: HERON.from.up };
    const f = flight(
      s,
      0,
      HERON.arrive,
      from,
      { x: 0, z: 0, up: 0 },
      (v) => 1 - (1 - v) ** 1.5,
      (v) => v ** 0.8,
    );
    const land = smooth(clamp01((f.u - 0.85) / 0.15)); // in the last of the flight it turns to face the way it will stand
    const flying = f.heading ?? face;
    const flare = smooth(clamp01((f.u - 0.78) / 0.22));
    return frame({
      ...at(f),
      alpha: smooth(clamp01(s / 1.5)),
      heading: flying + wrapPi(face - flying) * land,
      lift: f.up,
      open: 1,
      beat: s * HERON.wing,
      stroke: lerp(0.8, 1, flare),
      tuck: lerp(1, 0.2, flare),
      dangle: flare,
      pitch: lerp(f.pitch, 0.4, flare),
      mirror: clamp01(1 - f.up / 400),
    });
  }
  if (s < off) {
    const r = route.at(s - HERON.arrive);
    const wading = r.mode === 'wade';
    // after the landing the wings come up and in
    const settle = clamp01((s - HERON.arrive) / 1.6);
    const look = Math.sin(s * 0.31 + event.u(9) * 6) * 0.7;
    let hunch = 0.55 + 0.35 * Math.sin(s * 0.11 + 1);
    let strike = 0;
    if (r.mode === 'strike') {
      // coil, shoot forward, hold, and draw the neck back in
      const t = r.local;
      hunch = lerp(hunch, 0.9, smooth(clamp01(t / 2.2)));
      strike = smooth(clamp01((t - 2.2) / 0.22)) * (1 - smooth(clamp01((t - 3.1) / 1.6)));
    }
    return frame({
      ...at(r),
      heading: r.heading,
      gait: wading ? 1 : 0,
      walked: r.walked,
      hunch,
      strike,
      look: strike > 0.05 ? 0 : look,
      open: 1 - settle,
      beat: s * HERON.wing,
      stroke: 0.6,
      dangle: 1,
    });
  }
  // the take-off: a crouch, a turn into the line of the flight, a spring, and the climb away across the lake
  const end = route.at(route.duration);
  const t = s - off;
  const fly = off + HERON.crouch;
  const climb = (second) =>
    flight(
      second,
      fly,
      HERON.span,
      { x: end.x, z: end.z, up: 0 },
      { x: end.x + away * HERON.out.x, z: HERON.out.z, up: HERON.out.up },
      (v) => v ** 1.25,
      (v) => smooth(Math.min(1, v * 2.4)) * 0.9 + v * 0.1,
    );
  if (s < fly) {
    const launch = climb(fly + 0.3).heading;
    return frame({
      ...at(end),
      heading: end.heading + wrapPi(launch - end.heading) * smooth(clamp01(t / HERON.crouch)),
      crouch: smooth(clamp01(t / 0.8)),
      hunch: 0.35,
      open: smooth(clamp01((t - 0.5) / 0.8)),
      beat: s * HERON.wing,
      stroke: 1,
      dangle: 1,
    });
  }
  const f = climb(s);
  return frame({
    ...at(f),
    alpha: smooth(clamp01((HERON.span - s) / 2.5)),
    heading: f.heading ?? end.heading,
    lift: f.up,
    open: 1,
    beat: s * HERON.wing,
    stroke: 1,
    tuck: smooth(clamp01((s - fly) / 1.6)),
    dangle: 1 - smooth(clamp01((s - fly) / 1.2)),
    pitch: f.pitch,
    mirror: clamp01(1 - f.up / 400) * clamp01(1 - f.u * 1.5),
  });
}

// ---- The deer ---------------------------------------------------------------------------------------------------------------

/** The deer's visit: it comes down the bank to the water, drinks with its head lifted now and then, and goes back up. */
export const DEER = Object.freeze({
  span: 136,
  walk: 38,
  hurry: 55,
  drink: [13, 16],
  look: [3.5, 5],
});

/**
 * The deer comes out of the grass of a bank, walks down to the water's edge stopping to look, drinks (it lifts its head for a
 * few seconds every so often, ears turning) and goes back up the way it came.
 * @param {{u: (k: number) => number, seconds: number}} event
 * @param {number} width
 * @param {(side: 'left'|'right', x: number) => number} ground  the y of the top of a bank at x (design units of the bank)
 * @param {number} [winter]  0 (the summer coat) to 1 (the winter coat)
 */
export function deerAt(event, width, ground, winter = 0) {
  const s = event.seconds;
  if (s < 0 || s >= DEER.span) return null;
  const side = sideOf(event);
  const xd = side === 'left' ? 200 + event.u(1) * 400 : 1280 + event.u(1) * 400; // where it drinks, in the design
  const ax = bankPlace(side, xd, width);
  const ay = WATERLINE - 3;
  const base = CM * bankScale(width);
  // the grass it comes from: up the bank, a little to one side (cm from where it drinks)
  const dir = event.u(2) < 0.5 ? -1 : 1;
  const topY = Math.min(ground(side, xd) + 12, ay - 26);
  const back = ((ay - topY) / (base * DEPTH)) * 0.9;
  const along = dir * (60 + event.u(3) * 150);
  const start = [along, -back];
  const mid = [along * 0.45 + dir * 40, -back * 0.45];
  const near = [along * 0.15, -back * 0.1];
  // the way it faces at the water: nearly straight at the viewer (the water is in front of the bank), a little to one side
  const face = Math.PI / 2 - dir * (0.1 + event.u(4) * 0.3);
  const first = [
    { stay: 3, mode: 'alert' },
    { walk: mid, speed: DEER.walk, mode: 'walk' },
    { stay: 3.5, mode: 'alert' },
    { walk: near, speed: DEER.walk, mode: 'walk' },
    { stay: 2.5, mode: 'alert' },
    { walk: [0, 0], speed: DEER.walk * 0.8, mode: 'walk' },
  ];
  const last = [
    { stay: 2, mode: 'alert' },
    { walk: near, speed: DEER.hurry * 0.8, mode: 'walk' },
    { walk: start, speed: DEER.hurry, mode: 'walk' },
  ];
  const heading = Math.atan2(mid[1] - start[1], mid[0] - start[0]);
  const lead = createRoute(start, heading, first).duration;
  const tail = createRoute([0, 0], face, last).duration;
  // drinking: head down, then up to look, then down again, until it is time to go
  const drinking = [];
  let t = 0;
  for (let k = 0; ; k++) {
    const down = DEER.drink[0] + event.u(10 + k) * (DEER.drink[1] - DEER.drink[0]);
    const up = DEER.look[0] + event.u(30 + k) * (DEER.look[1] - DEER.look[0]);
    if (lead + t + down + up + tail > DEER.span - 6) break;
    drinking.push(
      { stay: down, mode: 'drink', face: k === 0 ? face : undefined },
      { stay: up, mode: 'alert' },
    );
    t += down + up;
  }
  const route = createRoute(start, heading, [...first, ...drinking, ...last]);
  const end = Math.min(DEER.span, route.duration + 1);
  if (s >= end) return null;
  const r = route.at(s);
  const place = groundOf(ax, ay, width)(r.x, r.z);
  let lower = 0;
  let alert = 0.3;
  let look = 0;
  if (r.mode === 'drink') {
    // the head goes down over a second and a half, and comes up at the end
    lower = smooth(clamp01(r.local / 1.8)) * smooth(clamp01(r.left / 1.2));
    alert = 0;
  } else if (r.mode === 'alert') {
    alert = 1;
    look = Math.sin(s * 0.9 + event.u(6) * 6) * 0.8;
  }
  return {
    kind: 'deer',
    seconds: s,
    salt: event.u(7) * 6,
    ...place,
    alpha: visible(s, end, 2.5, 3),
    heading: r.heading,
    walked: r.walked,
    gait: r.speed > 0.5 ? 1 : 0,
    lower,
    alert,
    look,
    turn: 0,
    buck: event.u(8) < 0.35 && winter > 0.2,
    winter,
    mirror: clamp01(1 - Math.hypot(r.x, r.z) / 60),
    water: 0,
  };
}

// ---- The ducks ---------------------------------------------------------------------------------------------------------------

/** The ducks' visit: a file of them swims to and fro in the water under a bank, the hen first, the ducklings after her. */
export const DUCKS = Object.freeze({ span: 220, fade: 7, lap: 96, follow: 2.1, young: 1.1 });

/**
 * The ducks: two to four (the first a hen, the rest drakes or hens), and from the middle of May to the end of July three to six
 * ducklings in a file behind them. They swim a long, lazy figure of eight, so that they face every way in turn, all over the
 * same line: each follows the one before it, a moment later. Now and then one tips its head under the water to feed.
 * @param {{u: (k: number) => number, seconds: number}} event
 * @param {number} width
 * @param {number} days  the day of the year (`daysOf(...).day`), for the ducklings
 * @returns {object[]}  one frame for each, `kind` is hen, drake or duckling
 */
export function ducksAt(event, width, days) {
  const s = event.seconds;
  if (s < 0 || s >= DUCKS.span) return [];
  const side = sideOf(event);
  const cx = side === 'left' ? 260 + event.u(1) * 260 : 1360 + event.u(1) * 260;
  const to = groundOf(bankPlace(side, cx, width), WATERLINE + 40 + event.u(5) * 20, width);
  const adults = 2 + Math.floor(event.u(3) * 3);
  const young = inYear(days, DUCKLINGS[0], DUCKLINGS[1]) ? 3 + Math.floor(event.u(4) * 4) : 0;
  const A = 300 + event.u(2) * 110; // how far it swims to each side (cm)
  const B = 60 + event.u(6) * 40; // and how far towards and away from the viewer
  const w = TAU / DUCKS.lap;
  const phase = event.u(9) * TAU;
  const at = (tau) => ({ x: A * Math.sin(w * tau + phase), z: B * Math.sin(2 * w * tau + 1.1) });
  const alpha = visible(s, DUCKS.span, DUCKS.fade, DUCKS.fade);
  const out = [];
  const place = (index, kind, lag) => {
    const tau = s - lag;
    const p = at(tau);
    const q = at(tau + 0.15);
    const r = at(tau - 0.15);
    // a dabble: now and then the head goes under and the tail comes up, a few seconds, for the adults
    const m = (tau + index * 11) % (31 + index * 3);
    out.push({
      kind,
      seconds: s,
      salt: index * 1.7 + event.u(7) * 3,
      ...grow(to(p.x, p.z), SIZE[kind]),
      alpha,
      heading: Math.atan2(q.z - r.z, q.x - r.x),
      float: 3.4,
      neck: 0.45 + 0.25 * Math.sin(tau * 0.17 + index),
      look: Math.sin(tau * 0.41 + index * 2.3) * 0.5,
      dabble: kind !== 'duckling' && m >= 0 && m < 3.6 ? Math.sin((m / 3.6) * Math.PI) ** 0.7 : 0,
      paddle: 1,
      walk: tau * (kind === 'duckling' ? 1.9 : 1.1),
      bob: Math.sin(tau * 1.4 + index * 2.1) * 0.35,
      water: 0,
      mirror: 1,
    });
  };
  for (let k = 0; k < adults; k++) {
    place(k, k === 0 || event.u(10 + k) < 0.4 ? 'hen' : 'drake', k * DUCKS.follow);
  }
  for (let k = 0; k < young; k++) {
    place(adults + k, 'duckling', adults * DUCKS.follow + 0.4 + k * DUCKS.young);
  }
  return out;
}
