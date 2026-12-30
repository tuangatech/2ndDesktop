// The animals that visit the shore (DESIGN.md 4.3, scenes/lake/CAST.md): the heron that flies in, wades and strikes at fish and
// flies off, the deer that comes down to the water to drink, the ducks that swim in a file, the dragonflies that hover and dart
// over the reeds, the butterflies over the flowers, the geese that cross the sky in a V or come down on the water. Pure, like `life.js`: an event of the
// clock (`shared/events.js`) and the width of the screen go in, plain numbers come out (where each is, which way it faces, how it
// moves, in the centimetres of `animal3d/`), and `animalView.js` only poses a 3D body from them. Nothing is added up from frame
// to frame, so a pause or a jump of the clock makes no difference, and a test can pin any second of a visit.
import { clamp01, lerp, smooth, wrapPi } from '../../../shared/math.js';
import { FAR_SHORE, WATERLINE, bankPlace, bankScale, place } from '../layout.js';
import { yearOf } from './calendar.js';
import { createRoute } from './route.js';

/**
 * The windows of the animals (seconds): ten minutes each for the heron, the deer and the ducks (a quarter to a third of them have a
 * visit at the best time of the year, `animalWeight`), half an hour for the geese, three minutes for the dragonflies and the
 * butterflies; every visit fits inside its window. A visit takes a place or two (`places`: the bank, the water, the sky, and
 * for the insects the air over the reeds and over the flowers): two animals of different places can be there together (the
 * owner, 2026-12-27), as the ducks on the water and a butterfly, or a heron on the bank and a dragonfly beside it; of the same
 * place the rarer one wins (the one-visitor rule of `shared/events.js`).
 */
export const ANIMAL_VISITORS = Object.freeze([
  { name: 'heron', period: 600, chance: 1 / 4, span: 230, salt: 73, places: ['bank'] },
  { name: 'deer', period: 600, chance: 1 / 4, span: 136, salt: 74, places: ['bank'] },
  // the does across the lake, on the far shore (DEC-237): a place of their own
  { name: 'fardeer', period: 600, chance: 1 / 4, span: 300, salt: 83, places: ['farshore'] },
  { name: 'ducks', period: 600, chance: 1 / 3, span: 420, salt: 75, places: ['water'] },
  { name: 'dragonflies', period: 180, chance: 0.4, span: 90, salt: 76, places: ['reeds'] },
  // one dragonfly close to the viewer in the near reeds of the corner: a place of its own, so nothing blocks it and it blocks nothing
  { name: 'nearfly', period: 240, chance: 0.35, span: 90, salt: 79, places: ['corner'] },
  { name: 'butterflies', period: 180, chance: 0.4, span: 100, salt: 77, places: ['flowers'] },
  // and close to the viewer, over the flowers of the near corner (DEC-236): a place of their own, like the dragonfly of the corner
  { name: 'nearwings', period: 240, chance: 0.4, span: 100, salt: 82, places: ['nearflowers'] },
  {
    name: 'geese',
    period: 1800,
    chance: 1 / 4,
    span: 342,
    // a flock that crosses the sky is over in about a minute; one that lands floats for minutes
    spanOf: (u) => (u(2) < GEESE.lands ? GEESE.span : GEESE.cross),
    salt: 78,
    // a flock that lands takes the water too; one that only crosses takes the sky and leaves the ducks and the fish alone
    places: ['sky', 'water'],
    placesOf: (u) => (u(2) < GEESE.lands ? ['sky', 'water'] : ['sky']),
  },
]);

/** How many days, counting from the 1st of January (shifted for the hemisphere, `daysOf`), a thing of the year is there. */
const inYear = (days, from, to) => days >= from && days <= to;

/** The weeks of the ducklings, from the middle of May to the end of July. */
export const DUCKLINGS = Object.freeze([135, 210]);
/** The wind (0 to 1) above which no dragonfly flies. */
export const DRAGONFLY_WIND = 0.5;
/** The wind (0 to 1) above which no butterfly flies. */
export const BUTTERFLY_WIND = 0.6;

/**
 * How much a window of an animal is wanted by the world it starts in (a weight for the chance): the year of the animal
 * (`game/calendar.js`), the hour and the weather.
 * - the heron: mornings and evenings, a little by day, all year (rarer in winter), never in rain, at night or with snow on the ground;
 * - the deer, and the does of the far shore: dawn and dusk, and in the cold by day too, all year, never in rain or at night;
 * - the ducks: by day, all year (rarer in winter), never in rain or with snow or ice on the shore;
 * - the dragonflies, and the one of the near reeds: by day from the middle of April to the middle of October, never in rain, in a strong wind or at night, a little less at dawn and dusk;
 * - the butterflies, and those of the near corner: by day from the end of March to the middle of October, the sunnier the more, never in rain, in a strong wind or at night;
 * - the geese: by day in spring and autumn, a few in winter, never in rain.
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
  // the insects of the corner and the does of the far shore keep the year of their kind
  const kind = { nearfly: 'dragonflies', nearwings: 'butterflies', fardeer: 'deer' }[name] ?? name;
  const year = yearOf(kind, days);
  if (name === 'heron') {
    return dry && snapshot.snowCover < 0.1 ? day * (0.35 + 1.4 * tod.golden) * year : 0;
  }
  if (kind === 'deer') {
    // in the cold the deer feeds by day as well
    const byDay = 0.35 + 0.3 * winterCoat(days);
    return dry ? clamp01(1 - tod.night * 1.5) * (byDay + 1.5 * tod.golden) * year : 0;
  }
  if (name === 'ducks') return dry && snapshot.snowCover < 0.1 ? day * year : 0;
  if (name === 'dragonflies' || name === 'nearfly') {
    const calm = (weather.wind ?? 0) < DRAGONFLY_WIND;
    return dry && calm ? day * (1 - 0.5 * tod.golden) * year : 0;
  }
  if (kind === 'butterflies') {
    const calm = (weather.wind ?? 0) < BUTTERFLY_WIND;
    return dry && calm ? day * (1 - 0.6 * (weather.cloud ?? 0)) * (1 - 0.4 * tod.golden) * year : 0;
  }
  if (name === 'geese') return dry ? day * year : 0;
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
export const SIZE = Object.freeze({
  heron: 1.08,
  deer: 1,
  hen: 1.35,
  drake: 1.35,
  duckling: 1.7,
  dragonfly: 4,
  nearfly: 15, // close to the viewer, over the near reeds
  butterfly: 4,
  nearwings: 14, // close to the viewer, over the flowers of the corner
  goose: 1.3,
  fish: 2.6,
});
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

/**
 * Which bank an event is at. The lake has one bank, on the right (the owner, 2026-12-26, DEC-201), so every animal that needs a
 * bank (the heron, the deer, the dragonflies, the butterflies) comes to it; the animals of the open water (the ducks, the geese,
 * the fish) have the whole width of the lake.
 */
