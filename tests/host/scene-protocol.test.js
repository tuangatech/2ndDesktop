import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { pagePolicy } from '../../app/main/page-policy.js';
import { CONTENT_TYPES, headers, resolve, serveScenePage } from '../../app/main/scene-protocol.js';

const rendererDir = path.resolve(path.sep, 'app', 'dist', 'renderer');
const ask = (url) => resolve(url, { rendererDir });

describe('which file a scene page request asks for', () => {
  it('serves the page and its built assets, whatever the query', () => {
    expect(ask('scene://fishtank/index.html?mode=window&gen=3')).toEqual({
      file: path.join(rendererDir, 'index.html'),
      type: CONTENT_TYPES['.html'],
    });
    expect(ask('scene://fishtank/assets/main-abc.js')).toEqual({
      file: path.join(rendererDir, 'assets', 'main-abc.js'),
      type: CONTENT_TYPES['.js'],
    });
    expect(ask('scene://farmhouse/assets/nunito-400.woff2').type).toBe(CONTENT_TYPES['.woff2']);
  });

  it('refuses a way out of the folder, however it is written', () => {
    for (const url of [
      'scene://fishtank/assets/../../package.json',
      'scene://fishtank/assets/%2e%2e/%2e%2e/package.json',
      'scene://fishtank/assets/..%2f..%2fpackage.json',
      'scene://fishtank/assets/..%5c..%5cpackage.json',
      'scene://fishtank/assets/a%00.js',
      'scene://fishtank/assets//main.js',
      'scene://fishtank/assets/%zz.js',
      'scene://fishtank/assets/x.js:stream.js',
      'scene://fishtank/assets/C:/x.js',
      'scene://fishtank/assets/index.html::$DATA',
    ]) {
      expect(ask(url), url).toHaveProperty('status');
    }
  });

  it('refuses the other pages, a folder, an unknown type and an unknown scene', () => {
    expect(ask('scene://fishtank/settings.html')).toEqual({ status: 404 });
    expect(ask('scene://fishtank/')).toEqual({ status: 404 });
    expect(ask('scene://fishtank/assets')).toEqual({ status: 404 });
    expect(ask('scene://fishtank/assets/')).toEqual({ status: 404 });
    expect(ask('scene://fishtank/assets/tool.exe')).toEqual({ status: 404 });
    expect(ask('scene://fishtank/assets/notes')).toEqual({ status: 404 });
    expect(ask('scene://Fish_Tank/index.html')).toEqual({ status: 404 });
    expect(ask('file:///app/dist/renderer/index.html')).toEqual({ status: 404 });
    expect(ask('not a url')).toEqual({ status: 400 });
    expect(
      resolve('scene://other/index.html', { rendererDir, isScene: (id) => id === 'fishtank' }),
    ).toEqual({
      status: 404,
    });
  });
});

describe('the answer', () => {
  it('has the type, the content policy and no sniffing', () => {
    expect(headers('text/html')).toEqual({
      'Content-Type': 'text/html',
      'Content-Security-Policy': pagePolicy(),
      'X-Content-Type-Options': 'nosniff',
    });
  });

  it('answers 404 for a refused address and for a file that is not there, and logs only the host', async () => {
    let handler;
    const lines = [];
    serveScenePage(
      { handle: (_scheme, fn) => (handler = fn) },
      {
        rendererDir,
        log: (line) => lines.push(line),
        readFile: async () => {
          throw new Error('missing');
        },
      },
    );
    const refused = await handler({ url: 'scene://fishtank/settings.html?secret=1' });
    expect(refused.status).toBe(404);
    expect(lines).toEqual(['scene page refused (404): scene://fishtank']);
    const missing = await handler({ url: 'scene://fishtank/assets/gone.js' });
    expect(missing.status).toBe(404);
  });

  it('sends a file as it is read', async () => {
    let handler;
    serveScenePage(
      { handle: (_scheme, fn) => (handler = fn) },
      { rendererDir, readFile: async () => Buffer.from('console.log(1)') },
    );
    const answer = await handler({ url: 'scene://fishtank/assets/main.js' });
    expect(answer.status).toBe(200);
    expect(answer.headers.get('content-type')).toBe(CONTENT_TYPES['.js']);
    expect(await answer.text()).toBe('console.log(1)');
  });
});
