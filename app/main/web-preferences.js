// The web preferences every window of the host has (docs/platform/02 section 2): a sandboxed page, with its own world for
// the preload script and no Node. One place, so a window added later cannot leave one of the three out; `extra` adds what
// that window needs (a preload, no spell checker) and can never take one of the three away. Plain Node, so it is unit-tested.

/**
 * @param {Record<string, unknown>} [extra]  the window's own preferences (`preload`, `spellcheck`, ...)
 * @returns {Record<string, unknown>}
 */
export function secureWebPreferences(extra = {}) {
  return { ...extra, sandbox: true, contextIsolation: true, nodeIntegration: false };
}
