// Reduce motion (docs/platform/01 section 7.4, DEC-9, DEC-134). The system's setting reaches the page as the CSS media
// feature `prefers-reduced-motion` (Windows "Show animations", macOS "Reduce motion"). While it is on, the host lowers the
// frame cap to two thirds (never below 10) and tells the scene, which draws the same picture, calmer.
// The host setting "follow the system, on, off" is not built yet; the system decides.
// Pure and small, so it is unit-tested without a page.

export const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
const LOWEST_REDUCED_FPS = 10;

/**
 * The frame cap of the page.
 * @param {{modeCap: number, sceneFps?: unknown, reduced: boolean, slowed?: boolean}} input  the cap of the mode (30 on
 *        the desktop, 60 in a window), the scene's `fps` from `scene.json`, whether motion is reduced, and whether the
 *        frame watchdog slowed the scene (half, never below 10; DEC-163)
 * @returns {number}
 */
export function frameCap({ modeCap, sceneFps, reduced, slowed = false }) {
  const asked = Number(sceneFps);
  let cap = Number.isFinite(asked) && asked > 0 ? Math.min(modeCap, asked) : modeCap;
  if (reduced) cap = Math.min(cap, Math.max(LOWEST_REDUCED_FPS, Math.round((cap * 2) / 3)));
  if (slowed) cap = Math.min(cap, Math.max(LOWEST_REDUCED_FPS, Math.round(cap / 2)));
  return cap;
}

/**
 * Follows the system's setting.
 * @param {((query: string) => {matches: boolean, addEventListener?: Function}) | undefined} matchMedia  the page's
 * @returns {{reduced: () => boolean, onChange: (callback: (reduced: boolean) => void) => void}}
 */
export function createMotion(matchMedia) {
  const query = typeof matchMedia === 'function' ? matchMedia(REDUCED_QUERY) : null;
  return {
    reduced: () => Boolean(query?.matches),
    onChange(callback) {
      query?.addEventListener?.('change', (event) => callback(Boolean(event.matches)));
    },
  };
}
