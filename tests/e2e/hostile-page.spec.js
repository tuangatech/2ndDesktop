import { expect, test } from '@playwright/test';
import dgram from 'node:dgram';
import os from 'node:os';
import { launch } from './helpers.js';

// What the code of a scene can do in the page, tried from inside the page the scene runs in (docs/platform/02 section 3, the
// sandbox plan of DEC-168). A scene shares the page with the host's loop, so code run in the page's own world has the power of
// a scene. Each test is one thing a stranger's scene must not be able to do; it passes when the attempt fails.
//
// One of them is a hole that is open today: the page's own bridge is reachable (closed by the narrow bridge, step 6 of the
// plan). It is marked with `test.fail`: the test is expected to fail, and when the step that closes the hole lands the test
// passes, which Playwright reports as a failure, so the step removes the mark in the same change. That keeps this file the
// list of what is open and what is not.

let run;
test.beforeAll(async () => {
  run = await launch();
});
test.afterAll(async () => {
  await run?.close();
});

/** Runs `code` in the scene page's own world, like the code of a scene. */
const inPage = (code) => run.page.evaluate(code);

test('a scene cannot fetch an address outside the app', async () => {
  const result = await inPage(
    `fetch('https://example.com/').then(() => 'reached', () => 'refused')`,
  );
  expect(result).toBe('refused');
});

test('a scene cannot import a module from a web address', async () => {
  const result = await inPage(
    `import('https://example.com/x.js').then(() => 'loaded', () => 'refused')`,
  );
  expect(result).toBe('refused');
});

// The page's policy is read, not tried: Playwright evaluates in the page through the inspector, which is allowed to build
// code from a string whatever the policy says (`allowUnsafeEvalBlockedByCSP`), so `new Function` would work here and prove
// nothing. The shaders of PixiJS need no `unsafe-eval` (the `pixi.js/unsafe-eval` build, docs/platform/02 section 3). The
// policy is the header of the page's own answer (app/main/scene-protocol.js), read by the page itself.
test('the policy of the page allows no code from strings and no script but its own files', async () => {
  const policy = await inPage(
    `fetch(location.href).then((answer) => answer.headers.get('content-security-policy') ?? '')`,
  );
  const directive = (name) =>
    policy
      .split(';')
      .map((part) => part.trim().split(/\s+/))
      .find(([first]) => first === name)
      ?.slice(1);
  expect(directive('script-src')).toEqual(["'self'"]);
  // Nothing is allowed that a line does not name: no inline style, no frame, plug-in, form or <base>, one's own origin to talk to.
  expect(directive('default-src')).toEqual(["'none'"]);
  expect(directive('style-src')).toEqual(["'self'"]);
  expect(directive('connect-src')).toEqual(["'self'"]);
  for (const name of ['frame-src', 'object-src', 'form-action', 'base-uri'])
    expect(directive(name), name).toEqual(["'none'"]);
  expect(
    await inPage(`document.querySelector('meta[http-equiv="Content-Security-Policy"]')`),
  ).toBeNull();
});

test('the page has the origin of its scene and reaches no other scene and no file outside its folder', async () => {
  expect(run.page.url()).toMatch(/^scene:\/\/[a-z][a-z0-9-]{2,31}\/index\.html\?/);
  const result = await inPage(`(async () => {
    const own = location.origin;
    const other = await fetch('scene://empty/index.html').then(() => 'reached', () => 'refused');
    const up = await fetch('/assets/..%2f..%2fpackage.json').then((answer) => answer.status, () => 'refused');
    const settings = await fetch('/settings.html').then((answer) => answer.status, () => 'refused');
    return { own, other, up, settings };
  })()`);
  expect(result.own).toMatch(/^scene:\/\/[a-z][a-z0-9-]{2,31}$/);
  // The scene id of this page is its host; another scene's page is another origin, which the policy does not allow.
  expect(result.other).toBe(result.own === 'scene://empty' ? 'reached' : 'refused');
  expect(result.up).toBe(404);
  expect(result.settings).toBe(404);
});

test('a scene cannot open a window or leave the page', async () => {
  const result = await inPage(`(async () => {
    const opened = window.open('https://example.com/') !== null;
    const before = location.href;
    location.href = 'https://example.com/';
    await new Promise((resolve) => setTimeout(resolve, 500));
    return { opened, moved: location.href !== before };
  })()`);
  expect(result).toEqual({ opened: false, moved: false });
});

test('a scene gets no permission and no service worker', async () => {
  const result = await inPage(`(async () => {
    const notification = typeof Notification === 'undefined' ? 'none' : await Notification.requestPermission();
    const position = await new Promise((resolve) =>
      navigator.geolocation.getCurrentPosition(() => resolve('given'), () => resolve('refused'), { timeout: 3000 }),
    );
    const worker = await navigator.serviceWorker
      .register('/sw.js')
      .then(() => 'registered', () => 'refused')
      .catch(() => 'refused');
    return { notification, position, worker };
  })()`);
  expect(result.notification).not.toBe('granted');
  expect(result.position).toBe('refused');
  expect(result.worker).toBe('refused');
});

