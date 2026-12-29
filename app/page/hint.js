// The first-launch hint: how to put the scene on the desktop and keep it there, at the bottom of the window. The host
// shows it for every scene; a scene may give one line of its own in front (`hint` in scene.json), written as plain text.
// Window mode only: desktop mode shows no HTML and the tray menu carries the same. It stays until the player first uses
// the scene (a click, an action of the scene in the tray, a double click on the desktop) and then does not come back for
// this run of the app. The main
// process remembers that: every scene is a page of an origin of its own, so the page's storage would forget it at a switch.

export const TRAY_HINT =
  'Find the “2” icon in your tray (menu bar) to show this on your desktop. Turn on Launch at login in Settings (open it from the tray menu) to keep it there.';

/** The words of the hint: the scene's own line, if it has one, and then the host's. */
export function hintText(sceneLine) {
  const own = typeof sceneLine === 'string' ? sceneLine.trim() : '';
  return own ? `${own} ${TRAY_HINT}` : TRAY_HINT;
}

/**
 * @param {{element: HTMLElement, sceneLine?: string, answered?: boolean, onAnswer?: () => void}} options
 *        `answered`: the player used a scene earlier in this run; `onAnswer` tells the main process that they have now
 */
export function createHint({ element, sceneLine, answered = false, onAnswer = () => {} }) {
  let done = answered;
  element.textContent = hintText(sceneLine);
  element.classList.toggle('show', !done);
  return {
    /** The player has used the scene: the hint goes and stays away. */
    answer() {
      if (done) return;
      done = true;
      element.classList.remove('show');
      onAnswer();
    },
  };
}
