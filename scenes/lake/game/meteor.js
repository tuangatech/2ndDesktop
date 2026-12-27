// The shooting star of the lake (DESIGN.md 4.3, step 4b): on a clear night, now and then, one short streak across the high sky.
// Pure: the event of the clock (`shared/events.js`) and the screen's width go in, the head and the tail of the streak come
// out, and `skyView.js` only draws a line between them. It is not an animal, but it comes as the animals do: a window of the
// clock that has it or has not, and a weight for the world the window starts in.
import { clamp01, lerp, smooth } from '../../../shared/math.js';

/**
 * The window of the shooting star: 5 minutes, one in six of them has one (about one in half an hour on a clear night), and
 * the streak is over in 2.5 s. It is rarer than a fish or a flock, so where it comes no fish jumps (the one-visitor rule).
 */
export const METEOR_VISITOR = Object.freeze({
  name: 'meteor',
  period: 300,
  chance: 1 / 6,
  span: 2.5,
  salt: 79,
  places: ['sky'],
});

/**
 * The look of a streak (design units and seconds). The path runs from the high sky down at a shallow slope; it never goes
 * below `floor`, so its reflection (the sky mirrored about the far shore, `waterView.js`) is always below the screen.
 */
export const METEOR = Object.freeze({
  lead: 0.15, // the streak starts this long after the event does
  flight: [0.75, 1.25], // how long the head takes along its path
  run: [260, 420], // the length of the path
  tail: 150, // the length of the tail behind the head
  top: [24, 110], // where the path starts (y)
  slope: [0.2, 0.5], // the drop of the path for each unit across (tan of the angle, up to about 26 degrees)
  edge: 80, // how near the path may come to a side of the screen
  floor: 310, // the path stays above this y
  bright: 0.2, // the share of streaks that are bright: wider, longer and stronger
});

/**
 * How much a window is wanted by the night it starts in (a weight for the chance): none by day, none in rain or under a
 * cloudy sky, the clearer the more.
 * @param {{weather: object}} snapshot
 * @param {{night: number}} tod
 */
export function meteorWeight(snapshot, tod) {
  const { weather } = snapshot;
  const dry = weather.precipitation < 0.1 && weather.storminess < 0.3;
  return dry ? clamp01((tod.night - 0.7) / 0.3) * clamp01(1 - (weather.cloud ?? 0) * 1.5) : 0;
}

/**
 * The streak of an event.
 * @param {{u: (k: number) => number, seconds: number}} event
 * @param {number} width  the screen's width in design units
 * @param {number} [stars]  how much of the starry sky shows, 0 to 1 (a streak is as faint as the stars are)
 * @returns {{x: number, y: number, tx: number, ty: number, alpha: number, size: number, bright: boolean}|null}  the head
 *   (`x`, `y`) and the end of the tail (`tx`, `ty`); `alpha` 0 to 1; `size` 1 for a streak, more for a bright one; null
 *   before and after
 */
export function meteorAt(event, width, stars = 1) {
  const m = METEOR;
  const bright = event.u(6) < m.bright;
  const size = bright ? 1.5 : 1;
  const run = lerp(m.run[0], m.run[1], event.u(2)) * size;
  const slope = lerp(m.slope[0], m.slope[1], event.u(3));
  const flight = lerp(m.flight[0], m.flight[1], event.u(4));
  const tail = m.tail * size;
  // from where, and which way: toward the middle of the screen when the other way would leave it
  const across = run / Math.hypot(1, slope);
  const x0 = lerp(0.12, 0.88, event.u(0)) * width;
  const away = event.u(1) < 0.5 ? 1 : -1;
  const dir = x0 + away * across < m.edge || x0 + away * across > width - m.edge ? -away : away;
  const y0 = Math.min(lerp(m.top[0], m.top[1], event.u(5)), m.floor - across * slope);
  const total = 1 + tail / run; // the head is there at 1, the tail has gone by `total`
  const p = (event.seconds - m.lead) / flight; // 0 to `total`
  if (!(p >= 0 && p < total)) return null;
  const at = (d) => ({ x: x0 + dir * d * across, y: y0 + d * across * slope });
  const head = at(Math.min(1, p));
  const end = at(Math.max(0, p - tail / run));
  const fade = (1 - smooth(clamp01((p - 0.5) / (total - 0.5)))) * smooth(clamp01(p / 0.25));
  return {
    x: head.x,
    y: head.y,
    tx: end.x,
    ty: end.y,
    alpha: clamp01(fade * (bright ? 1 : 0.8) * stars),
    size,
    bright,
  };
}
