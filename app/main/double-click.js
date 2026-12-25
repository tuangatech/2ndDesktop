// A double click on the bare desktop, seen in desktop mode (DEC-188): the window takes no clicks, so the main process reads
// the mouse button itself and this decides what a double click is. Plain Node, so it is unit-tested.

/**
 * @param {{maxMs?: number, slop?: number}} [options]  the system's double-click time, and how far apart the two presses may be
 */
export function createDoubleClick({ maxMs = 500, slop = 8 } = {}) {
  let wasDown = false;
  let first = null;
  return {
    /**
     * One reading of the button. `tapped`: it was pressed and let go since the last reading (a touchpad tap). `bare` is
     * asked only when a press is seen: is the pointer on the desktop itself?
     * @param {{down: boolean, tapped: boolean, x: number, y: number, at: number, bare: () => boolean}} reading
     * @returns {boolean} true on the second press of a double click, both of them on the desktop
     */
    read({ down, tapped, x, y, at, bare }) {
      const pressed = !wasDown && (down || tapped);
      wasDown = down;
      if (!pressed) return false;
      if (!bare()) {
        first = null;
        return false;
      }
      const second =
        first !== null &&
        at - first.at <= maxMs &&
        Math.abs(x - first.x) <= slop &&
        Math.abs(y - first.y) <= slop;
      first = second ? null : { x, y, at };
      return second;
    },
  };
}
