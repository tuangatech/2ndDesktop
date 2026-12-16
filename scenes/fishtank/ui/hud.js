// The HTML laid over the canvas in window mode: the first-launch hint.
// Desktop mode shows no HTML at all: the tray menu carries the same information. A fish has no label and no name
// (DEC-71): a click on a fish is only a wiggle.
import './hud.css';

// The HTML of the tank: the first-launch hint.
const MARKUP = `
  <div id="hint" role="note">
    Click the water to feed the fish. Find the fish icon in your tray
    (menu bar) to move the tank onto your desktop. Turn on Launch at login in Settings (open it from the tray menu) to keep it there.
  </div>
`;

/**
 * @param {{tank: ReturnType<typeof import('../game/tank.js').createTank>,
 *          root: HTMLElement}} options  root: the element the host gives to the scene for HTML (host.ui.root)
 */
export function createHud({ tank, root }) {
  root.innerHTML = MARKUP;
  const $ = (id) => root.querySelector(`#${id}`);

  // The first-launch hint stays until the first flake is dropped.
  const hintEl = $('hint');
  const refreshHint = () => hintEl.classList.toggle('show', !tank.isHintShown());
  tank.subscribe(refreshHint);
  refreshHint();
}
