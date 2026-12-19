// The label of a place just chosen ("London 11:02 PM · Clear, 9 °C", DEC-114): a line of text at the bottom left of the desktop or
// the window, for the minute the main process says. The main process holds the minute and writes the words (the page loads
// again when a city changes), so this only draws what it is given: `{text, until}`, or null. It takes no clicks and no focus.
// A label the player keeps on (DEC-161) comes as `{text, always: true}`: no end and no timer; a smaller, quieter pill (`.always`)
// that the main process writes again every minute, and replaces by null when the switch goes off or the scene has no place.

const MARGIN = 16;
/** More room over the taskbar or the Dock than over the edge of a window, so the line is not touching it (DEC-167). */
const LIFT = 24;

/**
 * Where the label sits, in CSS pixels from the left and the bottom of the page: clear of the taskbar and Dock (the bottom
 * inset, and `LIFT` more) and, on Windows, of the strip where the desktop icons are. Zero insets in a window give just the margin.
 * @param {{left: number, bottom: number, iconStrip: {side: 'left'|'right', width: number}|null}} safe  `host.safeArea.get()`
 */
export function labelOffsets(safe) {
  const strip = safe?.iconStrip?.side === 'left' ? safe.iconStrip.width : 0;
  const inset = safe?.bottom ?? 0;
  return {
    left: (safe?.left ?? 0) + strip + MARGIN,
    bottom: inset + MARGIN + (inset > 0 ? LIFT : 0),
  };
}

/**
 * @param {{element: HTMLElement, safeArea: {get: () => object}, now?: () => number,
 *          setTimer?: typeof setTimeout, clearTimer?: typeof clearTimeout}} options
 */
export function createPlaceLabel({
  element,
  safeArea,
  now = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  let timer = null;
  let until = 0;

  function hide() {
    clearTimer(timer);
    timer = null;
    until = 0;
    element.classList.remove('shown', 'always');
  }

  /** @param {{text: string, until?: number, always?: boolean}|null|undefined} notice */
  function set(notice) {
    const kept = notice?.always === true;
    const left = Number(notice?.until) - now();
    if (typeof notice?.text !== 'string' || notice.text === '' || !(kept || left > 0))
      return hide();
    if (element.textContent !== notice.text) element.textContent = notice.text;
    const { left: x, bottom } = labelOffsets(safeArea.get());
    element.style.left = `${x}px`;
    element.style.bottom = `${bottom}px`;
    element.classList.add('shown');
    element.classList.toggle('always', kept);
    if (kept) {
      clearTimer(timer);
      timer = null;
      until = 0;
      return;
    }
    if (notice.until !== until) {
      clearTimer(timer);
      until = notice.until;
      timer = setTimer(hide, left);
    }
  }

  return { set, hide };
}
