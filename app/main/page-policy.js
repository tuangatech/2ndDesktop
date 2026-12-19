// The content policy of the scene's page, in one place (docs/platform/02 section 3). The built page gets it as a response
// header of the `scene://` protocol (app/main/scene-protocol.js); a development run, which the dev server answers, gets it as a
// meta tag from the Vite plugin (vite.config.js). Plain Node, so it is unit-tested.

/**
 * Nothing is allowed unless a line names it: the page's own files, and pictures and sounds made at run time (`blob:`, `data:`
 * for a picture). No code from a string, no inline script and no inline style (a style is a file, or set through the DOM, which a
 * policy allows), no frame, no plug-in, no form, no `<base>`, and a connection only to the page's own origin.
 * @param {{dev?: boolean}} [options]  a development run: the dev server's socket, and the inline styles its hot reload writes
 * @returns {string}
 */
export function pagePolicy({ dev = false } = {}) {
  return [
    "default-src 'none'",
    "script-src 'self'",
    dev ? "style-src 'self' 'unsafe-inline'" : "style-src 'self'",
    "img-src 'self' blob: data:",
    "media-src 'self' blob:",
    "font-src 'self'",
    dev ? "connect-src 'self' ws://localhost:5173 http://localhost:5173" : "connect-src 'self'",
    "worker-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
  ].join('; ');
}
