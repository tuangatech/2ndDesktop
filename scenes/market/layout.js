// Where the board stands (pure). It is laid out once in a design space and scaled as a whole to fit what the taskbar,
// menu bar or Dock leaves free, so the figures keep their proportions on every screen.

export const BOARD = { width: 1776, height: 1000 };
export const MAIN = { x: 24, y: 72, width: 1728, height: 544 };
export const MONTH = { x: 24, y: 632, width: 736, height: 344 };

const TILE = { x: 776, width: 232, height: 104, gap: 16 };

/** The place of tile `i`: 4 across, 3 down, under the right part of the main chart. */
export const tileRect = (i) => ({
  x: TILE.x + (i % 4) * (TILE.width + TILE.gap),
  y: MONTH.y + Math.floor(i / 4) * (TILE.height + TILE.gap),
  width: TILE.width,
  height: TILE.height,
});

/**
 * The scale and position of the board on a screen of `width` x `height`.
 * @param {{top: number, right: number, bottom: number, left: number,
 *          iconStrip: {side: 'left'|'right', width: number}|null}} safe  `host.safeArea.get()`
 * @param {boolean} iconRoom  leave the column of desktop icons free too
 */
export function fitBoard(width, height, safe, iconRoom) {
  const strip = iconRoom ? safe.iconStrip : null;
  const left = safe.left + (strip?.side === 'left' ? strip.width : 0);
  const right = safe.right + (strip?.side === 'right' ? strip.width : 0);
  const w = Math.max(1, width - left - right);
  const h = Math.max(1, height - safe.top - safe.bottom);
  const scale = Math.min(w / BOARD.width, h / BOARD.height);
  return {
    scale,
    x: left + (w - BOARD.width * scale) / 2,
    y: safe.top + (h - BOARD.height * scale) / 2,
  };
}
