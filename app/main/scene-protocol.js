// The page of the scene is served from `scene://<id>/` (docs/platform/02 section 3, DEC-168 step 2): its own origin for every
// scene, the content policy as a response header and nothing but the built files of the page, never `file://`. The address of
// a file is decided here from the URL, so a page cannot ask for anything outside the folder of the built page. `resolve` and
// `headers` are plain Node and unit-tested; `serveScenePage` is the small part that touches Electron and the disk.
import fs from 'node:fs/promises';
import path from 'node:path';
import { isSceneId } from './scene-id.js';
import { pagePolicy } from './page-policy.js';

export const SCENE_SCHEME = 'scene';

/** The privileges of the scheme; it must be registered before the app is ready. `standard` and `secure` give the page a real origin. */
export const SCENE_SCHEME_PRIVILEGES = Object.freeze({
  scheme: SCENE_SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true },
});

/** The file types of the built page, each with the one type it is sent as. Anything else is refused. */
export const CONTENT_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
});

/**
 * Which file a request asks for.
 * @param {string} url
 * @param {{rendererDir: string, isScene?: (id: string) => boolean}} options  `isScene`: the ids this app serves
 * @returns {{file: string, type: string}|{status: number}}
 */
export function resolve(url, { rendererDir, isScene = isSceneId }) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { status: 400 };
  }
  if (parsed.protocol !== `${SCENE_SCHEME}:` || !isScene(parsed.hostname)) return { status: 404 };
  let pathname;
  try {
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    return { status: 400 };
  }
  // Only the page and its built assets: no other page of the app (settings.html), no folder, no listing.
  const parts = pathname.split('/').slice(1);
  const ok =
    pathname.length > 1 &&
    !pathname.includes('\\') &&
    !pathname.includes(':') && // on Windows a colon names a stream of a file (`x.js:stream.js`) or a drive
    !pathname.includes('\0') &&
    parts.every((part) => part !== '' && part !== '.' && part !== '..') &&
    (pathname === '/index.html' || (parts[0] === 'assets' && parts.length > 1));
  if (!ok) return { status: 404 };
  const type = CONTENT_TYPES[path.extname(pathname).toLowerCase()];
  if (!type) return { status: 404 };
  const file = path.join(rendererDir, ...parts);
  const inside = path.relative(rendererDir, file);
  if (inside.startsWith('..') || path.isAbsolute(inside)) return { status: 404 };
  return { file, type };
}

/** The headers of an answer: the type, the content policy on every file, no sniffing. */
export function headers(type) {
  return {
    'Content-Type': type,
    'Content-Security-Policy': pagePolicy(),
    'X-Content-Type-Options': 'nosniff',
  };
}

/**
 * Answers the requests of the `scene` scheme.
 * @param {import('electron').Protocol} protocol
 * @param {{rendererDir: string, isScene?: (id: string) => boolean, log?: (message: string) => void,
 *          readFile?: (file: string) => Promise<Buffer>}} options
 */
export function serveScenePage(
  protocol,
  { rendererDir, isScene, log = () => {}, readFile = fs.readFile },
) {
  protocol.handle(SCENE_SCHEME, async (request) => {
    const found = resolve(request.url, { rendererDir, isScene });
    if ('status' in found) {
      // The scheme and host of a refused address only: a path or a query may hold something private.
      log(
        `scene page refused (${found.status}): ${String(request.url).split('/').slice(0, 3).join('/')}`,
      );
      return new Response(null, { status: found.status });
    }
    try {
      return new Response(await readFile(found.file), { headers: headers(found.type) });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
}
