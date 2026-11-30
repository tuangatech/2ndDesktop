import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';

// The update check (v0.3 V3): the app reads the version line of an update file once a day and shows "Version x is
// available" in the tray menu. The tests point the check at a small local server (DESKTOP2_UPDATE_URL, which an
// installed release ignores) and read the tray menu through the template the tray would show. The real address is
// never used here, and a run without that variable makes no request by itself.

/** A server that answers with `body` and counts the requests it gets. */
async function feedServer(body) {
  const seen = [];
  const headers = [];
  const server = http.createServer((request, response) => {
    seen.push(request.url);
    headers.push(request.headers);
    response.setHeader('content-type', 'text/yaml');
    response.end(body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}/latest.yml`,
    seen,
    headers,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

const trayLabels = (run) =>
  run.app.evaluate(async () =>
    (await globalThis.__desktop2Test.menuTemplate()).map((item) => item.label).filter(Boolean),
  );

// The items of the Help submenu of the tray (V6d: the update preference itself is in the Settings window, not in the tray).
const helpLabels = (run) =>
  run.app.evaluate(async () =>
    (await globalThis.__desktop2Test.menuTemplate())
      .find((item) => item.label === 'Help')
      .submenu.map((item) => item.label),
  );

const withFeed = (url) => ({ DESKTOP2_UPDATE_URL: url, DESKTOP2_UPDATE_DELAY_MS: '200' });

test('a newer version in the update file shows in the tray menu, with a fixed text', async () => {
  const feed = await feedServer(
    'version: 9.9.9\nfiles:\n  - url: https://evil.example/a.exe\nreleaseDate: now\n',
  );
  const run = await launch({ env: withFeed(feed.url) });
  try {
    await expect
      .poll(() => trayLabels(run), { timeout: 15_000 })
      .toContain('Version 9.9.9 is available');
    const labels = await trayLabels(run);
    expect(await helpLabels(run)).toContain('Check for updates...');
    expect(labels).not.toContain('Tell me about updates');
    expect(labels.filter((label) => /evil/.test(label))).toEqual([]);
    expect(feed.seen).toEqual(['/latest.yml']);
    // The request says who asks the way docs/platform/02 6.5 promises: the app's name and version, a fixed language.
    const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
    expect(feed.headers[0]['user-agent']).toBe(`2ndDesktop/${version}`);
    expect(feed.headers[0]['accept-language']).toBe('en-US');
    expect(feed.headers[0].cookie).toBeUndefined();
    const kept = JSON.parse(fs.readFileSync(path.join(run.dir, 'update.json'), 'utf8'));
    expect(kept.latest).toBe('9.9.9');
  } finally {
    await run.close();
    await feed.close();
  }
});

test('a version that is not newer, or a file that is not a version, shows nothing', async () => {
  for (const body of ['version: 0.0.1\n', 'version: Click here to update!\n']) {
    const feed = await feedServer(body);
    const run = await launch({ env: withFeed(feed.url) });
    try {
      await expect.poll(() => feed.seen.length, { timeout: 15_000 }).toBe(1);
      expect((await trayLabels(run)).filter((label) => /available/.test(label))).toEqual([]);
    } finally {
      await run.close();
      await feed.close();
    }
  }
});

test('with "Tell me about updates" off the app makes no request and shows no notice', async () => {
  const feed = await feedServer('version: 9.9.9\n');
  const dataDir = makeDataDir();
  fs.writeFileSync(path.join(dataDir, 'settings.json'), JSON.stringify({ updateCheck: false }));
  const run = await launch({ dataDir, env: withFeed(feed.url) });
  try {
    expect(await trayLabels(run)).not.toContain('Tell me about updates');
    // The check is due 200 ms after the start; wait well past that.
    await new Promise((resolve) => setTimeout(resolve, 2000));
    expect(feed.seen).toEqual([]);
    expect((await trayLabels(run)).filter((label) => /available/.test(label))).toEqual([]);
  } finally {
    await run.close();
    await feed.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('without the variable a run from source makes no request by itself', async () => {
  const run = await launch();
  try {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(fs.existsSync(path.join(run.dir, 'update.json'))).toBe(false);
  } finally {
    await run.close();
  }
});
