// The tripwires of scene code in eslint.config.js (DEC-133, docs/platform/02 section 8): each line below must be refused in
// a scene and allowed in the host page, so a rule that is dropped or loosened by mistake fails here.
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();

/** The rule ids ESLint reports for `code` as if it were the file `filePath`. */
async function rulesFor(code, filePath) {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map((message) => message.ruleId);
}

const SCENE = 'scenes/lint-probe/index.js';
// The rules that are the tripwires; a line caught only by another rule (no-undef, no-unused-vars) does not count.
const TRIPWIRES = new Set([
  'no-eval',
  'no-implied-eval',
  'no-new-func',
  'no-restricted-globals',
  'no-restricted-imports',
  'no-restricted-properties',
  'no-restricted-syntax',
]);
const HOST = 'app/page/lint-probe.js';

const refused = {
  fetch: "fetch('https://example.com');",
  'window.fetch': "window.fetch('https://example.com');",
  XMLHttpRequest: 'new XMLHttpRequest();',
  WebSocket: "new WebSocket('wss://example.com');",
  EventSource: "new EventSource('/events');",
  RTCPeerConnection: 'new RTCPeerConnection();',
  'navigator.sendBeacon': "navigator.sendBeacon('/x', 'y');",
  localStorage: "localStorage.setItem('a', 'b');",
  'window.localStorage': "window.localStorage.setItem('a', 'b');",
  indexedDB: "indexedDB.open('a');",
  'document.cookie': "document.cookie = 'a=b';",
  eval: "eval('1');",
  'new Function': "new Function('return 1');",
  'string setTimeout': "setTimeout('alert(1)', 10);",
  'import()': "import('./other.js');",
  Worker: "new Worker('./w.js');",
  'window.open': "window.open('https://example.com');",
  location: 'location.reload();',
  'the bridge': 'window.desktop2.windowClose();',
  'the bare bridge': 'desktop2.windowClose();',
  'an npm package': "import x from 'lodash';\nx();",
  'a Node module': "import fs from 'node:fs';\nfs.readFileSync('a');",
  'the host': "import { createClock } from '../../app/page/clock.js';\ncreateClock();",
  'the tests': "import { launch } from '../../tests/e2e/helpers.js';\nlaunch();",
  'Date.now': 'Date.now();',
};

describe('scene lint tripwires', () => {
  for (const [what, code] of Object.entries(refused)) {
    it(`refuses ${what} in a scene`, async () => {
      expect((await rulesFor(code, SCENE)).filter((id) => TRIPWIRES.has(id))).not.toEqual([]);
    });
  }

  it('allows what a scene needs: pixi.js, its own files, shared/, a canvas and timers', async () => {
    const code = [
      "import { Container } from 'pixi.js';",
      "import { makeRng } from '../../shared/rng.js';",
      "import { startState } from './state.js';",
      "const canvas = document.createElement('canvas');",
      'setTimeout(() => {}, 10);',
      'export default (host) => [new Container(), makeRng(1), startState(), canvas, host.clock.now()];',
    ].join('\n');
    expect(await rulesFor(code, SCENE)).toEqual([]);
  });

  it('leaves the host page alone (the tripwires are for scenes only)', async () => {
    expect(await rulesFor('window.desktop2.windowClose();\nlocation.reload();', HOST)).toEqual([]);
  });
});
