// The animals that visit the shore (DESIGN.md 4.3, step 4a): the heron in the shallows, the deer that comes down to drink, the
// ducks that swim along a bank. Pure, like `life.js`: an event of the clock (`shared/events.js`) and the width of the screen go
// in, plain numbers come out (where it stands, how big, in which pose, how visible), and `animalView.js` only puts sprites
// there. Nothing is added up from frame to frame, so a pause or a jump of the clock makes no difference, and a test can pin any
// second of a visit.
import { clamp01, lerp, smooth } from '../../../shared/math.js';
import { WATERLINE, bankPlace } from '../layout.js';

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

/** Which bank an event is at: `left` or `right`, from its first number. */
const sideOf = (event) => (event.u(0) < 0.5 ? 'left' : 'right');

/** The 'fades in over `inSeconds`, out over `outSeconds` before the end' factor of a visit. */
const visible = (s, span, inSeconds, outSeconds) =>
  smooth(clamp01(s / inSeconds)) * smooth(clamp01((span - s) / outSeconds));

// ---- The heron ------------------------------------------------------------------------------------------------------------

/** When a heron that stands in the shallows takes off, in seconds into its visit (`u(4)` moves it a few seconds). */
const HERON = Object.freeze({ span: 150, stand: 118, jitter: 10, wings: 1.7 });

/**
 * The heron: it comes into the shallows under a bank and stands there, looking about; a time or two it strikes at a fish (its
 * neck goes down); then it flies off across the lake, slowly, getting smaller as it goes.
 * @param {{u: (k: number) => number, seconds: number}} event
 * @param {number} width  the screen's width in design units
 * @returns {{x: number, y: number, size: number, flip: boolean, pose: string, alpha: number, flying: number}|null}
 *   `pose`: stand, dip, fly0, fly1 or fly2; `flying` 0 while it stands, then 0 to 1 over its flight (the reflection fades out)
 */
export function heronAt(event, width) {
  const s = event.seconds;
  if (s < 0 || s >= HERON.span) return null;
  const side = sideOf(event);
  const x0 = bankPlace(
    side,
    side === 'left' ? 300 + event.u(1) * 300 : 1230 + event.u(1) * 330,
    width,
  );
  const y0 = WATERLINE + 14 + event.u(3) * 12;
  const flip = event.u(2) < 0.5;
  const off = HERON.stand + event.u(4) * HERON.jitter;
  if (s < off) {
    // standing: two strikes, one after the other a little apart, each a second and a half
    const first = 30 + event.u(5) * 30;
    const striking = (s > first && s < first + 1.6) || (s > first + 22 && s < first + 23.4);
    return {
      x: x0,
      y: y0,
      size: 1,
      flip,
      pose: striking ? 'dip' : 'stand',
      alpha: smooth(clamp01(s / 4)),
      flying: 0,
    };
  }
  const p = (s - off) / (HERON.span - off);
  const heading = event.u(6) < 0.5 ? -1 : 1;
  const beat = Math.floor(s * HERON.wings * 3) % 4;
  return {
    x: x0 + heading * 760 * smooth(p) * (0.4 + 0.6 * p),
    y: y0 - 70 * Math.sin(Math.min(1, p * 4) * Math.PI * 0.5) - 480 * p ** 1.2,
    size: lerp(1, 0.5, p),
    flip: heading < 0,
    pose: `fly${[0, 1, 2, 1][beat]}`,
    alpha: smooth(clamp01((1 - p) / 0.25)),
    flying: p,
  };
}

// ---- The deer ---------------------------------------------------------------------------------------------------------------

/** The deer's visit: it walks down to the water, drinks with a lift of the head now and then, and walks back. */
const DEER = Object.freeze({ span: 136, down: 24, away: 108, cycle: 22, drink: 15 });

/**
 * The deer comes out of the grass of a bank, walks down to the water's edge, drinks (it lifts its head for a few seconds every
 * so often) and goes back up the way it came.
 * @param {{u: (k: number) => number, seconds: number}} event
 * @param {number} width
 * @param {(side: 'left'|'right', x: number) => number} ground  the y of the top of a bank at x (design units of the bank)
 * @returns {{x: number, y: number, size: number, flip: boolean, pose: string, alpha: number}|null}
 *   `pose`: stand, drink, walk0 or walk1
 */
