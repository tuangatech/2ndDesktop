// What moves on the lake (DESIGN.md 4.3, step 3): the clouds, the fog, the wind in the trees and the grass, the rain and the
// snow, the rings on the water, the glints of the sun, the fish that jumps, the flock that crosses, the petals and the leaves
// that fall, the fireflies. Pure: the clock (seconds or ms), the world and a seed go in, plain numbers come out, and the views
// (`skyView.js`, `fallView.js`, `waterLife.js`) only put sprites where these say. Nothing is added up from frame to frame, so
// a pause, a gap or a jump of the clock makes no difference (the farm house's rule R1), and every number is a function of its
// arguments that a test can pin.
import { clamp01, lerp, smooth, unit } from '../../../shared/math.js';
import { KIND, fallAt, fallFrom } from '../../../shared/falling.js';
import { inTheAir } from './gusts.js';
import { blend, cloudStrengths, fallingAt, fogAt } from '../../../shared/sky.js';
import { visitorsAt } from '../../../shared/events.js';
import { DESIGN, FAR_SHORE, bankPlace, bankScale } from '../layout.js';
import { leapAt, riseAt } from '../animal3d/fish.js';
import { FLURRY_VISITOR, flurryWeight } from './flurry.js';
import { ANIMAL_VISITORS, CM, SIZE, animalWeight } from './animals.js';
import { METEOR_VISITOR, meteorWeight } from './meteor.js';

/** The seed of everything here (the hashes of the pieces are told apart by their kinds and salts). */
export const SEED = 5210;

const mod = (v, m) => ((v % m) + m) % m;

// ---- The visitors (the events of the clock) ----------------------------------------------------------------------------

/**
 * The kinds of visitor, with the windows of DESIGN.md 4.3 (seconds). A fish jumps in about one window of 45 s in four, a flock
 * crosses in about one of 180 s in three; the animals of step 4 come after them (`game/animals.js`), then the shooting star
 * (`game/meteor.js`) and the snow flurry (`game/flurry.js`). Each takes a place or two (the bank, the water, the sky): where two
 * of the same place would overlap the rarer kind wins, and two of different places go on together (the owner, 2026-12-27).
 */
export const VISITORS = Object.freeze([
  { name: 'fish', period: 45, chance: 0.25, span: 4.6, salt: 71, places: ['water'] },
  { name: 'flock', period: 180, chance: 1 / 3, span: 70, salt: 72, places: ['sky'] },
  ...ANIMAL_VISITORS,
  METEOR_VISITOR,
  FLURRY_VISITOR,
]);

/** The setting "Animals" (DEC-234): how many times as often the living visitors come. */
export const ANIMAL_ODDS = Object.freeze({ calm: 1, lively: 3.5 });

/** The odds of the setting's value; lively, the default, for anything but `calm`. */
export const oddsOf = (value) => (value === 'calm' ? ANIMAL_ODDS.calm : ANIMAL_ODDS.lively);

/** The visitors the setting is about: not the shooting star, not the snow flurry. */
const LIVING = new Set(['fish', 'flock', ...ANIMAL_VISITORS.map((v) => v.name)]);

/**
 * How much a window of a kind is wanted by the world it starts in (a weight for the chance, `shared/events.js`): more fish
 * at dawn and dusk, none with snow lying or ice on the shore, no flock at night or in the heavy rain, nothing with reduced motion.
 * @param {string} name
 * @param {{weather: object, snowCover: number}} snapshot
 * @param {{night: number, golden: number}} tod
 * @param {boolean} reduced
 * @param {number} days  the day of the year (`daysOf`), for the animals of the warm months
 * @param {number} [odds]  what the setting "Animals" multiplies the living visitors by (`ANIMAL_ODDS`)
 */
export function weightOf(name, snapshot, tod, reduced = false, days = 0, odds = 1) {
  if (reduced) return 0;
  const wanted = worldWeight(name, snapshot, tod, days);
  return LIVING.has(name) ? wanted * odds : wanted;
}

/**
 * The weight each window of a visitor had when it was first asked for, kept so that a change of the weather or the hour does
 * not remove a visit halfway (`shared/events.js`). The oldest is dropped beyond `cap`, which has to be far more than the
 * windows that open while the longest one lasts (a flock of geese, half an hour: well over a hundred).
 * @param {(name: string) => number} weigh  the weight by the world as it is now
 * @returns {((name: string, window: number) => number) & {clear: () => void}}
 */
