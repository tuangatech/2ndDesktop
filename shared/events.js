// Things that happen now and then (a fish jumps, a flock crosses, a heron stands in the shallows), found from the clock alone:
// time is cut into windows of `period` seconds, the hash of a window says whether it has an event, when in the window it
// starts and what it is like. There is no timer and no state: after a gap, a pause or a jump of the clock the scene is right
// at once, and a test can pin any moment. Written for the lake (DESIGN.md 4.3, B-54 item 4); the farm house's birds and small
// events (`scenes/farmhouse/game/secondary.js`) work the same way and move here in a PR of their own. Pure: no clock, no Pixi.
//
// **One visitor at a time in a place.** Where the events of two kinds would overlap in time, the rarer kind keeps its event and
// the other has none in that window, so the scene never fills with visitors (`visitorsAt`). A kind may name the `places` it
// takes (the water, the bank, the sky): two kinds clash only where they share a place, so ducks on the water and a butterfly on
// the bank can be there together. A kind with no `places` takes every place. A kind whose events differ may also give
// `placesOf`: the places of one event, from its numbers (a flock of geese that only crosses takes the sky; one that lands takes
// the water too), and `places` is then the most it takes; two events clash only where the places of these two events overlap.
//
// **A weather change does not remove an event halfway.** Whether a window has an event may depend on the world (a flock flies
// in the daylight only): the caller gives a weight for the window and must give the same weight for the same window for as long
// as it is going on (the scene keeps the weight it first saw), as the design says: an event reads the world at the start of its
// window.
import { unit } from './math.js';

/**
 * @typedef {object} EventSpec  seconds throughout
 * @property {string} [name]
 * @property {number} period  the length of a window
 * @property {number} chance  0 to 1, the share of windows that have the event (times the weight of the window)
 * @property {number} span    how long the event lasts, less than `period` (the longest it lasts, with `spanOf`)
 * @property {(u: (k: number) => number) => number} [spanOf]  how long this event lasts (seconds, up to `span`), from its numbers
 * @property {string[]} [places]  the places the event takes (see `visitorsAt`); none given: all of them. With `placesOf`: all it
 *   can take
 * @property {(u: (k: number) => number) => string[]} [placesOf]  the places this event takes (some of `places`), from its numbers
 * @property {number} salt    tells the hashes of this kind from those of another
 */

/** How many events a second a kind has, on average: the smaller, the rarer. */
export const rate = (spec) => spec.chance / spec.period;

const offsetOf = (seed, spec) => unit(seed, spec.salt, 1) * spec.period;

/** The number of the window of `spec` that holds `ms`. */
export const windowIndex = (ms, seed, spec) =>
  Math.floor((ms / 1000 + offsetOf(seed, spec)) / spec.period);

/**
 * The event of window `window`, or null when it has none. `weight` (0 and up) multiplies the chance: 0 makes sure of none, 2
 * doubles it (up to every window). The same window keeps the same event as long as it has one for a weight (a heavier weight
 * only adds events, it never moves one).
 * @param {number} seed
 * @param {EventSpec} spec
 * @param {number} window
 * @param {number} [weight]
 * @returns {{window: number, start: number, end: number, u: (k: number) => number, places?: string[]}|null}  `start` and
 *   `end` in ms; `u(k)` the k-th number, 0 to 1, that belongs to this event (its place, its size, its direction); `places` the
 *   places this event takes
 */
export function windowEvent(seed, spec, window, weight = 1) {
  if (!(weight > 0) || unit(seed, spec.salt, 2, window) >= Math.min(1, spec.chance * weight)) {
    return null;
  }
  const into = unit(seed, spec.salt, 3, window) * (spec.period - spec.span);
  const start = (window * spec.period - offsetOf(seed, spec) + into) * 1000;
  const u = (k) => unit(seed, spec.salt, 10 + k, window);
  const lasts = spec.spanOf ? Math.min(spec.span, spec.spanOf(u)) : spec.span;
  return { window, start, end: start + lasts * 1000, u, places: spec.placesOf?.(u) ?? spec.places };
}

/**
 * The event of one kind that is going on at `ms`, or null (without the one-visitor rule: see `visitorsAt`).
 * @param {number} ms
 * @param {number} seed
 * @param {EventSpec} spec
 * @param {number | ((window: number) => number)} [weight]
 */
export function eventAt(ms, seed, spec, weight = 1) {
  const window = windowIndex(ms, seed, spec);
  const event = windowEvent(
    seed,
    spec,
    window,
    typeof weight === 'function' ? weight(window) : weight,
  );
  return event && ms >= event.start && ms < event.end ? going(event, ms) : null;
}

/** An event with how far into it `ms` is: `x` 0 to 1 and `seconds`. */
const going = (event, ms) => ({
  ...event,
  x: (ms - event.start) / (event.end - event.start),
  seconds: (ms - event.start) / 1000,
});

/** Whether two kinds, or two events (each has its `places`), take a place in common (none given: they take them all). */
export const clash = (a, b) => !a.places || !b.places || a.places.some((p) => b.places.includes(p));

/**
 * Which event of each kind is going on at `ms`, with at most one in all in each place: where two events that share a place
 * overlap in time, the rarer kind wins and the other has none in that window (and an event that lost to a rarer one does not
 * stop a commoner one by itself).
 * @param {number} ms
 * @param {number} seed
 * @param {EventSpec[]} specs  every kind has a `name`
 * @param {(name: string, window: number) => number} [weightOf]  the weight of a window of a kind (see `windowEvent`)
 * @returns {Record<string, ReturnType<typeof eventAt>>}  null for a kind that has none now
 */
export function visitorsAt(ms, seed, specs, weightOf = () => 1) {
  const rarest = specs
    .map((spec, i) => ({ spec, i }))
    .sort((a, b) => rate(a.spec) - rate(b.spec) || a.i - b.i);
  const kinds = rarest.map((r) => r.spec);
  /** The event of window `w` of kind `k` once the rarer kinds have had their say, or null. */
  const standing = (k, w) => {
    const spec = kinds[k];
    const event = windowEvent(seed, spec, w, weightOf(spec.name, w));
    if (!event) return null;
    for (let j = 0; j < k; j++) {
      if (!clash(spec, kinds[j])) continue; // the most the two kinds can share
      const first = windowIndex(event.start, seed, kinds[j]);
      const last = windowIndex(event.end - 1, seed, kinds[j]);
      for (let v = first; v <= last; v++) {
        const other = standing(j, v);
        if (other && other.start < event.end && other.end > event.start && clash(event, other)) {
          return null;
        }
      }
    }
    return event;
  };
  const out = {};
  kinds.forEach((spec, k) => {
    const event = standing(k, windowIndex(ms, seed, spec));
    out[spec.name] = event && ms >= event.start && ms < event.end ? going(event, ms) : null;
  });
  return out;
}
