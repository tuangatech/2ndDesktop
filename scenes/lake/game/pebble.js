// The skipping pebble (DESIGN.md section 3, DEC-226): a click on the water (a double click on the bare desktop on Windows)
// throws a flat stone from the middle of the near shore. It flies in low, skips two or three times with small rings, and sinks where the
// player clicked; now and then a fish jumps there afterwards. Pure: a throw is planned once from the place that was clicked,
// and what it looks like is a function of the plan and the seconds since the throw. Nothing is saved.
import { clamp01, lerp, unit } from '../../../shared/math.js';
import { BANK_SPAN, DESIGN, FAR_SHORE, WATERLINE, bankScale } from '../layout.js';
import { JUMP, SEED, depthOf, fishLeap } from './life.js';

/** How many throws can be on the water at once; a click while there are that many does nothing. */
export const THROW_CAP = 3;

/** The most rings the throws can have at once, for the water's pool of rings (`waterLife.js`). */
export const PEBBLE_RINGS = THROW_CAP * 9;

/** For each leg of the flight: its share of the way, how high it rises (units, near the viewer) and how long it takes (s). */
const SHARE = [1, 0.45, 0.27, 0.17];
const HEIGHT = [130, 48, 32, 22];
const TIME = [0.55, 0.3, 0.24, 0.2];

/** A click deeper down the water than this is close to the near shore, and gets two skips. */
const NEAR = 0.55;

/** How long after the stone sinks the fish jumps, and how often it does. */
export const FISH_AFTER = 1.2;
export const FISH_CHANCE = 0.2;

/** Where the water would meet the sky without the far shore: the stone and its rings shrink toward it. */
const HORIZON = 660;

/** The smallest the stone and its rings are made, so that the far end of a throw can still be seen. */
const FAR_SIZE = 0.16;

/**
 * How big a thing of a throw is at a height on the water: full near the viewer, and smaller in proportion to how near the
 * horizon it is, down to `FAR_SIZE`. Stronger than the rain's and the fish's, so that a throw reads as going far.
 */
const perspective = (y) => Math.max(FAR_SIZE, clamp01((y - HORIZON) / (DESIGN.height - HORIZON)));

/** A ring of a throw: `age` 0 to 1, `k` its size near the viewer. Far out it is also flatter (`flat`, its height's share). */
const ringOf = (at, age, k) => {
  const size = perspective(at.y);
  return { x: at.x, y: at.y, age, size: size * k, flat: 0.6 + 0.4 * size };
};

/**
 * Whether a point of the design space is open water: below the far shore, and not on the bank that stands on the right.
 * @param {number} x
 * @param {number} y
 * @param {number} width  the screen's width in design units
 * @param {number} bankFrom  where the bank begins, in the design's x (`land.right.top[0][0]`)
 */
export function waterAt(x, y, width, bankFrom) {
  if (!(x >= 0 && x <= width && y >= FAR_SHORE + 6 && y <= DESIGN.height - 6)) return false;
  if (y > WATERLINE + 4) return true;
  return DESIGN.width - (width - x) / (BANK_SPAN * bankScale(width)) < bankFrom;
}

/**
 * The throw that ends at `(x, y)`.
 * @param {object} at
 * @param {number} at.x
 * @param {number} at.y
 * @param {number} at.width
 * @param {number} at.bankFrom
 * @param {number} at.number  which throw this is since the scene started (it decides the fish)
 * @param {boolean} [at.fish]  false when no fish can jump (snow lies)
 * @param {boolean} [at.reduced]  reduced motion: one faint ring and no flight
 * @param {(x: number, y: number) => boolean} [at.blocked]  what stands in the water (the near corner): no skip lands there
 */