export function keptWeights(weigh, cap = 512) {
  const kept = new Map();
  const weightFor = (name, window) => {
    const key = `${name}:${window}`;
    if (!kept.has(key)) {
      if (kept.size >= cap) kept.delete(kept.keys().next().value);
      kept.set(key, weigh(name));
    }
    return kept.get(key);
  };
  weightFor.clear = () => kept.clear();
  return weightFor;
}

/** The weight from the world alone, before the setting. */
function worldWeight(name, snapshot, tod, days) {
  const { weather } = snapshot;
  if (name === 'fish')
    return snapshot.snowCover > 0.3 ? 0 : (1 + 1.4 * tod.golden) * (1 - 0.5 * tod.night);
  if (name === 'flock') {
    const flying = weather.precipitation < 0.4 && weather.storminess < 0.5;
    return flying ? clamp01(1 - tod.night * 4) : 0;
  }
  if (name === 'meteor') return meteorWeight(snapshot, tod);
  if (name === 'flurry') return flurryWeight(snapshot, tod, days);
  return animalWeight(name, snapshot, tod, days);
}

/** The visitors going on now: `{fish, flock}`, each an event (`shared/events.js`) or null. */
export const visitorsNow = (ms, weightFor) => visitorsAt(ms, SEED, VISITORS, weightFor);

/** How far down the water a point is, 0 at the far shore and 1 at the bottom of the screen. */
export const depthOf = (y) => clamp01((y - FAR_SHORE) / (DESIGN.height - FAR_SHORE));

/** A ring on the water: its centre, how far it has spread (`age` 0 to 1) and the size of the ring in its place. */
export const ringAt = (x, y, age, k = 1) => ({ x, y, age, size: (0.35 + 0.65 * depthOf(y)) * k });

/** How long the fish is in the air, in seconds, and how long a fish that rises to a fly takes to come up and go down. */
export const JUMP = 1.2;
export const RISE = 2.4;

/** How far from either edge of the screen a fish's leap is, at least (units). */
export const FISH_MARGIN = 140;

/**
 * The fish that jumps (or, one time in three, only rises to a fly) and the rings it leaves. A 3D fish (`animal3d/fish.js`,
 * the cast sheet J1 and J2): a bass or a trout, by the window's hash. A leap takes `JUMP` seconds along an arc that ends a little
 * to one side of where it began, with a small ring where it went up and three rings where it falls; a rise stays about where it
 * was, leaves a ring where the snout broke the surface and a smaller one after it. The fish stands at the water line of its place
 * (the scene draws only the part above the water and its reflection); its size follows the depth of the place.
 * @param {{u: (k: number) => number, seconds: number}} event
 * @param {number} width  the screen's width in design units
 * @returns {{fish: object|null, rings: object[]}}  `fish` is the frame of `fishPose` and its place (`kind`, `x`, `y`, `scale`, ...)
 */
export function fishAt(event, width) {
  const x = FISH_MARGIN + event.u(0) * (width - 2 * FISH_MARGIN); // anywhere on the open water of the lake
  const y = FAR_SHORE + 50 + event.u(1) * 230;
  const flip = event.u(2) < 0.5;
  const rises = event.u(3) < 0.33;
  const kind = event.u(4) < 0.5 ? 'bass' : 'trout';
  return fishLeap({ x, y, flip, rises, kind, seconds: event.seconds, width });
}

/**
 * The same leap (or rise) at a place and a moment that are given: `fishAt` takes them from its window, the skipping pebble
 * from where it sank (`game/pebble.js`).
 * @returns {{fish: object|null, rings: object[]}}
 */
export function fishLeap({ x, y, flip, rises, kind, seconds: s, width }) {
  const dir = flip ? -1 : 1;
  const scale = CM * bankScale(width) * SIZE.fish * (0.55 + depthOf(y) * 0.95);
  const reach = (rises ? 14 : 40) * scale; // how far along the water it goes, in design units
  const length = rises ? RISE : JUMP;
  let fish = null;
  if (s >= 0 && s < length) {
    const p = s / length;
    const a = rises ? riseAt(p) : leapAt(p, kind, 40, 38);
    fish = {
      kind,
      x: x + dir * (rises ? a.dx - 7 : a.dx) * scale,
      y,
      scale,
      heading: flip ? Math.PI : 0,
      tilt: 0.2,
      lift: a.lift,
      ...a.frame,
      water: 0,
      mirror: 1,
    };
  }
  const rings = [];
  const spread = (from, span, k, at) => {
    const age = (s - from) / span;
    if (age > 0 && age < 1) rings.push(ringAt(at, y, age, k));
  };
  if (rises) {
    spread(RISE * 0.22, 2.3, 0.5, x + dir * (riseAt(0.3).dx - 7) * scale);
    spread(RISE * 0.5, 2, 0.32, x + dir * (riseAt(0.5).dx - 7) * scale);
  } else {
    spread(0, 1.4, 0.45, x - dir * reach * 0.5);
    for (let i = 0; i < 3; i++) spread(JUMP + i * 0.3, 2.3, 1, x + dir * reach * 0.5);
  }
  return { fish, rings };
}

