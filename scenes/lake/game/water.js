// The water's rules (DESIGN.md section 7, plan v0.4 decision 1): the reflection is cut into rows a few units high and each row
// slides sideways by a little, a different amount each: a still lake that breathes. Pure: numbers in, numbers out, no Pixi, no
// clock (the view gives `t`, in seconds, from `host.clock`).

/** The height of a row, in design units. */
export const ROW = 4;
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
  return Math.sin(t * 1.3 + row * 0.35) * amp * (0.4 + 0.6 * depth);
}
