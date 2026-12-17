// The sound rule (DEC-9, DEC-25, DEC-40; docs/platform/02 section 7.1, DEC-147): a scene makes a sound only as an answer
// to something the player did. The page's sound engine already plays only when the scene asks, but the scene shares that
// page, so the rule lives here, in the main process: the scene's web contents are muted (`setAudioMuted`) except for a few
// seconds after a player action the main process saw itself, and always while the player has Sound off. An `AudioContext`
// the scene made on its own is muted with the rest.
//
// The three signals of DEC-40: a mouse-down (or a touch) in the scene's window (`input-event`), a key in it
// (`before-input-event`), and a scene action from the tray or the menu bar (main.js calls `opened('menu')`).
// Plain Node, so it is unit-tested (tests/host/sound-gate.test.js).

/** How long the scene may sound after an action: a splash and its fall-off fit, a tune does not. */
export const SOUND_WINDOW_MS = 3000;

/** The input events that are an action of the player (Electron's `InputEvent.type`). */
const POINTER_DOWN = new Set(['mouseDown', 'touchStart', 'gestureTapDown']);
const KEY_DOWN = new Set(['keyDown', 'rawKeyDown']);

/**
 * @param {object} options
 * @param {() => boolean} options.soundOn  the player's Sound setting
 * @param {(line: string) => void} [options.log]
 * @param {number} [options.windowMs]
 * @param {() => number} [options.now]
 * @param {(fn: () => void, ms: number) => any} [options.setTimer]
 * @param {(timer: any) => void} [options.clearTimer]
 */
export function createSoundGate({
  soundOn,
  log = () => {},
  windowMs = SOUND_WINDOW_MS,
  now = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  let contents = null; // the scene's web contents as it is now
  let openUntil = 0;
  let timer = null;
  const watched = new WeakSet();

  const isOpen = () => now() < openUntil;
  const apply = () => {
    if (!contents || contents.isDestroyed?.()) return;
    const muted = !(soundOn() && isOpen());
    if (contents.isAudioMuted?.() !== muted) contents.setAudioMuted(muted);
  };

  /** A player action: the scene may sound for `windowMs` from now (a later action makes it longer). */
  function opened(reason) {
    // With Sound off an action opens nothing: turning Sound on later does not let an old action through.
    if (!soundOn()) return reason;
    openUntil = now() + windowMs;
    if (timer) clearTimer(timer);
    timer = setTimer(() => {
      timer = null;
      apply();
    }, windowMs + 5);
    apply();
    return reason;
  }

  return {
    opened,
    /**
     * The scene's web contents: muted at once, and its own mouse-downs and keys open the gate. Called for every page load
     * (a reload or a mode switch); the listeners are added once per web contents.
     */
    attach(target) {
      contents = target;
      apply();
      if (watched.has(target)) return;
      watched.add(target);
      target.on('input-event', (_event, input) => {
        if (contents === target && POINTER_DOWN.has(input?.type)) opened('pointer');
      });
      target.on('before-input-event', (_event, input) => {
        if (contents === target && KEY_DOWN.has(input?.type) && !input.isAutoRepeat) opened('key');
      });
      log('sound: the scene is muted except just after a player action');
    },
    /** The Sound setting changed: off mutes at once, on waits for the next action. */
    settingChanged: apply,
    /** For tests and the diagnostics. */
    state: () => ({ open: isOpen(), muted: contents ? contents.isAudioMuted?.() === true : true }),
  };
}
