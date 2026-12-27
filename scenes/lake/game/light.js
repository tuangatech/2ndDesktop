// The light of the lake (DESIGN.md 4.1): from one snapshot of `host.world`, where the sun and the moon are, how bright each is,
// the colours of the sky, the grade over the land and the water, and how much of the starry sky shows. Pure: the numbers are
// the shared kit's (`shared/sky.js`: the arcs, the five lights, the blend) and the lake's palettes; no Pixi, no clock, so every
// hour of every day can be tested without a screen.
import { clamp, clamp01, lerp, smooth } from '../../../shared/math.js';
import { blend, gradeAt, skyColours, skyKey, timeOfDay } from '../../../shared/sky.js';
import { LAKE_GRADE, LAKE_SKY } from '../art/palette.js';

/**
 * The way a body crosses the sky, in design units: from `x0` to `x1`, rising from `base` (below the far range, so it comes up
 * from behind the left mountains and goes down behind the right ones) by `peak`.
 */
export const SKY_PATH = Object.freeze({ x0: 300, x1: 1620, base: 470, sun: 350, moon: 310 });

/** A point on the way across the sky: `arc` 0 (rising) to 1 (setting); `reach` 0 to 1 scales the height. */
export function arcPoint(arc, peak, reach = 1) {
  return {
    x: lerp(SKY_PATH.x0, SKY_PATH.x1, arc),
    y: SKY_PATH.base - Math.sin(Math.PI * arc) * peak * reach,
  };
}

/**
 * How high the sun climbs today, 0.62 (an 8 hour day) to 1 (16 hours): the winter sun is low and the winter moon high. A polar
 * day has no length of its own: the sun stays low.
 */
const sunReach = (daylight) =>
  daylight.polar === 'day'
    ? 0.5
    : clamp(0.62 + (daylight.dayLengthMinutes / 60 - 8) * 0.0475, 0.62, 1);

/**
 * How far along the sky each body is. In a polar day the sun goes round the day by the wall clock (low, never setting) and in
 * a polar night the moon does; elsewhere they are the shared kit's arcs.
 */
function arcs(snapshot) {
  const { daylight, local } = snapshot;
  const tod = timeOfDay(snapshot.ms, daylight, daylight.nightness);
  const round = clamp01((local.minuteOfDay ?? 720) / 1440);
  if (daylight.polar === 'day')
    return { tod: { ...tod, sun: round }, sunReach: sunReach(daylight) };
  if (daylight.polar === 'night') return { tod: { ...tod, moon: round }, sunReach: 1 };
  return { tod, sunReach: sunReach(daylight) };
}

/** How much of a body or of the stars cloud leaves: `hide` is how much of them a full cover hides. */
const bright = (cloud, hide) => clamp01(1 - cloud * hide);

/** A body fades in over the first 4% of its way and out over the last, so it never appears or vanishes in one frame. */
const edges = (arc) => smooth(Math.min(arc, 1 - arc) / 0.04);

/** How far from the camera each layer is, 0 (near) to 1 (far): the far land keeps more of the day's light at night. */
export const DEPTH = Object.freeze({
  mountains: 1,
  ridge: 0.8,
  forest: 0.65,
  'banks-back': 0.15,
  'trees-back': 0.1,
  'trees-front': 0,
  banks: 0,
});

/**
 * The light of a moment.
 * @param {{ms: number, local: object, daylight: object, weather: object}} snapshot  `host.world.now()`
 */
export function lightAt(snapshot) {
  const { weather } = snapshot;
  const { tod, sunReach: reach } = arcs(snapshot);

  const { top, bottom } = skyColours(tod, weather, LAKE_SKY);
  const sky = {
    top,
    mid: blend(top, bottom, 0.38),
    low: blend(top, bottom, 0.72),
    horizon: bottom,
  };

  const grade = gradeAt(tod, weather, 0, LAKE_GRADE).multiply;
  const tints = {};
  for (const [name, depth] of Object.entries(DEPTH)) {
    tints[name] = blend(grade, '#ffffff', depth * 0.22 * tod.night);
  }

  const sunAlpha =
    tod.sun === null ? 0 : edges(tod.sun) * bright(weather.cloud, 0.9) * (1 - tod.night);
  const moonAlpha =
    tod.moon === null ? 0 : edges(tod.moon) * bright(weather.cloud, 0.85) * tod.night;
  // the glow of a low sun along the horizon: cloud hides it as it hides the sun
  const glow = clamp01(tod.golden * (1 - tod.night) * 1.2) * bright(weather.cloud, 0.9);
  return {
    tod,
    glow,
    key: skyKey(tod, weather),
    sky,
    grade,
    tints,
    sun: {
      alpha: sunAlpha,
      ...arcPoint(tod.sun ?? 0, SKY_PATH.sun, reach),
      scale: 1 + 0.4 * tod.golden,
      tint: blend('#ffffff', '#ffb56e', tod.golden * 0.9),
    },
    moon: {
      alpha: moonAlpha,
      ...arcPoint(tod.moon ?? 0, SKY_PATH.moon, 1.6 - reach),
      scale: 1,
    },
    stars: clamp01((tod.night - 0.2) / 0.8) * bright(weather.cloud, 1),
  };
}
