// How the lake's design space meets a screen (docs/scenes/lake DESIGN.md, section 5, "Layout").
//
// The design is 1920 x 1080 units. The picture is scaled from the height, so the lake always shows the whole sky, water and
// banks from top to bottom; the width the screen shows is then `width` design units: 1920 on a 16:9 screen, 1440 on a 4:3
// one, 2520 on a 21:9 one. Nothing is cropped: **a thing is placed from the edge it belongs to** (`place`), so the left bank
// stays on the left edge and the right bank on the right edge, and a wider screen shows more water and mountains between
// them. This is not `shared/layout.js` (`coverFit` scales one wide picture and crops what does not fit); it moves to the kit
// when a fourth scene wants it.
//
// A screen narrower than 4:3 (a portrait window) is scaled from the width of 1440 units instead and the picture stands on
// the bottom edge: the sky is what shows above it (`top` is how far above the design's top the screen reaches, in units).
// Pure: no Pixi, no DOM.

/** The design space: the units every shape of the scene is written in. */
export const DESIGN = Object.freeze({ width: 1920, height: 1080 });

/** Where the near banks meet the water, in design units from the top: the axis the reflection is mirrored about. */
export const WATERLINE = 730;

/** Where the far shore meets the water (the foot of the far forest): the water shows from here down, between the banks. */
export const FAR_SHORE = 700;

/** The narrowest width, in design units, that always shows both banks (4:3 at the full height). */
export const MIN_WIDTH = 1440;

/**
 * @param {number} w  the screen's width in CSS pixels (a size of 0 or less is treated as 1)
 * @param {number} h  the screen's height
 * @returns {{scale: number, x: number, y: number, width: number, top: number}} `scale`: pixels a unit; `x`, `y`: where the
 *   design's top left corner is on the screen; `width`: the screen's width in units; `top`: the units the screen shows above
 *   the design's top (0 unless the screen is narrower than 4:3)
 */
export function fit(w, h) {
  const width = Math.max(1, w);
  const height = Math.max(1, h);
  const scale = Math.min(height / DESIGN.height, width / MIN_WIDTH);
  const y = height - DESIGN.height * scale;
  return { scale, x: 0, y, width: width / scale, top: y / scale };
}

/**
 * Where a thing drawn at `x` in the design stands once the screen's width is `width` units.
 * `left` things hold the left edge, `right` things hold the right edge, `centre` things hold the middle.
 * @param {'left'|'right'|'centre'} anchor
 * @param {number} x  the position in the design (0 to 1920)
 * @param {number} width  `fit(w, h).width`
 */
export function place(anchor, x, width) {
  if (anchor === 'left') return x;
  if (anchor === 'right') return width - (DESIGN.width - x);
  if (anchor === 'centre') return x + (width - DESIGN.width) / 2;
  throw new Error(`unknown anchor: ${anchor}`);
}

/** The smallest the banks and what stands on them are made on a narrow screen (see `bankScale`). */
export const MIN_BANK_SCALE = 0.78;

/**
 * How far in, from its screen edge, each bank reaches compared with the design: the design's banks reach 700 and 760 units from
 * their edges and leave 24% of a 16:9 screen as water; at 0.85 they leave 35%, as the owner asked ("more room for the lake").
 */
export const BANK_SPAN = 0.85;

/**
 * How much the trees and the grass on the banks shrink on a screen narrower than 16:9. The banks hold their edges (`place`), so
 * on a narrow screen they would reach toward each other and leave a thin strip of water; the things on them are made smaller in
 * proportion to the width instead (down to 4:3). A wide screen keeps them as designed (1): it shows more water.
 * @param {number} width  `fit(w, h).width`
 */
export const bankScale = (width) => Math.min(1, Math.max(MIN_BANK_SCALE, width / DESIGN.width));

/**
 * Where a thing of a bank, drawn at `x` in the design, stands on a screen `width` units wide: held to its bank's edge like
 * `place`, but its distance from the edge is shrunk by `BANK_SPAN` and, on a narrow screen, by `bankScale`.
 * @param {'left'|'right'} side
 */
export function bankPlace(side, x, width) {
  const k = BANK_SPAN * bankScale(width);
  if (side === 'left') return x * k;
  if (side === 'right') return width - (DESIGN.width - x) * k;
  throw new Error(`unknown side: ${side}`);
}