/**
 * The flock that crosses: five to nine birds in a loose V, flying the width of the screen in the event's seconds.
 * @param {{u: (k: number) => number, x: number, seconds: number}} event
 * @param {number} width
 * @returns {{x: number, y: number, wing: number, size: number, dir: number}[]}  `wing` 0 (raised) to 1 (lowered)
 */
export function flockAt(event, width) {
  const dir = event.u(0) < 0.5 ? 1 : -1;
  const count = 5 + Math.floor(event.u(1) * 5);
  const y0 = 90 + event.u(2) * 130;
  const lead = lerp(-140, width + 140, dir > 0 ? event.x : 1 - event.x);
  return Array.from({ length: count }, (_, k) => {
    const row = Math.ceil(k / 2);
    const side = k % 2 ? -1 : 1;
    return {
      x: lead - dir * row * 30 + (unit(SEED, event.window, k, 81) - 0.5) * 8,
      y: y0 + side * row * 11 + Math.sin(event.seconds * 0.9 + k * 1.7) * 4,
      // the wings beat nearly together, each bird a little behind the one in front of it, with a small jitter of its own
      wing:
        0.5 +
        0.5 *
          Math.sin(event.seconds * 7.5 + row * 0.3 + (unit(SEED, event.window, k, 83) - 0.5) * 0.5),
      size: 0.85 + unit(SEED, event.window, k, 82) * 0.3,
      dir,
    };
  });
}

// ---- Rain on the water, the glints --------------------------------------------------------------------------------------

/** How many rings of rain the water can have at most. */
export const RING_CAP = 56;

/**
 * The rings the rain makes: each drop's ring opens, spreads and fades in about a second, then another opens elsewhere.
 * @param {number} t  seconds on the clock
 * @param {number} count  how many (`rainRingsFor`)
 * @param {number} width
 */
export function rainRings(t, count, width) {
  const rings = [];
  for (let i = 0; i < count; i++) {
    const life = 0.9 + unit(SEED, i, 91) * 0.9;
    const v = t / life + unit(SEED, i, 92) * 9;
    const cycle = Math.floor(v);
    const age = v - cycle;
    const x = unit(SEED, i, cycle, 93) * width;
    const y = FAR_SHORE + 14 + (DESIGN.height - FAR_SHORE - 30) * unit(SEED, i, cycle, 94) ** 1.6;
    rings.push(ringAt(x, y, age));
  }
  return rings;
}

/** How many rings of rain, from the rain that falls (snow makes none). */
export const rainRingsFor = (weather) =>
  Math.round(RING_CAP * clamp01(weather.precipitation * (1 - (weather.snowShare ?? 0))) ** 0.8);

/** How many glints the water can have at most. */
export const GLINT_CAP = 64;

/**
 * One glint of the sun (or the moon) on the water: the glints stand in a column under the body that widens toward the viewer
 * (a sun path, most of them in its middle), each flickering at a rate of its own. A low sun (`low`, 0 to 1, the golden hour)
 * makes a narrower, longer path of wider dashes.
 * @param {number} i
 * @param {number} t  seconds
 * @param {number} bodyX  where the body is, in screen units
 * @param {boolean} still  reduced motion: they stand still, dimmer
 * @param {number} [low]  how low the sun is, 0 to 1
 */