export function planThrow(at) {
  const { x, y, width, bankFrom, number, fish = true, reduced = false, blocked } = at;
  if (reduced) return { x, y, width, reduced: true, fish: false, legs: [], life: 2.3 };
  const skips = depthOf(y) > NEAR ? 2 : 3;
  // The thrower stands in the middle of the near shore, so the stone always heads from there to the click.
  const from = { x: width / 2, y: DESIGN.height + 40 };
  const shares = SHARE.slice(0, skips + 1);
  const total = shares.reduce((a, b) => a + b, 0);
  let gone = 0;
  let last = from;
  let time = 0;
  const legs = shares.map((share, i) => {
    gone += share;
    const f = gone / total;
    let to = { x: lerp(from.x, x, f), y: Math.min(lerp(from.y, y, f), DESIGN.height - 16) };
    if (i === skips) to = { x, y };
    else if (!waterAt(to.x, Math.max(to.y, FAR_SHORE + 6), width, bankFrom)) to = { x, y: to.y };
    // a skip that would touch the corner touches the water behind it instead
    while (i < skips && blocked?.(to.x, to.y) && to.y > FAR_SHORE + 6)
      to = { x: to.x, y: to.y - 8 };
    const leg = { from: last, to, start: time, time: TIME[i], height: HEIGHT[i] };
    last = to;
    time += TIME[i];
    return leg;
  });
  const jumps = fish && unit(SEED, number, Math.round(x), Math.round(y), 97) < FISH_CHANCE;
  // The last ring is gone 2.3 s after it opened, 0.56 s after the stone sank; a fish's rings last a little longer.
  const life = time + (jumps ? FISH_AFTER + JUMP + 3 : 2.9);
  return { x, y, width, number, reduced: false, fish: jumps, legs, sink: time, life };
}

/** The drops that fly up where the stone touches (`big`: where it sinks). */
function splash(at, age, big) {
  const count = big ? 7 : 4;
  const k = perspective(at.y);
  return Array.from({ length: count }, (_, i) => {
    const off = i - (count - 1) / 2;
    const up = (big ? 42 : 24) + (i % 3) * (big ? 16 : 9);
    return {
      x: at.x + off * (big ? 20 : 24) * k * (0.35 + age),
      y: at.y - up * k * 4 * age * (1 - age),
      size: Math.max(0.3, k) * (big ? 1.25 : 1),
      alpha: 1 - age * age,
    };
  });
}

/**
 * What a throw looks like `s` seconds after it was made, or null when it is over (or the clock went back).
 * @param {ReturnType<typeof planThrow>} plan
 * @param {number} s
 * @returns {{stone: object|null, rings: object[], drops: object[], fish: {fish: object|null, rings: object[]}|null}|null}
 */
export function pebbleAt(plan, s) {
  if (!(s >= 0 && s < plan.life)) return null;
  const rings = [];
  const drops = [];
  const ring = (at, from, span, k) => {
    const age = (s - from) / span;
    // `bright`: a ring the player made is drawn a little stronger than the rain's, so it shows at night too
    if (age > 0 && age < 1) rings.push({ ...ringOf(at, age, k), bright: true });
  };
  if (plan.reduced) {
    ring(plan, 0, plan.life, 0.7);
    return { stone: null, rings, drops, fish: null };
  }
  let stone = null;
  plan.legs.forEach((leg, i) => {
    const sinks = i === plan.legs.length - 1;
    const into = s - leg.start;
    if (into >= 0 && into < leg.time) {
      const p = into / leg.time;
      const x = lerp(leg.from.x, leg.to.x, p);
      const y = lerp(leg.from.y, leg.to.y, p);
      // the first leg comes from the hand, so it starts in the air
      const air = leg.height * 4 * p * (1 - p) + (i === 0 ? 70 * (1 - p) : 0);
      const size = perspective(y);
      stone = {
        x,
        y: y - air * size,
        water: y + air * size, // where its reflection shows
        size,
        tilt: Math.sin(s * 23) * 0.12, // it wobbles as it flies
        spin: s * 2.4, // turns made
      };
    }
    const landed = leg.start + leg.time;
    if (sinks) {
      for (let j = 0; j < 3; j++) ring(leg.to, landed + j * 0.28, 2.3, 1.25);
    } else {
      ring(leg.to, landed, 1.6, 0.85);
      ring(leg.to, landed + 0.18, 1.4, 0.45);
    }
    const age = (s - landed) / (sinks ? 0.55 : 0.34);
    if (age > 0 && age < 1) drops.push(...splash(leg.to, clamp01(age), sinks));
  });
  let fish = null;
  if (plan.fish && s >= plan.sink + FISH_AFTER) {
    fish = fishLeap({
      x: plan.x,
      y: plan.y,
      flip: unit(SEED, plan.number, 98) < 0.5,
      rises: false,
      kind: unit(SEED, plan.number, 99) < 0.5 ? 'bass' : 'trout',
      seconds: s - plan.sink - FISH_AFTER,
      width: plan.width,
    });
  }
  return { stone, rings, drops, fish };
}
