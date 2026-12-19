// The content policy of the scene's page, in one place (docs/platform/02 section 3). The built page gets it as a response
// header of the `scene://` protocol (app/main/scene-protocol.js); a development run, which the dev server answers, gets it as a
// meta tag from the Vite plugin (vite.config.js). Plain Node, so it is unit-tested.

/**
 * @param {{connect?: string}} [options]  the `connect-src` sources; the dev server needs its socket (a development run only)
 * @returns {string}
 */
export function pagePolicy({ connect = "'self'" } = {}) {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connect}`,
  ].join('; ');
}
