// Where the board stands (pure). It is laid out once in a design space and scaled as a whole to fit what the taskbar,
// menu bar or Dock leaves free, so the figures keep their proportions on every screen.

// Narrower than 16:9, so that beside the room for the icons it still has nearly the height of the screen.
export const BOARD = { width: 1600, height: 1000 };
export const MAIN = { x: 24, y: 72, width: 1552, height: 544 };
export const MONTH = { x: 24, y: 632, width: 656, height: 344 };

const TILE = { x: 696, width: 208, height: 104, gap: 16 };

// The room left free at each side for desktop icons, about two columns of them: a share of the width, at most this.
const ICON_ROOM = { share: 0.09, max: 170 };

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
 * @param {boolean} iconRoom  keep both sides free for desktop icons; a window has none (`iconStrip` is null there)
 */
export function fitBoard(width, height, safe, iconRoom) {
  const icons =
    iconRoom && safe.iconStrip ? Math.round(Math.min(width * ICON_ROOM.share, ICON_ROOM.max)) : 0;
  const left = safe.left + icons;
  const right = safe.right + icons;
  const w = Math.max(1, width - left - right);
  const h = Math.max(1, height - safe.top - safe.bottom);
  const scale = Math.min(w / BOARD.width, h / BOARD.height);
  return {
    scale,
    x: left + (w - BOARD.width * scale) / 2,
    y: safe.top + (h - BOARD.height * scale) / 2,
  };
}
