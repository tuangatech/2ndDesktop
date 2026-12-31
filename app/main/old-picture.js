// The old picture stays while a scene loads again (v0.3, M-29 part 3; docs/platform/01 section 4). A page that is loaded again
// (a scene switch, or an option that says "Changing this loads the scene again", or a new city) paints its own blue for the
// second or two the scene needs to draw its first frame, and on the desktop that is a flat blue wallpaper. Before the load the
// main process takes a picture of the window; the new page gets it as its background until the scene has drawn (the page fades
// the new scene in over it, style.css `.switched`), and it is taken away a moment later. Plain Node: the window is given.

/** How long a picture may take: a hidden or paused page can give none, and the switch must not wait for it. */
export const CAPTURE_TIMEOUT_MS = 800;
/** How long the picture stays after the scene says it is ready: the page fades the scene in over 0.12 s (style.css). */
export const KEEP_AFTER_READY_MS = 600;
/** A scene that never says it is ready (it fails to start) does not keep the picture for ever. */
export const KEEP_AT_MOST_MS = 15_000;

const PREFIX = 'data:image/jpeg;base64,';

/**
 * The picture of the page as a JPEG data URL, or null when there is none (the page is hidden or covered and gives nothing, it
 * takes too long, or the answer is empty). Never throws.
 * @param {{webContents: {capturePage: () => Promise<{isEmpty: () => boolean, toJPEG: (quality: number) => Buffer}>}}} win
 * @param {{timeoutMs?: number}} [options]
 * @returns {Promise<string|null>}
 */
export async function takePicture(win, { timeoutMs = CAPTURE_TIMEOUT_MS } = {}) {
  let timer;
  try {
    const image = await Promise.race([
      win.webContents.capturePage(),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
    if (!image || image.isEmpty()) return null;
    const jpeg = image.toJPEG(85);
    return jpeg.length > 0 ? `${PREFIX}${jpeg.toString('base64')}` : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The style that puts the picture behind the scene: on `html` and `body`, whose own background (style.css) is the page's blue.
 * Null for anything that is not a JPEG data URL made here.
 * @param {unknown} picture
 * @returns {string|null}
 */
export function pictureStyle(picture) {
  if (typeof picture !== 'string' || !picture.startsWith(PREFIX)) return null;
  if (!/^[A-Za-z0-9+/=]+$/.test(picture.slice(PREFIX.length))) return null;
  return `html, body { background: url("${picture}") center / cover no-repeat !important; }`;
}
