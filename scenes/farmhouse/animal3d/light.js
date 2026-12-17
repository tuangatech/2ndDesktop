// The light on the animals (DEC-127): one sun, one soft fill from the sky, both from the hour, the golden hour and the
// weather the scene already works out (game/sky.js). Pure. The directions are in the screen's space: x to the right, y up,
// z towards the viewer. The grade layer on top of the animals still darkens the night and the storm, so the light here only
// changes a little with them: it is the direction and the warmth that make the animal look like it stands in this day.

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const unit = (v) => {
  const len = Math.hypot(...v) || 1;
  return v.map((c) => c / len);
};

const DAY = { sun: [1, 0.96, 0.88], fill: [0.5, 0.56, 0.66] };
const GOLDEN = { sun: [1, 0.74, 0.46], fill: [0.52, 0.5, 0.58] };
const NIGHT = { sun: [0.46, 0.55, 0.82], fill: [0.34, 0.4, 0.58] };

/**
 * @param {{night: number, golden: number, sun: number|null, moon: number|null}} tod  from `timeOfDay`
 * @param {{cloud: number, storminess: number}} weather
 * @returns {{dir: number[], sun: number[], fill: number[], shadow: {shift: number, stretch: number, strength: number}}}
 *   `dir` is towards the light (unit); `sun` is the colour of the direct light and `fill` the colour of the light from
 *   everywhere else; `shadow` is how the shadow on the ground lies: `shift` (-1 to 1, to the right on the screen) of its
 *   middle, `stretch` its length (1 under a high sun) and `strength` its darkness (1 in the sun, less under cloud)
 */
export function lightAt(tod, weather) {
  // The arc of the sun (or of the moon at night): 0 at the rising, 1 at the setting.
  const arc = tod.sun ?? tod.moon ?? 0.5;
  const high = Math.sin(Math.PI * clamp01(arc));
  const dir = unit([-Math.cos(Math.PI * clamp01(arc)) * 0.85, 0.3 + 0.7 * high, 0.42]);
  let palette = mix(DAY.sun, GOLDEN.sun, tod.golden * 0.9);
  let fill = mix(DAY.fill, GOLDEN.fill, tod.golden * 0.9);
  palette = mix(palette, NIGHT.sun, clamp01(tod.night) * 0.85);
  fill = mix(fill, NIGHT.fill, clamp01(tod.night) * 0.85);
  // Cloud and storm: less direct light and more from everywhere (the shadows go soft).
  const overcast = clamp01(weather.cloud * 0.6 + weather.storminess * 0.5);
  const sun = palette.map((c) => c * (1 - 0.6 * overcast) * (0.7 + 0.3 * high));
  const spread = fill.map((c, i) => c + palette[i] * 0.22 * overcast);
  // The shadow lies away from the sun, longer when the sun is low, and it fades when the light is soft or the sun is down.
  const sunUp = tod.sun === null ? 0.35 : 1;
  const shadow = {
    shift: -dir[0] * 0.55,
    stretch: 1 + 0.55 * (1 - high),
    strength: clamp01((1 - 0.75 * overcast) * sunUp * (1 - 0.4 * clamp01(tod.night))),
  };
  return { dir, sun, fill: spread, shadow };
}
