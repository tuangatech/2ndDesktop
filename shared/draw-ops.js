// The small pieces of the drawing operations of a picture (plain data; the painter is the scene's, for the farm house
// scenes/farmhouse/art/draw.js): the rounding of a number, and the two gradient fills. The shop street drew its pictures
// with copies of these.

/** Rounds a number for a drawing operation (one decimal keeps the string short). */
export const n = (v) => +v.toFixed(1);

/** A vertical gradient fill from the top colour to the bottom one (both may be clear). */
export const gradient = (y0, y1, c1, c2, a1 = 1, a2 = 1) => ({
  y0,
  y1,
  stops: [
    [0, c1, a1],
    [1, c2, a2],
  ],
});

/** A band that is clear at both edges, thickest a third of the way down: no line shows where it starts. */
export const band = (y0, y1, colour, alpha) => ({
  y0,
  y1,
  stops: [
    [0, colour, 0],
    [0.35, colour, alpha],
    [1, colour, 0],
  ],
});