const sideOf = () => 'right';

const TAU = Math.PI * 2;

/** A place with its size made `k` times bigger. */
const grow = (place, k) => ({ ...place, scale: place.scale * k });

// ---- The heron ------------------------------------------------------------------------------------------------------------

/** The heron's visit: it flies in, lands in the shallows, wades and strikes, and flies away. Seconds, and centimetres. */
export const HERON = Object.freeze({
  span: 230,
  arrive: 9,
  stand: 200,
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
  const ax = bankPlace(sideOf(event), 1230 + event.u(1) * 330, width);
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
  const xd = 1280 + event.u(1) * 400; // where it drinks, in the design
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
    drinking.push({ stay: down, mode: 'drink', face }, { stay: up, mode: 'alert', face });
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

/** The does of the far shore (DEC-237): they come out of the forest, graze, drink at the water and go back. */
export const FARDEER = Object.freeze({
  span: 300,
  size: 0.5, // half the size of the deer of the near bank: they are across the water
  speed: 30,
  graze: [14, 22],
  look: [3.5, 6],
  drink: [11, 15],
  /** Grazes before the water and after it. */
  rounds: 3,
});

/**
 * One doe, sometimes two. A head goes down on the grass side-on, and at the water only when the doe faces the lake, three
 * quarters toward the viewer (the owner, 2026-12-29: a deer does not drink sideways).
 * @param {{u: (k: number) => number, seconds: number}} event
 * @param {number} width  the screen's width in design units
 * @param {number} [winter]  0 (the summer coat) to 1 (the winter coat)
 * @returns {object[]}  none, one or two frames (`kind: 'deer'`)
 */
export function farDeerAt(event, width, winter = 0) {
  if (event.seconds < 0 || event.seconds >= FARDEER.span) return [];
  const count = event.u(5) < 0.5 ? 2 : 1;
  return Array.from({ length: count }, (_, i) => doeAt(event, width, winter, i)).filter(Boolean);
}

function doeAt(event, width, winter, i) {
  const u = (k) => event.u(400 + i * 60 + k);
  const late = i * (6 + u(0) * 6); // the second follows the first
  const s = event.seconds - late;
  if (s < 0) return null;
  const scale = CM * FARDEER.size;
  const dir = event.u(2) < 0.5 ? -1 : 1; // the side of the forest they come from
  const ax = place('centre', 720 + event.u(1) * 320, width) + i * dir * (48 + u(1) * 20);
  const ay = FAR_SHORE - 1; // the water's edge
  const back = (y) => (y - ay) / (scale * DEPTH); // centimetres back from the water for a height on the screen
  const along = dir * (220 + u(2) * 220);
  const start = [along, back(680)];
  const spots = [
    [along * 0.55, back(685 + u(3) * 5)],
    [along * 0.3, back(687 + u(4) * 5)],
  ];
  // at the water it faces the lake; on the grass it stands side-on, one way or the other
  const face = Math.PI / 2 + dir * (0.45 + u(5) * 0.2);
  const between = ([low, high], k) => low + u(k) * (high - low);
  const walk = (to) => ({ walk: to, speed: FARDEER.speed, mode: 'walk' });
  const grazing = (k) => {
    const side = u(30 + k) < 0.5 ? 0.25 : Math.PI - 0.25;
    return [
      walk(spots[k % 2]),
      { stay: between(FARDEER.graze, 10 + k), mode: 'graze', face: side },
      { stay: between(FARDEER.look, 20 + k), mode: 'alert', face: side },
    ];
  };
  const drinking = (k) => [
    { stay: between(FARDEER.drink, 40 + k), mode: 'drink', face },
    { stay: between(FARDEER.look, 42 + k), mode: 'alert', face },
  ];
  const rounds = Array.from({ length: FARDEER.rounds }, (_, k) => k);
  const route = createRoute(start, dir > 0 ? Math.PI : 0, [
    ...rounds.flatMap(grazing),
    walk([0, 0]),
    ...drinking(0),
    ...drinking(1),
    ...rounds.flatMap((k) => grazing(k + FARDEER.rounds)),
    walk(start),
  ]);
  const end = Math.min(FARDEER.span - late, route.duration + 1);
  if (s >= end) return null;
  const r = route.at(s);
  const y = ay + r.z * scale * DEPTH;
  // the head goes down in the way of the mode: to the water with the fore legs apart, to the grass with them side by side
  const bow = smooth(clamp01(r.local / 1.8)) * smooth(clamp01(r.left / 1.2));
  return {
    kind: 'deer',
    mode: r.mode,
    seconds: s,
    salt: u(6) * 6,
    x: ax + r.x * scale,
    y,
    scale,
    alpha: visible(s, end, 4, 4),
    heading: r.heading,
    walked: r.walked,
    gait: r.speed > 0.5 ? 1 : 0,
    lower: r.mode === 'drink' ? bow : 0,
    graze: r.mode === 'graze' ? bow : 0,
    alert: r.mode === 'alert' ? 1 : r.mode === 'graze' || r.mode === 'drink' ? 0 : 0.3,
    look: r.mode === 'alert' ? Math.sin(s * 0.9 + u(7) * 6) * 0.8 : 0,
    turn: 0,
    buck: false,
    winter,
    mirror: clamp01((y - 692) / 5), // only a doe near the water is seen in it
    water: 0,
  };
}

// ---- The ducks ---------------------------------------------------------------------------------------------------------------

/** The ducks' visit: a file of them swims to and fro on the open water, the hen first, the ducklings after her. */
export const DUCKS = Object.freeze({
  span: 420,
  fade: 7,
  lap: 96,
  follow: 2.1,
  young: 1.1,
  drift: { x: 90, z: 24, period: 190 }, // the whole file's slow wander over the water, in a long visit (cm, cm, seconds)
  margin: 300, // how far from either edge of the screen the middle of their swim is, at least (units)
});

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
  const cx = DUCKS.margin + event.u(1) * (width - 2 * DUCKS.margin); // anywhere on the open water of the lake
  const to = groundOf(cx, WATERLINE + 40 + event.u(5) * 20, width);
  const adults = 2 + Math.floor(event.u(3) * 3);
  const young = inYear(days, DUCKLINGS[0], DUCKLINGS[1]) ? 3 + Math.floor(event.u(4) * 4) : 0;
  const A = 300 + event.u(2) * 110; // how far it swims to each side (cm)
  const B = 60 + event.u(6) * 40; // and how far towards and away from the viewer
  const w = TAU / DUCKS.lap;
  const phase = event.u(9) * TAU;
  const v = TAU / DUCKS.drift.period;
  const at = (tau) => ({
    x: A * Math.sin(w * tau + phase) + DUCKS.drift.x * Math.sin(v * tau + phase * 2),
    z: B * Math.sin(2 * (w * tau + phase) + 1.1) + DUCKS.drift.z * Math.sin(v * tau * 0.8 + phase),
  });
  const alpha = visible(s, DUCKS.span, DUCKS.fade, DUCKS.fade);
  const out = [];
  const place = (index, kind, lag) => {
    const tau = s - lag;
    const p = at(tau);
    const q = at(tau + 0.15);
    const r = at(tau - 0.15);
    if (kind === 'duckling') {
      // a duckling wanders about its place in the file: a little to each side, now behind and now ahead of the one before
      p.x += 30 * Math.sin(tau * 0.43 + index * 1.9);
      p.z += 14 * Math.sin(tau * 0.31 + index * 2.7);
    }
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

// ---- The dragonflies --------------------------------------------------------------------------------------------------------

/**
 * The dragonflies' visit (design units, seconds): one to three of them, a blue darner or a red skimmer, come in over the water
 * by a bank's reeds, hover and dart from spot to spot, now and then dip a tail in the water, and now and then perch on the top
 * of a reed with the wings spread flat, then fly off. `speed` is the speed of a dart (a real one is many times faster, and could
 * not be followed at 15 pictures a second), `beat` the beats of the wings a second (they are drawn as a fan, not one by one).
 */
export const DRAGONFLIES = Object.freeze({
  span: 90,
  fade: 2.5,
  speed: 120,
  beat: 4.6,
  reach: 110,
  turn: 0.9,
  exit: 4,
});

/** The body of a dragonfly in each of its stances (radians, and how far the tail is bent down, 0 to 1). */
const STANCE = Object.freeze({
  hover: { pitch: 0.4, curl: 0.2 },
  dip: { pitch: 0.6, curl: 0.55 },
  perch: { pitch: -0.05, curl: 0.05 },
  dart: { pitch: -0.25, curl: 0 },
});

/**
 * The dragonflies of one visit. Each flies its own path: a list of stops (a spot in the air, a dip over the water, a reed to
 * perch on) found from the event, and darts between them; at second `s` it is somewhere on that path. A dart eases out and in
 * (smooth), the nose comes down in the middle of it, and the head turns to the next spot before it goes; a perched one lets its
 * wings come to rest flat, and wakes them before it leaves. Every number is a function of the second.
 * @param {{u: (k: number) => number, seconds: number}} event
 * @param {number} width  the screen's width in design units
 * @param {{side: 'left'|'right', x: number, y: number}[]} perches  the tops of the reeds on this screen, in design units
 * @returns {object[]}  one frame for each: `species` is `blue` or `red`
 */
export function dragonfliesAt(event, width, perches = []) {
  const s = event.seconds;
  if (s < 0 || s >= DRAGONFLIES.span) return [];
  const side = sideOf(event);
  const mine = perches.filter((p) => p.side === side);
  const xs = mine.length ? mine.map((p) => p.x) : [bankPlace(side, 1280, width)];
  const a = Math.min(...xs) - DRAGONFLIES.reach;
  const b = Math.max(...xs) + 10;
  const scale = CM * bankScale(width) * SIZE.dragonfly;
  const count = 1 + Math.floor(event.u(1) * 3);
  const alpha = visible(s, DRAGONFLIES.span, DRAGONFLIES.fade, DRAGONFLIES.fade);
  const out = [];
  for (let i = 0; i < count; i++) {
    const u = (k) => event.u(100 + i * 60 + k);
    const species = u(0) < 0.6 ? 'blue' : 'red';
    const path = dragonflyPath(u, { a, b, mine, scale });
    const frame = dragonflyAt(path, s, u(1) * 6 + i * 1.7);
    out.push({
      kind: 'dragonfly',
      species,
      alpha,
      scale,
      salt: u(1) * 6,
      ...frame,
      lift: frame.h / scale,
    });
  }
  return out;
}

/**
 * The dragonfly of the near reeds (the owner, 2026-12-28): one, a blue darner or a red skimmer, close to the viewer, comes in from
 * the left over the water, hovers and darts about the cattails of the corner and perches on the tip of one, then goes. It is the
 * same flight as `dragonfliesAt` with the ground one line under the picture; `lo` and `hi` are the heights on the screen it flies
 * between. The animal is drawn over the near reeds (`animalView.js` in the foreground layer).
 */
export const NEARFLY = Object.freeze({ ground: 1060, lo: 790, hi: 880, speed: 240 });

/**
 * @param {{u: (k: number) => number, seconds: number}} event
 * @param {number} width  the screen's width in design units
 * @param {{x: number, y: number}[]} perches  the tips of the cattails of the near reeds, on this screen
 * @param {number} [lift]  how far the corner stands up from the bottom: its darts go up with it
 * @returns {object[]}  none or one frame (`kind: 'dragonfly'`)
 */
export function nearDragonflyAt(event, width, perches = [], lift = 0) {
  const s = event.seconds;
  if (s < 0 || s >= DRAGONFLIES.span || !perches.length) return [];
  const xs = perches.map((p) => p.x);
  const a = Math.min(...xs) - 150;
  const b = Math.min(width - 60, Math.max(...xs));
  const scale = CM * SIZE.nearfly;
  const u = (k) => event.u(300 + k);
  const species = u(0) < 0.6 ? 'blue' : 'red';
  const near = { ...NEARFLY, lo: NEARFLY.lo - lift, hi: NEARFLY.hi - lift };
  const path = dragonflyPath(u, { a, b, mine: perches, scale, near });
  const frame = dragonflyAt(path, s, u(1) * 6);
  return [
    {
      kind: 'dragonfly',
      species,
      alpha: visible(s, DRAGONFLIES.span, DRAGONFLIES.fade, DRAGONFLIES.fade),
      scale,
      salt: u(1) * 6,
      ...frame,
      mirror: 0, // it flies over the near reeds, not over the water: no reflection
      lift: frame.h / scale,
    },
  ];
}

/** The stops and darts of one dragonfly's visit: `[{kind: 'dart'|'hover'|'perch', t0, t1, ...}]`, from second 0 to the span. */
function dragonflyPath(u, { a, b, mine, scale, near }) {
  const { span, exit } = DRAGONFLIES;
  const speed = near?.speed ?? DRAGONFLIES.speed;
  // in the air at a height on the screen: over the water, `y` is the ground and `h` the height above it; in the near reeds the
  // ground is one line under the picture and the height is how far above it the spot is drawn
  const spot = (k, lo, hi) =>
    near
      ? { y: near.ground, h: near.ground - lerp(near.lo, near.hi, u(k + 1)) }
      : { y: WATERLINE + lo + u(k + 1) * hi, h: 14 + u(k + 2) * 52 };
  const water = (k, low) => ({
    x: lerp(a, b, u(k)),
    ...spot(k, 6, 30),
    ...(low ? { h: 6 * scale } : {}),
    ...(low ? STANCE.dip : STANCE.hover),
  });
  const far = (k) => ({
    x: a - 190 - u(k) * 60,
    ...spot(k, 10, 30),
    ...(near ? {} : { h: 25 + u(k + 2) * 30 }),
    ...STANCE.hover,
  });
  const dart = (t0, from, to) => {
    const dist = Math.hypot(to.x - from.x, to.y - from.y, to.h - from.h);
    return {
      kind: 'dart',
      t0,
      t1: t0 + Math.min(3.5, Math.max(0.5, dist / speed)),
      from,
      to,
      heading: Math.atan2((to.y - from.y) / DEPTH, to.x - from.x),
    };
  };
  const legs = [];
  let at = far(2);
  let t = 0;
  let k = 0;
  const first = at;
  for (; k < 30; k++) {
    const base = 10 + k * 7;
    const perch = mine.length > 0 && at.kind !== 'perch' && u(base) < 0.3;
    const dip = !near && !perch && u(base + 1) < 0.18;
    let next;
    if (perch) {
      const reed = mine[Math.floor(u(base + 2) * mine.length) % mine.length];
      const ground = near?.ground ?? WATERLINE;
      next = { x: reed.x, y: ground, h: ground - reed.y + 0.4 * scale, ...STANCE.perch };
    } else next = water(base + 3, dip);
    if (!perch && Math.hypot(next.x - at.x, next.y - at.y) < 30) {
      next = { ...next, x: next.x + (next.x < (a + b) / 2 ? 60 : -60) }; // a dart is never a hop
    }
    const go = dart(t, at, { ...next, kind: perch ? 'perch' : 'spot' });
    const stay = perch
      ? 6 + u(base + 6) * 8
      : dip
        ? 2.5 + u(base + 6) * 1.5
        : 1.2 + u(base + 6) * 3.2;
    if (go.t1 + stay > span - exit - 1) break;
    legs.push(go, {
      kind: perch ? 'perch' : 'hover',
      t0: go.t1,
      t1: go.t1 + stay,
      at: go.to,
    });
    t = go.t1 + stay;
    at = go.to;
  }
  // the last stop lasts to the start of the flight away; the flight away takes the rest
  const leave = dart(span - exit, at, far(5));
  if (legs.length) legs[legs.length - 1].t1 = span - exit;
  else legs.push({ kind: 'hover', t0: 0, t1: span - exit, at: first });
  legs.push({ ...leave, t1: span });
  // the way each stop faces: the dart it came by, then the dart it goes by (a perched one faces a little to the viewer)
  legs.forEach((leg, i) => {
    if (leg.kind === 'dart') return;
    const before = legs[i - 1]?.heading ?? 0;
    const after = legs[i + 1].heading;
    const face = u(i + 40) < 0.5 ? 0.6 + u(i + 41) * 0.5 : Math.PI - 0.6 - u(i + 41) * 0.5;
    leg.before = before;
    leg.face = leg.kind === 'perch' ? face : before;
    leg.after = after;
  });
  return legs;
}

/** Where a dragonfly is at second `s` of its path, and how it holds its body and wings. */
function dragonflyAt(legs, s, salt) {
  const { beat, turn } = DRAGONFLIES;
  const leg = legs.find((l) => s >= l.t0 && s < l.t1) ?? legs[legs.length - 1];
  const local = s - leg.t0;
  const length = leg.t1 - leg.t0;
  const wave = (rate, phase) => Math.sin(s * rate + salt + phase);
  const common = {
    seconds: s,
    water: 0,
    mirror: 1,
    beat: s * beat + salt,
    stroke: 1,
    look: 0.5 * wave(0.7, 1),
  };
  if (leg.kind === 'dart') {
    const p = smooth(clamp01(local / length));
    const mid = 4 * p * (1 - p);
    const { from, to } = leg;
    return {
      ...common,
      x: lerp(from.x, to.x, p),
      y: lerp(from.y, to.y, p),
      h: lerp(from.h, to.h, p),
      heading: leg.heading,
      pitch: lerp(lerp(from.pitch, to.pitch, p), STANCE.dart.pitch, mid),
      curl: lerp(lerp(from.curl, to.curl, p), STANCE.dart.curl, mid),
      bank: 0,
      blur: 1,
      settle: 0,
    };
  }
  const { at } = leg;
  const quiet = smooth(clamp01(local / 0.5)) * smooth(clamp01((length - local) / 0.5));
  const perched = leg.kind === 'perch';
  // a stop: turns to its own way over the first moments, and to the next dart's over the last
  const into = smooth(clamp01(local / turn));
  const out = smooth(clamp01((local - (length - turn)) / turn));
  const heading =
    leg.before + wrapPi(leg.face - leg.before) * into + wrapPi(leg.after - leg.face) * out;
  const settle = perched
    ? smooth(clamp01((local - 0.3) / 0.7)) * smooth(clamp01((length - local) / 0.7))
    : 0;
  return {
    ...common,
    x: at.x + (perched ? 0 : quiet * (3 * wave(0.8, 0) + 1.5 * wave(1.9, 2))),
    y: at.y,
    h: at.h + (perched ? 0 : quiet * 2 * wave(1.3, 4)),
    heading,
    pitch: at.pitch + (perched ? 0 : quiet * 0.05 * wave(1.1, 3)),
    curl: at.curl,
    bank: perched ? 0 : quiet * 0.08 * wave(0.6, 5),
    blur: 1 - settle,
    settle,
  };
}

// ---- The butterflies --------------------------------------------------------------------------------------------------------

/**
 * The butterflies' visit (design units, seconds): one to three, a monarch or a sulphur, flutter over the flowers of a bank,
 * wandering from spot to spot, and now and then land on an open flower to sip with the wings half open, or on the top of a tall
 * grass to rest with the wings shut or to bask with them spread, then flutter off over the water. `speed` is slow, a stroll of a
 * flutter; `beat` the beats of the wings a second (each is drawn, as it is slow enough for 15 pictures a second).
 */
export const BUTTERFLIES = Object.freeze({
  span: 100,
  fade: 2.5,
  speed: 34,
  beat: 4.2,
  turn: 0.9,
  exit: 5,
  land: 1.1,
});

/** What the thorax is above the feet of a butterfly standing on a spot, in cm of the monarch (the legs reach 0.5 cm down). */
const LEGS = 0.5;

/** The near ones: how fast they fly (units a second) and how much wider they range about the flowers than the far ones. */
export const NEARWINGS = Object.freeze({ speed: 75, reach: 2 });

/**
 * The butterflies of one visit. Each flies its own path, found from the event: a list of spots (a place to land: the top of an
 * open flower or of a tall grass; or a place in the air above the bank) and flights between them; at second `s` it is somewhere
 * on that path. A flight eases out and in, flutters up and down a little with each beat and weaves from side to side; the head
 * turns smoothly to the way it goes; on a flower the wings open and close slowly while the proboscis is down.
 * @param {{u: (k: number) => number, seconds: number}} event
 * @param {number} width  the screen's width in design units
 * @param {{side: 'left'|'right', x: number, y: number, flower: boolean}[]} spots  the tops of the flowers and tall grass
 * @returns {object[]}  one frame for each: `species` is `monarch` or `sulphur`; none where there is nothing to land on
 */
export function butterfliesAt(event, width, spots = []) {
  const side = sideOf(event);
  const mine = spots.filter((p) => p.side === side);
  const count = 1 + Math.floor(event.u(1) * 3);
  return flutter(event, mine, { count, scale: CM * bankScale(width) * SIZE.butterfly });
}

/**
 * The butterflies close to the viewer, over the flowers of the near corner: one or two, much larger, the same flight. They are
 * drawn over the corner (`animalView.js` in the foreground layer) and have no reflection.
 * @param {{u: (k: number) => number, seconds: number}} event
 * @param {{x: number, y: number, flower: boolean}[]} spots  the heads of the corner's open flowers, on this screen
 */
export function nearButterfliesAt(event, spots = []) {
  const count = 1 + Math.floor(event.u(1) * 2);
  const frames = flutter(event, spots, { count, scale: CM * SIZE.nearwings, ...NEARWINGS });
  return frames.map((frame) => ({ ...frame, mirror: 0 }));
}

function flutter(event, mine, { count, scale, speed = BUTTERFLIES.speed, reach = 1 }) {
  const s = event.seconds;
  if (s < 0 || s >= BUTTERFLIES.span || !mine.length) return [];
  const alpha = visible(s, BUTTERFLIES.span, BUTTERFLIES.fade, BUTTERFLIES.fade);
  const out = [];
  for (let i = 0; i < count; i++) {
    const u = (k) => event.u(200 + i * 70 + k);
    const species = u(0) < 0.55 ? 'monarch' : 'sulphur';
    const k = species === 'monarch' ? 1 : 0.62;
    const path = butterflyPath(u, { mine, feet: scale * k * LEGS, speed, reach });
    out.push({
      kind: 'butterfly',
      species,
      alpha,
      scale,
      salt: u(1) * 6,
      ...butterflyAt(path, s, u(1) * 6 + i * 2.3),
    });
  }
  return out;
}

/** The stops and flights of one butterfly: `[{kind: 'fly'|'stay', t0, t1, ...}]` from second 0 to the span. */
function butterflyPath(u, { mine, feet, speed, reach }) {
  const { span, exit } = BUTTERFLIES;
  const xs = mine.map((p) => p.x);
  const high = Math.min(...mine.map((p) => p.y));
  const air = (k) => {
    // a place in the air above the flowers: over one of them, up to a hand's breadth above its top
    const p = mine[Math.floor(u(k) * mine.length) % mine.length];
    const dx = (u(k + 1) - 0.5) * 70 * reach;
    return { x: p.x + dx, y: p.y - (8 + u(k + 2) * 40) * reach, spot: null };
  };
  const away = (k) => ({
    // far out over the water, where it came from and goes
    x: Math.min(...xs) - (160 + u(k) * 80) * reach,
    y: high - (20 + u(k + 1) * 60) * reach,
    spot: null,
  });
  const fly = (t0, from, to) => {
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    return {
      kind: 'fly',
      t0,
      t1: t0 + Math.min(9, Math.max(1.6, dist / speed)),
      from,
      to,
      heading: dist < 1 ? 0 : Math.atan2(0.35 * (to.y - from.y), to.x - from.x),
    };
  };
  const legs = [];
  let at = away(2);
  let t = 0;
  for (let k = 0; k < 24; k++) {
    const base = 10 + k * 6;
    const lands = u(base) < 0.45;
    let next;
    if (lands) {
      const p = mine[Math.floor(u(base + 1) * mine.length) % mine.length];
      next = { x: p.x, y: p.y - feet, spot: p };
    } else next = air(base + 2);
    const go = fly(t, at, next);
    const stay = lands ? (next.spot.flower ? 7 + u(base + 5) * 8 : 5 + u(base + 5) * 7) : 0;
    if (go.t1 + stay > span - exit - 2) break;
    legs.push(go);
    if (lands) {
      const side = u(base + 3);
      legs.push({
        kind: 'stay',
        t0: go.t1,
        t1: go.t1 + stay,
        at: next,
        mode: next.spot.flower ? 'sip' : u(base + 4) < 0.5 ? 'rest' : 'bask',
        face: side < 0.5 ? 0.5 + side * 1.2 : Math.PI - 0.5 - (side - 0.5) * 1.2,
      });
    }
    t = go.t1 + stay;
    at = next;
  }
  legs.push({ ...fly(t, at, away(7)), t1: span });
  return legs;
}

/** Where a butterfly is at second `s` of its path, and how it holds its wings. */
function butterflyAt(legs, s, salt) {
  const { beat, turn, land } = BUTTERFLIES;
  const i = Math.max(
    0,
    legs.findIndex((l) => s >= l.t0 && s < l.t1),
  );
  const leg = legs[i];
  const before = legs[i - 1];
  const local = s - leg.t0;
  const length = leg.t1 - leg.t0;
  const turnTo = (from, to, k) => from + wrapPi(to - from) * smooth(clamp01(k));
  const wave = (rate, phase) => Math.sin(s * rate + salt + phase);
  const phase = s * beat + salt;
  // how hard it beats: nearly always, with a glide now and then
  const stroke = 0.15 + 0.85 * smooth(clamp01(0.5 + 1.3 * wave(0.45, 2)));
  const common = { seconds: s, beat: phase, look: 0.5 * wave(0.6, 1), curl: 0.1, lift: 0 };
  if (leg.kind === 'fly') {
    // after a stay it leaves the way it was facing; after a flight it turns from that one's heading
    const came = before?.kind === 'fly' ? before.heading : leg.heading;
    const p = smooth(clamp01(local / length));
    const toSpot = leg.to.spot !== null;
    // the wings come out of rest in the first moments of a flight from a spot, and slow as it lands
    const open = leg.from.spot !== null ? smooth(clamp01(local / land)) : 1;
    const shut = toSpot ? smooth(clamp01((length - local) / land)) : 1;
    const flutter = clamp01(Math.min(local / 0.6, (length - local) / 0.6));
    return {
      ...common,
      mean: 0.3,
      x: lerp(leg.from.x, leg.to.x, p) + flutter * 5 * wave(1.9, 0),
      y:
        lerp(leg.from.y, leg.to.y, p) +
        flutter * (-4 * Math.sin(phase + 0.9) + 7 * wave(1.3, 3) + 4 * wave(2.9, 1)),
      heading: turnTo(came, leg.heading, local / turn),
      pitch: 0.22 * Math.cos(phase) * flutter * shut,
      bank: 0.16 * wave(1.1, 0) * flutter,
      stroke: stroke * open * shut,
      fold: 0,
      feed: 0,
    };
  }
  const { at, mode } = leg;
  const ease = Math.min(smooth(clamp01(local / land)), smooth(clamp01((length - local) / land)));
  // facing: from the way it came to its own way over the first moments, to the way it leaves over the last
  const heading = turnTo(
    turnTo(before.heading, leg.face, local / turn),
    legs[i + 1].heading,
    (local - (length - turn)) / turn,
  );
  const sip = mode === 'sip';
  return {
    ...common,
    mean: mode === 'bask' ? lerp(0.3, 0.38, ease) : 0.3,
    x: at.x,
    y: at.y,
    heading,
    pitch: 0,
    bank: 0,
    stroke: 0, // the wings are still: in a V, shut, or opening and closing slowly
    // sipping: the wings open and close slowly while it drinks, the proboscis down
    fold: mode === 'rest' ? ease : sip ? ease * (0.5 + 0.38 * wave(0.55, 0)) : 0,
    feed: sip
      ? smooth(clamp01((local - 0.6) / 0.8)) * smooth(clamp01((length - local - 0.6) / 0.8))
      : 0,
  };
}

// ---- The geese ----------------------------------------------------------------------------------------------------------------

/**
 * The geese's visit (seconds, design units, centimetres): a flock in a V crosses the sky high and far, or (one flock in three)
 * comes down on the water, floats there looking round, and flies off. They are drawn a good deal slower than real geese fly
 * (`speed` units a second) so that the beat of the wings can be followed.
 */
export const GEESE = Object.freeze({
  span: 342,
  cross: 100, // the span of a flock that only crosses (about 50 to 65 s on the widest screens)
  lands: 1 / 3,
  speed: 52,
  wing: 1.9,
  sky: 0.34, // units a centimetre of a goose high in the sky: a wingspan of 58 units, a body of 34
  high: 2100, // cm above the water when it starts to come down
  gap: 230, // cm between the pairs of the V, along the way it flies
  fan: 85, // and across it (on the screen)
  come: 20, // seconds from the start of the glide to the touch-down of the leader
  off: 300, // when the leader starts to run for the take-off (a flock that lands floats for about five minutes)
  run: 3.2,
  rise: 16,
  fade: 4,
  tilt: -0.3,
});

/** `sides` of the V: 0 is the leader, then one goose in the left arm and one in the right, pair by pair. */
const veeOf = (k) => ({ pair: Math.ceil(k / 2), side: k % 2 ? -1 : 1 });

/**
 * The geese: five to nine cross the sky in a V, or three to five come down on the water, glide in with the wings cupped and the
 * feet forward, splash into a skid, float in a loose group (turning, looking up now and then), and one after another run along the
 * water and climb away. Each goose beats a little behind the one in front of it.
 * @param {{u: (k: number) => number, seconds: number}} event
 * @param {number} width  the screen's width in design units
 * @returns {object[]}  one frame for each goose (`kind: 'goose'`, `goosePose`'s numbers, and its place)
 */
export function geeseAt(event, width) {
  const s = event.seconds;
  if (s < 0 || s >= GEESE.span) return [];
  const lands = event.u(2) < GEESE.lands;
  const dir = event.u(1) < 0.5 ? -1 : 1; // which way it goes: -1 to the left
  const face = dir > 0 ? 0 : Math.PI;
  const bs = bankScale(width);
  const sky = GEESE.sky * bs;
  const n = lands ? 3 + Math.floor(event.u(3) * 3) : 5 + Math.floor(event.u(3) * 5);
  const back = veeOf(n - 1).pair * GEESE.gap * sky; // how far the last of the V is behind the leader
  const x0 = dir > 0 ? -back - 220 : width + back + 220;
  const out = [];

  if (!lands) {
    const reach = width + back + 440;
    if (s >= reach / GEESE.speed) return [];
    const y0 = 150 + event.u(5) * 150;
    const drift = (event.u(6) - 0.5) * 70;
    const leader = x0 + dir * GEESE.speed * s;
    for (let k = 0; k < n; k++) {
      const { pair, side } = veeOf(k);
      const wave = Math.sin(s * 0.45 + k * 1.3 + event.u(7) * 6);
      out.push({
        kind: 'goose',
        seconds: s,
        salt: k * 1.9 + event.u(7) * 4,
        x: leader - dir * pair * GEESE.gap * sky,
        y:
          y0 +
          36 * sky +
          side * pair * GEESE.fan * sky +
          drift * (s / (reach / GEESE.speed)) +
          2.5 * wave,
        scale: sky,
        alpha: 1,
        heading: face + 0.06 * wave,
        tilt: GEESE.tilt,
        open: 1,
        neck: 1,
        beat: s * GEESE.wing - 0.07 * pair + k * 0.013,
        stroke: 1,
        pitch: 0.05 * wave,
        bank: 0.05 * wave,
      });
    }
    return out;
  }

  // ---- the flock that lands
  const cx = width / 2 + (event.u(5) - 0.5) * width * 0.5; // anywhere in the middle half of the lake
  const cy = WATERLINE + 95 + event.u(6) * 50;
  const to = groundOf(cx, cy, width, SIZE.goose);
  const away = event.u(4) < 0.5 ? -1 : 1;
  const faceAway = away > 0 ? 0 : Math.PI;
  const offBase = GEESE.off + event.u(8) * 10;
  const lap = 120 + event.u(9) * 40;
  const w = TAU / lap;
  for (let k = 0; k < n; k++) {
    const { pair, side } = veeOf(k);
    const salt = k * 1.9 + event.u(7) * 4;
    const spot = to(
      (k - (n - 1) / 2) * 135 + (event.u(20 + k) - 0.5) * 50,
      ((k % 2) * 2 - 1) * 45 + (event.u(30 + k) - 0.5) * 30,
    );
    const lag = 0.55 * k; // the leader first
    const touch = GEESE.come + lag;
    const since = s - touch;
    const off = offBase + 1.1 * k;
    const phase = event.u(40 + k) * TAU;
    const Q = (t) => ({
      x: (140 + 30 * Math.sin(phase)) * Math.sin(w * t + phase),
      z: (40 + 12 * Math.cos(phase)) * Math.sin(2 * (w * t + phase) + 1.1), // the same figure of eight for every phase: it never stops
    });
    const stop = touch + 2.6;
    const q0 = Q(stop);
    const frame = (over) => ({
      kind: 'goose',
      seconds: s,
      salt,
      alpha: smooth(clamp01(s / 1.2)),
      tilt: 0.2,
      heading: face,
      water: 0,
      mirror: 1,
      open: 0,
      neck: 0.3,
      float: 0,
      lift: 0,
      stroke: 1,
      paddle: 1,
      ...over,
    });

    if (since < 0) {
      // the glide in: down out of the distance in a V, slowing, wings cupped and feet forward at the end
      const u = clamp01((s - lag) / GEESE.come);
      const e = 1 - (1 - u) ** 1.6;
      const start = {
        x: x0 - dir * pair * GEESE.gap * sky,
        y: cy + side * pair * GEESE.fan * sky * 0.6,
      };
      const scale = lerp(sky, spot.scale, smooth(u));
      const h = GEESE.high * (1 - u) ** 1.9;
      const flare = smooth(clamp01((u - 0.78) / 0.22));
      const wave = Math.sin(s * 0.45 + k * 1.3);
      out.push(
        frame({
          x: lerp(start.x, spot.x, e),
          y: lerp(start.y, spot.y, e),
          scale,
          alpha: 1,
          tilt: lerp(0.2, GEESE.tilt, clamp01(h / 900)),
          heading: face + 0.05 * wave * (1 - flare),
          open: 1,
          neck: lerp(1, 0.55, flare),
          beat: s * GEESE.wing - 0.07 * pair + k * 0.013,
          stroke: lerp(1, 0.45, flare),
          cup: flare,
          dangle: smooth(clamp01((u - 0.72) / 0.22)),
          pitch: lerp(-0.1, 0.42, flare),
          bank: 0.05 * wave * (1 - flare),
          lift: h,
          mirror: clamp01(1 - h / 500),
        }),
      );
      continue;
    }

    // after the touch-down: a skid, then a slow wander of its own, then the run and the climb
    const sf = Math.min(s, off); // where it is on the water is fixed from the take-off on
    const skid = 140 * (1 - (1 - clamp01(since / 2.6)) ** 2);
    const b = smooth(clamp01((sf - stop) / 3));
    const q = Q(sf);
    // the way it swims, from a long look ahead and behind: the turn at the end of the figure of eight is not a snap
    const swimAt = (t) => Math.atan2(Q(t + 0.8).z - Q(t - 0.8).z, Q(t + 0.8).x - Q(t - 0.8).x);
    const first = swimAt(stop);
    // from the way it came in to the way it swims, the short way round from the first (a turn that crosses half a circle is
    // not wrapped in the middle of the blend)
    let heading = face + (wrapPi(first - face) + wrapPi(swimAt(sf) - first)) * b;
    const unitsPerCm = spot.scale;
    let x = spot.x + dir * skid * unitsPerCm + (q.x - q0.x) * b * unitsPerCm;
    const y = spot.y + (q.z - q0.z) * b * unitsPerCm * DEPTH;
    const into = sf - (off - 1.8);
    heading += wrapPi(faceAway - heading) * smooth(clamp01(into / 2.3));
    const alert =
      s > off - 4
        ? smooth(clamp01((s - (off - 4)) / 1.5))
        : smooth(clamp01((Math.sin(0.21 * s + 3 * k) - 0.78) * 5)) * 0.9;
    const base = {
      x,
      y,
      scale: spot.scale,
      heading,
      look: Math.sin(s * 0.37 + k * 2.3) * 0.5,
      neck: 0.25 + 0.15 * Math.sin(s * 0.17 + k),
      alert,
      float: 30 * smooth(clamp01(since / 0.7)),
      open: 1 - smooth(clamp01((since - 0.6) / 1.4)),
      beat: s * GEESE.wing,
      stroke: 0.5,
      cup: 1 - smooth(clamp01(since / 0.8)),
      dangle: 1 - smooth(clamp01(since / 0.9)),
      pitch: 0.3 * (1 - smooth(clamp01(since / 0.9))),
    };
    if (s < off) {
      out.push(frame(base));
      continue;
    }
    // the run along the water, wings beating, then the climb out across the lake, up and smaller
    const t = s - off;
    const run = GEESE.run;
    const ran = Math.min(t, run);
    x += (away * 0.5 * GEESE.speed * (ran * ran)) / run;
    const climb = clamp01((t - run) / GEESE.rise);
    if (t > run) x += away * GEESE.speed * (t - run);
    const h = 1700 * smooth(climb) ** 1.3;
    out.push(
      frame({
        ...base,
        x,
        scale: lerp(spot.scale, sky * 1.05, smooth(climb)),
        tilt: lerp(0.2, GEESE.tilt, clamp01(h / 900)),
        // gone by the end of the visit: on a wide screen the climb does not reach the edge
        alpha: smooth(clamp01((GEESE.span - s) / GEESE.fade)),
        open: smooth(clamp01(t / 0.5)),
        beat: s * GEESE.wing * 1.15,
        stroke: 1,
        cup: 0,
        dangle: 1 - smooth(clamp01(t / 1.4)),
        float: 30 * (1 - smooth(clamp01(t / 1.4))),
        neck: lerp(base.neck, 1, smooth(clamp01(t / run))),
        alert: alert * (1 - smooth(clamp01(t / 0.8))),
        pitch: 0.3 * smooth(clamp01(t / run)) * (1 - smooth(climb)),
        lift: h,
        mirror: clamp01(1 - h / 500),
      }),
    );
  }
  return out;
}
