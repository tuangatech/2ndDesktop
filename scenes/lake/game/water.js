// The water's rules (DESIGN.md section 7, plan v0.4 decision 1): the reflection is cut into rows a few units high and each row
// slides sideways by a little, a different amount each: a still lake that breathes. Pure: numbers in, numbers out, no Pixi, no
// clock (the view gives `t`, in seconds, from `host.clock`).

/** The height of a row, in design units (the owner, 2026-12-27: the reflection looked blocky; rows of 2, with half the phase step, make a finer, smoother ripple). */
export const ROW = 2;
/** The most a row slides on a calm day, in design units (a row near the water line slides less than one near the viewer). */
export const AMPLITUDE = 3;
/** The most a row ever slides (a storm's wind, `rippleOf`). */
export const MAX_AMPLITUDE = 5;
/** How far the reflection reaches past each side of the screen, in design units, so a slid row never shows an edge. */
export const MARGIN = MAX_AMPLITUDE + 1;
/** How often the reflection is drawn again, in seconds (the light moves slowly; the rows hide the rest). */
export const REFLECT_EVERY = 1;

/** How many rows of `rowUnits` units cover `units` units of water. */
export const rowCount = (units, rowUnits = ROW) => Math.ceil(units / rowUnits);

/**
 * How far row `row` of `rows` is slid at time `t` (seconds), in design units: a wave that runs down the rows, stronger toward
 * the viewer (0.4 of the amplitude at the top row, the whole of it at the bottom one). A function of its arguments alone.
 */
export function rowShift(row, rows, t, amp = AMPLITUDE) {
  const depth = rows > 1 ? row / rows : 0;
  return Math.sin(t * 1.3 + row * 0.175) * amp * (0.4 + 0.6 * depth);
}

/**
 * The faint wind streaks on the water (the owner, 2026-12-25): long thin lines where a breath of wind breaks the surface and it
 * shows the sky's light. Seen in perspective: near the far shore they are thin, short and close together, toward the viewer
 * thicker, longer and further apart. Each is `{y, x, length, thickness, alpha}`, `x` the middle as a share of the screen's
 * width (0 to 1) and the rest in design units; `top` and `bottom` are the water's. Pure, from a seed.
 */
export function streaksOf(seed, top, bottom, count = 14) {
  const out = [];
  let s = seed >>> 0 || 1;
  const next = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    // more of them far away: the depth is spread toward the far shore
    const d = (i + 0.5 + (next() - 0.5) * 0.8) / count;
    const depth = d * d;
    out.push({
      y: Math.round((top + 6 + depth * (bottom - top - 30)) * 10) / 10,
      x: Math.round(next() * 1000) / 1000,
      length: Math.round((160 + 520 * depth) * (0.6 + 0.8 * next())),
      thickness: Math.round((0.7 + 2.6 * depth) * 10) / 10,
      alpha: Math.round((0.05 + 0.07 * next()) * 1000) / 1000,
    });
  }
  return out;
}