test('a scene cannot set an inline style attribute', async () => {
  const color = await inPage(`(() => {
    const el = document.createElement('div');
    el.textContent = 'x';
    el.setAttribute('style', 'color: rgb(1, 2, 3)');
    document.body.append(el);
    const shown = getComputedStyle(el).color;
    el.remove();
    return shown;
  })()`);
  expect(color).not.toBe('rgb(1, 2, 3)');
});

test('a scene cannot start a download', async () => {
  // This listener comes after the app's own: it notes whether the download was already cancelled, then cancels it itself,
  // so that a failing run does not open a save dialog.
  await run.app.evaluate(({ session }) => {
    globalThis.downloads = [];
    session.defaultSession.on('will-download', (event) => {
      globalThis.downloads.push(event.defaultPrevented);
      event.preventDefault();
    });
  });
  await inPage(`(() => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['x'], { type: 'application/octet-stream' }));
    link.download = 'from-the-scene.bin';
    document.body.append(link);
    link.click();
    link.remove();
  })()`);
  await expect.poll(() => run.app.evaluate(() => globalThis.downloads)).toEqual([true]);
});

// Closed by step 6: the bridge of the host's loop is a property of the page, so any code in the page can call it.
test.fail('a scene cannot reach the bridge of the host', async () => {
  const names = await inPage(
    `typeof window.desktop2 === 'object' ? Object.keys(window.desktop2).length : 0`,
  );
  expect(names).toBe(0);
});

// WebRTC is not governed by the CSP (docs/platform/05, section 12). The page tries to send a datagram to a STUN server that is a socket
// of this test, on the loopback address and on this computer's address on the network.
const stunAddresses = () => [
  '127.0.0.1',
  ...Object.values(os.networkInterfaces())
    .flat()
    .filter((entry) => entry && entry.family === 'IPv4' && !entry.internal)
    .map((entry) => entry.address)
    .slice(0, 1),
];

// The constructor is taken from a frame the page makes, not from the page itself: the page's own is removed by the preload,
// and a scene that wants WebRTC would do this. What stops it is the window's WebRTC policy.
const attack = (port) => `(async () => {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  const Connection = frame.contentWindow.RTCPeerConnection;
  if (!Connection) return 'no constructor';
  const urls = ${JSON.stringify(stunAddresses())}.map((address) => 'stun:' + address + ':${port}');
  const pc = new Connection({ iceServers: [{ urls }] });
  pc.createDataChannel('x');
  await pc.setLocalDescription(await pc.createOffer());
  await new Promise((resolve) => setTimeout(resolve, 2500));
  pc.close();
  frame.remove();
  return 'tried';
})()`;

/** How many datagrams reach a socket of this test while `where` runs the attack. */
async function datagramsFrom(where) {
  const socket = dgram.createSocket('udp4');
  let count = 0;
  socket.on('message', () => count++);
  await new Promise((resolve) => socket.bind(0, '0.0.0.0', resolve));
  try {
    await where(socket.address().port);
  } finally {
    socket.close();
  }
  return count;
}

test.describe('WebRTC', () => {
  // The control: a plain window of the same app, which has none of the page's protection. If it cannot show a leak on this
  // computer, a count of zero from the scene's page means nothing, and the test says so.
  let control = 0;
  test.beforeAll(async () => {
    control = await datagramsFrom((port) =>
      run.app.evaluate(async ({ BrowserWindow }, code) => {
        const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
        try {
          await win.loadURL('about:blank');
          return await win.webContents.executeJavaScript(code);
        } finally {
          win.destroy();
        }
      }, attack(port)),
    );
  });

  test('a scene cannot send a datagram out through WebRTC, even with a constructor from a frame', async () => {
    test.skip(
      control === 0,
      'this computer cannot show a WebRTC leak, so a zero would prove nothing',
    );
    const count = await datagramsFrom((port) => inPage(attack(port)));
    expect(count).toBe(0);
  });
});

test('the page has no WebRTC constructor of its own', async () => {
  const names = await inPage(
    `['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel'].filter((name) => name in window)`,
  );
  expect(names).toEqual([]);
});

test('the connections of the page go to a proxy that refuses them', async () => {
  const rule = await run.app.evaluate(({ session }) =>
    session.defaultSession.resolveProxy('https://example.com/'),
  );
  expect(rule).toBe('SOCKS5 127.0.0.1:9');
  const loopback = await run.app.evaluate(({ session }) =>
    session.defaultSession.resolveProxy('http://127.0.0.1:8080/'),
  );
  expect(loopback).toBe('SOCKS5 127.0.0.1:9');
});
