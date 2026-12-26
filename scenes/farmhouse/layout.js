// Where the picture goes on the screen (scenes/farmhouse/DESIGN.md section 5, P2 plan decision 2). The layers are painted
// once in a fixed design space, 2100 x 900, wider than 16:9 and with the house in the middle; the stage is scaled to
// cover the screen and anchored at the bottom, so a narrow screen (down to 4:3) crops the sides, an ultrawide one (21:9)
// shows more forest, fence and field, and nothing is painted again on a resize. The arithmetic is the shared kit's
// (`shared/layout.js`); this file gives it the farm house's design. Pure, so it is unit-tested.

import { coverFit as fit, toDesign, visibleDesign as visible } from '../../shared/layout.js';

export const DESIGN = Object.freeze({ width: 2100, height: 900, houseX: 1050 });

/**
 * The scale and position of the stage for a screen of `width` x `height` CSS pixels.
 * @returns {{scale: number, x: number, y: number}}  the stage's scale and top-left position
 */
export const coverFit = (width, height) => fit(DESIGN, width, height);

/** A point of the screen in design units (the inverse of `coverFit`). */
export { toDesign };

/** The part of the design space that is on the screen, in design units. */
export const visibleDesign = (width, height) => visible(DESIGN, width, height);
