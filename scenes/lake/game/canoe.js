// The canoe of the lake (DESIGN.md 4.3, scenes/lake/CAST.md): now and then, by day, a small canoe with one fisher drifts slowly
// over the far water close to the far shore, the fisher holding a rod, and fades away again. It is far: a picture, not a 3D body
// (`art/canoe.js`, `canoeView.js`). Pure, like `animals.js`: an event of the clock (`shared/events.js`) and the screen's width go
// in, plain numbers come out, and a test can pin any second of a visit.
import { clamp01, smooth } from '../../../shared/math.js';
import { keyed } from '../../../shared/year.js';
import { FAR_SHORE, place } from '../layout.js';

/**
 * The windows of the canoe: 15 minutes, about 2 in 5 of them have a canoe (before the weather and the year say more), and a visit
 * lasts 6 minutes. It takes a place of its own (the far water): it clashes with no other visitor, since nothing else comes there.
 */
export const CANOE_VISITOR = Object.freeze({
  name: 'canoe',
  period: 900,
  chance: 0.4,
  span: 360,
  salt: 81,
  places: ['far-water'],
});

/** The year of the canoe: out all year but rarer in the cold, from the middle of December to the middle of February. */
export const CANOE_YEAR = Object.freeze([
  [1, 0.5],
  [40, 0.5],
  [75, 1],
  [315, 1],
  [350, 0.5],
  [365, 0.5],
]);

/** The wind (0 to 1) above which no canoe is out. */
export const CANOE_WIND = 0.5;

/** The visit, in design units and seconds. */
export const CANOE = Object.freeze({
  fade: 8, // fades in and out over this long
  speed: 0.35, // units a second, along the water (it drifts, the fisher does not paddle)
  from: 260, // the design x of the middle of the canoe at the start, at least
  to: 1150, // and at most (the right bank begins beyond)
  reach: [200, 1250], // the canoe never drifts out of these
  y: FAR_SHORE + 13, // its water line: just in front of the far shore
  depth: 4, // how far in front or behind that, at most (and a little bigger the nearer)
  bob: 0.35, // units of the slow rise and fall of the hull
  ring: 7.5, // seconds between the rings of the float
});

/**
 * How much a window of the canoe is wanted by the world it starts in: by day, never in rain, in a strong wind, with snow
 * lying or at night, rarer in the cold months.
 * @param {{weather: object, snowCover: number}} snapshot
 * @param {{night: number}} tod
 * @param {number} days  the northern day of the year
 */
export function canoeWeight(snapshot, tod, days) {
  const { weather } = snapshot;
  const dry = weather.precipitation < 0.15 && weather.storminess < 0.3;
  const calm = (weather.wind ?? 0) < CANOE_WIND;
  return dry && calm && snapshot.snowCover < 0.1
    ? clamp01(1 - tod.night * 3) * keyed(days, CANOE_YEAR)
    : 0;
}

/**
 * The canoe on the screen, or null when it is not out. It drifts the same way for the whole visit, never turns, bobs a little and
 * is only a picture: `facing` is the sign of its horizontal scale, 1 as it is drawn (the bow to the left) and -1 mirrored (the bow to the right).
 * @param {{u: (k: number) => number, seconds: number}} event
 * @param {number} width  the screen's width in design units
 * @returns {{x: number, y: number, scale: number, facing: number, alpha: number, bob: number, roll: number, seconds: number, ring: number} | null}
 */
export function canoeAt(event, width) {
  const s = event.seconds;
  if (s < 0 || s >= CANOE_VISITOR.span) return null;
  const x0 = CANOE.from + event.u(1) * (CANOE.to - CANOE.from);
  let dir = event.u(2) < 0.5 ? -1 : 1;
  const run = CANOE.speed * CANOE_VISITOR.span;
  // the way it drifts is the way that keeps it on the lake
  if (x0 + dir * run < CANOE.reach[0] || x0 + dir * run > CANOE.reach[1]) dir = -dir;
  const x = x0 + dir * CANOE.speed * s;
  const depth = (event.u(3) - 0.5) * 2 * CANOE.depth;
  const y = CANOE.y + depth;
  const phase = event.u(4) * Math.PI * 2;
  return {
    x: place('centre', x, width),
    y: y + CANOE.bob * Math.sin(s * 0.9 + phase),
    scale: 1 + depth * 0.02,
    facing: -dir, // the bow points the way it drifts
    alpha: smooth(clamp01(s / CANOE.fade)) * smooth(clamp01((CANOE_VISITOR.span - s) / CANOE.fade)),
    bob: Math.sin(s * 0.9 + phase),
    roll: 0.012 * Math.sin(s * 0.6 + phase * 2),
    seconds: s,
    ring: ((s + event.u(5) * CANOE.ring) % CANOE.ring) / CANOE.ring, // 0 to 1, the ring of the float spreading
  };
}
