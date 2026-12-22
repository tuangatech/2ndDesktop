// Where a picture of a fixed design size goes on a screen of any shape (pure). The layers of a scene are painted once in a
// design space (the farm house: 2100 x 900) and the stage is scaled to cover the screen and anchored at the bottom, so a
// narrow screen crops the sides, a wide one shows more at the sides, and nothing is painted again on a resize. The farm
// house wrote this first; a scene with a design of its own passes it in.

/**
 * The scale and position of the stage for a screen of `width` x `height` CSS pixels.
 * @param {{width: number, height: number}} design
 * @returns {{scale: number, x: number, y: number}}  the stage's scale and top-left position
 */
export function coverFit(design, width, height) {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const scale = Math.max(h / design.height, w / design.width);
  return {
    scale,
    x: (w - design.width * scale) / 2,
    y: h - design.height * scale, // anchored at the bottom: the ground stays, the sky is cropped first
  };
}

/** A point of the screen in design units (the inverse of `coverFit`). */
export function toDesign(fit, screenX, screenY) {
  return { x: (screenX - fit.x) / fit.scale, y: (screenY - fit.y) / fit.scale };
}

/** The part of the design space that is on the screen, in design units. */
export function visibleDesign(design, width, height) {
  const fit = coverFit(design, width, height);
  const a = toDesign(fit, 0, 0);
  const b = toDesign(fit, width, height);
  return { left: a.x, top: a.y, right: b.x, bottom: b.y };
}