export function glintAt(i, t, bodyX, still = false, low = 0) {
  const y = FAR_SHORE + 10 + unit(SEED, i, 101) ** 1.15 * 362;
  const depth = depthOf(y);
  const wide = (16 + 134 * depth) * (1 - 0.3 * low);
  const raw = (unit(SEED, i, 102) - 0.5) * 2;
  const side = Math.sign(raw) * Math.abs(raw) ** 1.4; // more of them in the middle of the path
  const flick = still
    ? 0.45
    : Math.sin(t * (1.1 + unit(SEED, i, 103) * 1.6) + unit(SEED, i, 104) * 40);
  return {
    x: bodyX + side * wide + (still ? 0 : Math.sin(t * 0.9 + i) * 2.5),
    y,
    width: (0.5 + 0.9 * depth * (0.5 + unit(SEED, i, 105))) * (1 + 0.7 * low),
    alpha: still
      ? 0.35 * (1 - Math.abs(side))
      : Math.max(0, flick) ** 3 * (1 - Math.abs(side) * 0.7),
  };
}

// ---- The drift of what floats ------------------------------------------------------------------------------------------------------

/**
 * How far a floe or a floating leaf has drifted from where it lies, at a time: a slow wander along the shore, a small bob on the
 * water and, for a leaf, a slow turn. Every number is bounded and a function of the clock (a pause, a gap or a jump makes no
 * difference); the wind makes the wander wider, it never adds up. Nothing for reduced motion.
 * @param {'leaf'|'floe'} kind
 * @param {number} i  the thing's number
 * @param {number} t  seconds
 * @param {number} wind  0 to 1
 * @param {boolean} [reduced]
 * @returns {{dx: number, dy: number, turn: number}}  design units, and radians
 */
export function driftAt(kind, i, t, wind, reduced = false) {
  if (reduced) return { dx: 0, dy: 0, turn: 0 };
  const leaf = kind === 'leaf';
  const salt = leaf ? 121 : 122;
  const wander = (leaf ? 16 : 9) * (1 + wind);
  const period = (leaf ? 55 : 80) + unit(SEED, i, salt, 1) * (leaf ? 55 : 80);
  const phase = unit(SEED, i, salt, 2) * Math.PI * 2;
  const bob = leaf ? 1.4 : 0.4;
  const bobRate = 0.7 + unit(SEED, i, salt, 3) * 0.5;
  return {
    dx: Math.sin((t * Math.PI * 2) / period + phase) * wander,
    dy:
      Math.sin(t * bobRate + phase * 3) * bob +
      Math.sin((t * Math.PI * 2) / (period * 1.7) + phase) * wander * 0.08,
    turn: leaf ? Math.sin((t * Math.PI * 2) / (period * 0.6) + phase * 2) * 0.5 : 0,
  };
}

// ---- The wind ----------------------------------------------------------------------------------------------------------------

/**
 * How far a tree (or a tuft) leans at a time, as a shear in radians: a slow sway of its own, stronger with the wind, with a
 * gust now and then. Nothing for reduced motion.
 * @param {number} t  seconds
 * @param {number} i  the thing's number (its phase)
 * @param {number} wind  0 to 1
 * @param {boolean} [reduced]
 */
export function swayAt(t, i, wind, reduced = false) {
  if (reduced) return 0;
  const slow = Math.sin(t * 0.55 + i * 1.7) + 0.5 * Math.sin(t * 1.3 + i * 2.9);
  const gust = 0.6 + 0.4 * Math.sin(t * 0.21 + i * 0.3);
  return slow * (0.0035 + 0.013 * wind) * gust;
}

/** The ripple of the water: how much the rows slide and how fast, from the wind (`game/water.js`). */
export function rippleOf(weather, reduced = false) {
  return reduced ? { amp: 0.8, rate: 0.35 } : { amp: 2.6 + 2.4 * weather.wind, rate: 1 };
}

// ---- Clouds, fog and mist -----------------------------------------------------------------------------------------------

/** The pictures a cloud comes in (`art/weather.js` `cloudPicture`): two cumulus, a puff, a stratus, a cirrus, a great cumulus. */
export const CLOUD_KINDS = 6;

/**
 * Which picture each of the nine clouds is, in the order they come in as the cover grows: a clear day has a wisp of cirrus and
 * a puff, a fair one adds cumulus, an overcast one a low stratus too.
 */
const CLOUD_PICTURE = [4, 2, 0, 1, 3, 5, 4, 2, 0];
/** How high (design y), and how large, a kind of cloud stands: the cirrus high and wide, the stratus low over the ridge. */
const CLOUD_BAND = {
  0: { y: [60, 230], scale: [0.8, 1.5] },
  1: { y: [60, 230], scale: [0.8, 1.5] },
  2: { y: [130, 270], scale: [0.7, 1.2] },
  3: { y: [250, 335], scale: [1, 1.6] },
  4: { y: [45, 150], scale: [0.9, 1.5] },
  5: { y: [50, 200], scale: [0.7, 1.2] },
};

