import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    // shots/ (and the old docs/screenshots/) is not in git (.gitignore): pictures and throwaway generator scripts of a single machine.
    ignores: [
      'dist/',
      'release/',
      'node_modules/',
      'assets/spritesheets/',
      'test-results/',
      'shots/',
      'docs/screenshots/',
      '.claude/worktrees/',
    ],
  },
  js.configs.recommended,
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: globals.node },
  },
  {
    files: ['app/main/preload.cjs', 'spikes/loader/preload.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
  },
  {
    // The loader spike (docs/platform/05, section 12): the page side runs in the browser.
    files: ['spikes/loader/runtime.js', 'spikes/loader/pack/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    // Playwright tests run code both in Node and inside the page (page.evaluate).
    files: [
      'tests/e2e/**/*.js',
      'scenes/*/tests/**/*.spec.js',
      'scripts/shot.mjs',
      'scripts/measure-alloc.mjs',
    ],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['app/page/**/*.js', 'scenes/**/*.js', 'templates/scene/**/*.js'],
    ignores: ['scenes/*/game/tank.js', 'scenes/*/tests/**', 'templates/scene/tests/**'],
    languageOptions: { globals: globals.browser },
  },
  {
    // The rules of scene code (`docs/platform/01` section 8.4, `docs/platform/02` section 8, DEC-133).
    // A scene never reads the clock itself: host.clock is the one source of time, so the manual clock and the seed of
    // tests and `npm run shot` work for every scene.
    // The tripwires: a scene has no network, no storage, no code from strings, no window of its own and no bridge; it gets
    // all of it through `host`. They catch honest mistakes and lazy attacks; they are not the boundary (the main process is).
    files: ['scenes/**/*.js', 'templates/scene/**/*.js'],
    ignores: ['scenes/*/tests/**', 'templates/scene/tests/**'],
    rules: {
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-globals': [
        'error',
        ...[
          'fetch',
          'XMLHttpRequest',
          'WebSocket',
          'WebSocketStream',
          'EventSource',
          'WebTransport',
        ].map((name) => ({
          name,
          message:
            'A scene has no network: ask the host (host.world, later host.data or host.net).',
        })),
        ...['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel'].map((name) => ({
          name,
          message:
            'A scene has no network, and WebRTC is not covered by the CSP (docs/platform/02 section 3).',
        })),
        ...['localStorage', 'sessionStorage', 'indexedDB', 'caches', 'cookieStore'].map((name) => ({
          name,
          message: 'Save through host.record (a scene keeps no storage of its own).',
        })),
        ...['Worker', 'SharedWorker', 'importScripts'].map((name) => ({
          name,
          message: 'A scene runs no workers in contract v0.',
        })),
        ...[
          'open',
          'close',
          'location',
          'history',
          'opener',
          'parent',
          'top',
          'postMessage',
          'alert',
          'confirm',
          'prompt',
        ].map((name) => ({
          name,
          message: 'A scene has no window control; the host owns the page.',
        })),
        { name: 'desktop2', message: "The bridge is the host's; a scene uses only host." },
        { name: 'Function', message: 'No code from strings.' },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?!pixi\\.js$)[^.]',
              message:
                'A scene imports only pixi.js and relative files (its own folder and shared/).',
            },
            {
              regex: '(^|/)(app|tests|scripts|node_modules)/',
              message:
                'A scene imports nothing of the host, the tests or the scripts: it gets the host through host.',
            },
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        ...['window', 'globalThis', 'self'].flatMap((object) => [
          {
            object,
            property: 'desktop2',
            message: "The bridge is the host's; a scene uses only host.",
          },
          { object, property: 'fetch', message: 'A scene has no network.' },
          { object, property: 'open', message: 'A scene has no window control.' },
          { object, property: 'location', message: 'A scene has no window control.' },
          { object, property: 'localStorage', message: 'Save through host.record.' },
          { object, property: 'sessionStorage', message: 'Save through host.record.' },
        ]),
        { object: 'navigator', property: 'sendBeacon', message: 'A scene has no network.' },
        { object: 'document', property: 'cookie', message: 'A scene keeps no storage of its own.' },
        { object: 'document', property: 'location', message: 'A scene has no window control.' },
        {
          object: 'Date',
          property: 'now',
          message: 'Use host.clock.now() (a scene never reads the clock).',
        },
        {
          object: 'performance',
          property: 'now',
          message: 'Use host.clock.now() or the dt given to update().',
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'Use host.clock.now() (a scene never reads the clock).',
        },
        {
          selector: 'ImportExpression',
          message: 'No import(): a scene is one module and its files, loaded by the host.',
        },
      ],
    },
  },
  {
    // The pure part of a scene (the tank's contents): Node globals only, so a stray document or window is an error (a later server reuses them).
    files: ['scenes/*/game/tank.js'],
    languageOptions: { globals: globals.node },
  },
];