export function deerAt(event, width, ground) {
  const s = event.seconds;
  if (s < 0 || s >= DEER.span) return null;
  const side = sideOf(event);
  const xd = side === 'left' ? 180 + event.u(1) * 420 : 1260 + event.u(1) * 430;
  const water = WATERLINE - 3; // where its feet are when it drinks
  const top = Math.min(ground(side, xd) + 10, water - 24);
  const flip = event.u(2) < 0.5;
  const dir = flip ? -1 : 1;
  // how far down to the water it is: 0 in the grass, 1 at the water
  const walking = s < DEER.down || s >= DEER.away;
  const reach =
    s < DEER.down
      ? smooth(s / DEER.down)
      : smooth(1 - (s - DEER.away) / (DEER.span - DEER.away - 2));
  const into = clamp01(reach);
  let pose;
  if (walking) pose = `walk${Math.floor(s * 2.4) % 2}`;
  else {
    const phase = (s - DEER.down + event.u(5) * DEER.cycle) % DEER.cycle;
    pose = phase < DEER.drink ? 'drink' : 'stand';
  }
  return {
    x: bankPlace(side, xd + dir * 28 * into, width),
    y: lerp(top, water, into),
    size: lerp(0.82, 1, into),
    flip,
    pose,
    alpha: visible(s, DEER.span, 2.5, 2.5),
  };
}

// ---- The ducks ---------------------------------------------------------------------------------------------------------------

/** The ducks' visit: a line of them swims along a bank, the hen first and in the weeks of the ducklings, the ducklings after her. */
const DUCKS = Object.freeze({ span: 220, spacing: 54, fall: 7 });

/**
 * The ducks: two to four (the first a hen, the rest drakes or hens), and from the middle of May to the end of July three to six
 * ducklings in a file behind them; they swim along the water under a bank, slowly, bobbing a little, and leave at the far end.
 * @param {{u: (k: number) => number, seconds: number}} event
 * @param {number} width
 * @param {number} days  the day of the year (`daysOf(...).day`), for the ducklings
 * @returns {{x: number, y: number, size: number, flip: boolean, kind: string, alpha: number}[]}  `kind`: hen, drake or duckling
 */
export function ducksAt(event, width, days) {
  const s = event.seconds;
  if (s < 0 || s >= DUCKS.span) return [];
  const side = sideOf(event);
  const west = side === 'left';
  const from = west ? 90 : 1230;
  const to = west ? 650 : 1840;
  const dir = event.u(2) < 0.5 ? 1 : -1;
  const adults = 2 + Math.floor(event.u(3) * 3);
  const young = inYear(days, DUCKLINGS[0], DUCKLINGS[1]) ? 3 + Math.floor(event.u(4) * 4) : 0;
  const lane = WATERLINE + 24 + event.u(5) * 22;
  const flip = dir < 0;
  const out = [];
  const seat = (index, kind, gap, size) => {
    // each one swims the same line a little behind the one before it: `gap` units back along it
    const along = clamp01(s / DUCKS.span);
    const head = lerp(dir > 0 ? from : to, dir > 0 ? to : from, along);
    // the gap is on the screen, not in the bank's own units (a narrow screen shrinks those)
    const x = bankPlace(side, head, width) - dir * gap;
    const bob = Math.sin(s * 1.3 + index * 2.1) * 1.4;
    out.push({
      x,
      y: lane + bob + Math.sin(index * 5.3) * 5,
      size,
      flip,
      kind,
      alpha: visible(s, DUCKS.span, DUCKS.fall, DUCKS.fall),
    });
  };
  for (let k = 0; k < adults; k++) {
    const kind = k === 0 || event.u(10 + k) < 0.4 ? 'hen' : 'drake';
    seat(k, kind, k * DUCKS.spacing, 1);
  }
  for (let k = 0; k < young; k++) {
    seat(adults + k, 'duckling', adults * DUCKS.spacing + 8 + k * 18, 0.55);
  }
  return out;
}