/**
 * Where each of the nine clouds is: they come in as the cover grows (`cloudStrengths`), drift with the clock and lean on the
 * wind as an offset (never a speed times the clock: the wind changes, the clouds must not jump).
 * @param {{cloud: number, wind: number}} weather
 * @param {number} t  seconds
 * @param {number} width  the screen's width in design units
 * @param {boolean} [reduced]  a third of the speed
 * @returns {{x: number, y: number, scale: number, alpha: number, kind: number}[]}  alpha 0 for a cloud that is not there
 */
export function cloudsAt(weather, t, width, reduced = false) {
  const strengths = cloudStrengths(weather);
  const span = width + 800;
  return strengths.map((s, i) => {
    const kind = CLOUD_PICTURE[i];
    const band = CLOUD_BAND[kind];
    const high = unit(SEED, i, 52);
    // a low or a small cloud is far: it drifts slower
    const speed =
      (3 + unit(SEED, i, 54) * 6) *
      (kind === 3 ? 0.6 : kind === 4 ? 0.8 : 1) *
      (reduced ? 0.33 : 1);
    return {
      x: mod(unit(SEED, i, 53) * span + speed * t + weather.wind * 150, span) - 400,
      y: lerp(band.y[0], band.y[1], high),
      scale: lerp(band.scale[0], band.scale[1], unit(SEED, i, 51)),
      alpha: s > 0.02 ? Math.min(1, s * 0.95) : 0,
      kind,
    };
  });
}

/**
 * The colour of the light on what hangs in the air: warm at the golden hour, dark at night (the falling things use this one:
 * white snow stays white in a snowfall).
 * @param {{night: number, golden: number}} tod
 */
export function lightTint(tod) {
  return blend(
    blend('#ffffff', '#ffd9b0', tod.golden * 0.55 * (1 - tod.night)),
    '#3d4863',
    tod.night * 0.82,
  );
}

/**
 * The colour of the clouds and the fog in this light: white by day, grey in rain and heavy cloud, warm at the golden hour,
 * dark at night.
 * @param {{night: number, golden: number}} tod
 * @param {{cloud: number, precipitation: number, storminess: number}} weather
 */
export function hazeTint(tod, weather) {
  const grey = Math.min(
    1,
    weather.precipitation * 0.8 + weather.storminess * 0.4 + weather.cloud * 0.25,
  );
  let colour = blend('#ffffff', '#8f989e', grey);
  colour = blend(colour, '#ffbf9c', tod.golden * 0.8 * (1 - tod.night)); // a cloud at sunset is lit pink and orange
  return blend(colour, '#3d4863', tod.night * 0.82);
}

/**
 * The fog of the weather (a cap on the mountains, a bank over the forest, a low bank on the water) and the morning mist.
 * @param {object} snapshot
 * @param {number} grow  the land's growing season, 0 to 1 (`landLookAt`): no morning mist in the cold of winter
 * @returns {{cap: number, mid: number, low: number}}
 */
export function mistAt(snapshot, grow) {
  const fog = fogAt(snapshot.weather);
  const { sunrise } = snapshot.daylight;
  let dawn = 0;
  if (sunrise !== null && sunrise !== undefined && !snapshot.daylight.polar) {
    const h = (snapshot.ms - sunrise) / 3_600_000; // hours since sunrise
    dawn = smooth((h + 0.7) / 0.9) * (1 - smooth((h - 0.6) / 1.9));
  }
  const morning = dawn * grow * (1 - clamp01(snapshot.weather.precipitation * 2));
  return {
    cap: fog.cap,
    mid: clamp01(Math.max(fog.mid, morning * 0.55)),
    low: clamp01(Math.max(fog.low, morning * 0.85)),
  };
}

// ---- What falls ----------------------------------------------------------------------------------------------------------------

/**
 * How many of each falling thing the weather and the season ask for (`shared/sky.js` `fallingAt`).
 * @param {{weather: object, snowCover: number}} snapshot
 * @param {{turn: number, leaf: number}} land  `landLookAt`
 * @param {number} petals  the dogwood's blossom, 0 to 1
 */
export const fallingOf = (snapshot, land, petals) =>
  fallingAt(snapshot.weather, land, snapshot.snowCover, petals);

