// Reduce motion (docs/platform/01 section 7.4, DEC-9, DEC-134). The system's setting reaches the page as the CSS media
// feature `prefers-reduced-motion` (Windows "Show animations", macOS "Reduce motion"). While it is on, the host lowers the
// frame cap to two thirds (never below 10) and tells the scene, which draws the same picture, calmer.
// The host setting "follow the system, on, off" is not built yet; the system decides.
// Pure and small, so it is unit-tested without a page.

export const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
const LOWEST_REDUCED_FPS = 10;

/**
 * The frame cap of the page.
 * @param {{modeCap: number, sceneFps?: unknown, reduced: boolean}} input  the cap of the mode (30 on the desktop, 60 in a
 *        window), the scene's `fps` from `scene.json`, and whether motion is reduced
 * @returns {number}
 */
export function frameCap({ modeCap, sceneFps, reduced }) {
  const asked = Number(sceneFps);
  const base = Number.isFinite(asked) && asked > 0 ? Math.min(modeCap, asked) : modeCap;
  if (!reduced) return base;
  return Math.min(base, Math.max(LOWEST_REDUCED_FPS, Math.round((base * 2) / 3)));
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
