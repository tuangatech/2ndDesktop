// The HTML laid over the canvas in window mode: toast messages and the first-launch hint.
// Desktop mode shows no HTML at all: the tray menu carries the same information. A fish has no label and no name
// (DEC-71): a click on a fish is only a wiggle.
import './hud.css';

// The HTML of the tank: a message and the first-launch hint.
const MARKUP = `
  <div id="toast" role="status"></div>
  <div id="hint" role="note">
    Click the water to feed the fish. Find the fish icon in your tray
    (menu bar) to move the tank onto your desktop. Turn on Launch at login in Settings (open it from the tray menu) to keep it there.
  </div>
`;

/**
 * @param {{scene: import('../view/TankScene.js').TankScene,
 *          repository: import('../game/repo/TankRepository.js').TankRepository,
 *          root: HTMLElement}} options  root: the element the host gives to the scene for HTML (host.ui.root)
 */
export function createHud({ scene, repository, root }) {
  root.innerHTML = MARKUP;
  const $ = (id) => root.querySelector(`#${id}`);
  const toastEl = $('toast');

  // The first-launch hint stays until the first successful feed; fishtank.js then marks it shown.
  const hintEl = $('hint');
  const refreshHint = () => hintEl.classList.toggle('show', !repository.getState().tank.hintShown);
  repository.subscribe(refreshHint);
  refreshHint();

  // Toasts fade after 2 seconds.
  let toastTimer = 0;
  const toast = (text) => {
    if (!text) return;
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2000);
  };
  scene.onMessage = toast;
}
