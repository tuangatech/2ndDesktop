// The label of a place just chosen ("London 11:02 PM · Clear, 9 °C", DEC-114): a line of text at the bottom left of the desktop or
// the window, for the minute the main process says. The main process holds the minute and writes the words (the page loads
// again when a city changes), so this only draws what it is given: `{text, until}`, or null. It takes no clicks and no focus.

const MARGIN = 16;

/**
 * Where the label sits, in CSS pixels from the left and the bottom of the page: clear of the taskbar and Dock (the bottom
 * inset) and, on Windows, of the strip where the desktop icons are. Zero insets in a window give just the margin.
 * @param {{left: number, bottom: number, iconStrip: {side: 'left'|'right', width: number}|null}} safe  `host.safeArea.get()`
 */
export function labelOffsets(safe) {
  const strip = safe?.iconStrip?.side === 'left' ? safe.iconStrip.width : 0;
  return { left: (safe?.left ?? 0) + strip + MARGIN, bottom: (safe?.bottom ?? 0) + MARGIN };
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
    element.classList.remove('shown');
  }

  /** @param {{text: string, until: number}|null|undefined} notice */
  function set(notice) {
    const left = Number(notice?.until) - now();
    if (typeof notice?.text !== 'string' || notice.text === '' || !(left > 0)) return hide();
    if (element.textContent !== notice.text) element.textContent = notice.text;
    const { left: x, bottom } = labelOffsets(safeArea.get());
    element.style.left = `${x}px`;
    element.style.bottom = `${bottom}px`;
    element.classList.add('shown');
    if (notice.until !== until) {
      clearTimer(timer);
      until = notice.until;
      timer = setTimer(hide, left);
    }
  }

  return { set, hide };
}
