// The daily usage ping in the running app (docs/platform/07), against a local server: what really goes out through
// Electron, which the unit tests (tests/host/usage-ping.test.js) cannot show.
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { launch } from './helpers.js';

test('sends one ping with a generic user agent and no cookies, and remembers the day', async () => {
  const seen = [];
  const server = http.createServer((request, response) => {
    let text = '';
    request.on('data', (chunk) => (text += chunk));
    request.on('end', () => {
      seen.push({ method: request.method, headers: request.headers, body: JSON.parse(text) });
      response.writeHead(204, { 'set-cookie': 'track=1' }).end();
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const run = await launch({
    env: {
      DESKTOP2_PING_URL: `http://127.0.0.1:${server.address().port}/v1/ping`,
      DESKTOP2_PING_DELAY_MS: '200',
    },
  });
  try {
    await expect.poll(() => seen.length).toBe(1);
    const [{ method, headers, body }] = seen;
    expect(method).toBe('POST');
    expect(headers['user-agent']).toBe('2ndDesktop');
    expect(headers['content-type']).toBe('application/json');
    expect(headers.cookie).toBeUndefined();
    expect(body).toMatchObject({ v: 1, scene: 'fishtank', mode: 'window', firstThisMonth: true });
    expect(Object.keys(body).sort()).toEqual([
      'app',
      'firstThisMonth',
      'id',
      'mode',
      'os',
      'scene',
      'v',
    ]);
    const file = path.join(run.dir, 'ping.json');
    await expect
      .poll(() => JSON.parse(fs.readFileSync(file, 'utf8')))
      .toMatchObject({ id: body.id, sentDay: expect.any(String) });
  } finally {
    await run.close();
    server.closeAllConnections();
    server.close();
  }
});