/** The most of each in the air (rain and snow: `fallingAt`'s caps; leaves and petals: a gust and the single one, `gusts.js`). */
export const POOL = Object.freeze({ rain: 420, snow: 360, leaves: 12, petals: 15 });

/**
 * Where one rain drop or flake is, in screen units, from its number and the clock (`shared/falling.js`).
 * @param {number} kind  `KIND.rain` or `KIND.snow`
 * @param {number} i
 * @param {number} t
 * @param {number} wind
 * @param {number} width  the screen's width in units
 * @param {number} top  the units the screen shows above the design
 */
export function skyFallAt(kind, i, t, wind, width, top) {
  const p = fallAt({ width, height: DESIGN.height + top }, SEED, i, kind, t, wind);
  return { ...p, y: p.y - top };
}

/** Where the leaves and petals fall: from the crowns (`CROWN`), over the bank each belongs to, to the water. */
export const CROWN = Object.freeze({ top: 300, span: 430, reach: 700, fadeIn: 30, fadeOut: 60 });

const UNDER_THE_CROWNS = Object.freeze({ width: CROWN.reach, height: CROWN.span });

/** The leaves or petals in the air now (`gusts.js`): `count` is what the season asks for. */
export const treeLeavesAt = (kind, count, t, wind) =>
  inTheAir(UNDER_THE_CROWNS, SEED, kind, count, t, wind);

/**
 * Where one falling leaf or petal is: it comes down once under the trees of the bank (the lake has one bank, on the right,
 * DEC-201), leaning with the wind, and fades in under the crowns and out before it reaches the bank.
 * @param {number} kind  `KIND.leaves` or `KIND.petals`
 * @param {number} id    its number (`treeLeavesAt`)
 * @param {number} age   the seconds since it let go
 * @returns {{x: number, y: number, alpha: number, u2: number, u3: number}}
 */
export function treeFallAt(kind, id, age, wind, width) {
  const p = fallFrom(UNDER_THE_CROWNS, SEED, id, kind, age, wind);
  const x = bankPlace('right', DESIGN.width - 40 - p.x, width);
  const y = CROWN.top + p.y;
  const bottom = CROWN.top + CROWN.span;
  const alpha = clamp01((y - CROWN.top) / CROWN.fadeIn) * clamp01((bottom - y) / CROWN.fadeOut);
  return { x, y, alpha, u2: p.u2, u3: p.u3 };
}

export { KIND };

// ---- Fireflies --------------------------------------------------------------------------------------------------------------------

/** How many fireflies the lake can have at most. */
export const FIREFLIES = 26;

/**
 * How many fireflies there are, 0 to 1 of `FIREFLIES`: summer nights without rain (late May to early September, from the
 * northern day of the place), fewer under cloud.
 * @param {{weather: object}} snapshot
 * @param {{day: number}} days  `shiftedDays`
 * @param {{night: number}} tod
 */
export function firefliesAt(snapshot, days, tod) {
  const season = smooth((days.day - 140) / 25) * (1 - smooth((days.day - 235) / 25));
  const dry = 1 - clamp01(snapshot.weather.precipitation * 3);
  return season * smooth((tod.night - 0.5) / 0.4) * dry * (1 - snapshot.weather.cloud * 0.4);
}

/**
 * One firefly: it drifts over the bank (the lake has one, on the right, DEC-201), low over the grass and a little higher or lower, and glows on and
 * off about every three seconds.
 * @param {number} i
 * @param {number} t
 * @param {number} width
 * @param {boolean} [still]  reduced motion: they hang where they are and glow steadily, dimly
 */
export function fireflyAt(i, t, width, still = false) {
  const home = 80 + unit(SEED, i, 111) * 620;
  const drift = still ? 0 : 1;
  const x =
    bankPlace('right', DESIGN.width - home, width) + drift * 38 * Math.sin(t * 0.23 + i * 2.1);
  // low over the grass and the shrubs, most of them about a metre up and a few at three (a metre is about 44 design units)
  const y = 705 - unit(SEED, i, 112) ** 1.5 * 125 + drift * 14 * Math.sin(t * 0.31 + i * 1.3);
  const glow = still
    ? 0.4
    : smooth(0.5 + 0.9 * Math.sin(t * (0.45 + unit(SEED, i, 113) * 0.5) + i * 3.1)) ** 2;
  return { x, y, alpha: glow };
}
