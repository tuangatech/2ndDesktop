// Every channel a page can call in the main process, in one table: who may call it, how its arguments are checked, and how
// often (docs/platform/02 section 4, "Who is asking"). `registerChannels` is the only place main.js registers a handler of
// a page's call, so a channel without a row cannot be answered and a row without a handler fails at start. The two answers to
// a request (`kind: 'reply'`) are listened for only while main waits for them, by the code that asked (main.js), and that
// listener checks that the answer comes from the window it asked; they are rows here so the table is the whole list.
// Plain Node, so it is unit-tested (tests/host/ipc-channels.test.js).
import { limitHandler, pageLine } from './log-file.js';

/**
 * Who may call:
 * - `scene`: a page the main process assigned a scene to before it loaded (app/main/scene-binding.js). The window of the
 *   scene, also the old one during a mode switch, whose late save must still reach its record.
 * - `sceneWindow`: only the scene's window as it is now (`controller.getWindow()`).
 * - `settings`: the Settings window (`preload-settings.cjs`).
 * - `report`: the error report window (`preload-report.cjs`).
 */
export const SENDERS = Object.freeze(['scene', 'sceneWindow', 'settings', 'report']);

/** The checks of the arguments: each gives the arguments the handler gets, or null to refuse the call. */
export const ARGS = Object.freeze({
  /** No argument is used, or the handler checks its own (the note of the row says where). */
  asSent: (args) => args,
  /** One line of text from the page, cut to `max` characters and cleaned (`pageLine`), whatever the preload did. */
  text: (max) => (args) => [pageLine(args[0], max)],
  /** One finite number; anything else is refused. */
  finite: (args) => (typeof args[0] === 'number' && Number.isFinite(args[0]) ? [args[0]] : null),
  /** One yes or no: only `true` is yes. */
  yes: (args) => [args[0] === true],
  /** One plain object (not null, an array or a class instance); what is inside is for the handler to check. */
  plainObject: (args) => {
    const [value] = args;
    const plain =
      value !== null &&
      typeof value === 'object' &&
      (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
    return args.length === 1 && plain ? [value] : null;
  },
  /** Exactly `count` texts, each no longer than `max` characters; the handler checks what they say. */
  texts: (count, max) => (args) =>
    args.length === count && args.every((item) => typeof item === 'string' && item.length <= max)
      ? args
      : null,
});

const MISSING_RECORD = Object.freeze({ status: 'missing' });

/**
 * One row per channel. `kind`: `handle` (an `invoke` with an answer), `on` (a `send`) or `reply` (above). `refused`: the
 * answer of a `handle` that is refused (wrong sender or arguments). `perSecond`: the rate limit of an `on` (`limitHandler`:
 * the calls over it are left out with one line of count; `keepNewest` keeps the last one of a burst); null is no limit.
 * @type {Readonly<Record<string, Readonly<{kind: 'handle'|'on'|'reply', from: string, args: (args: unknown[]) => unknown[]|null,
 *   refused?: unknown, perSecond?: number|null, keepNewest?: boolean, what?: string, note: string}>>}
 */
export const CHANNELS = Object.freeze({
  // The scene's page (preload.cjs, `window.desktop2`).
  'app:info': row('handle', 'scene', ARGS.asSent, { refused: null, note: 'no argument' }),
  'settings:get': row('handle', 'scene', ARGS.asSent, {
    refused: null,
    note: 'no argument; answered for the scene assigned to the page',
  }),
  'weather:table': row('handle', 'scene', ARGS.asSent, {
    refused: null,
    note: 'no argument; only a scene with the weather grant gets rows (weatherTableFor)',
  }),
  'quotes:table': row('handle', 'scene', ARGS.asSent, {
    refused: null,
    note: 'no argument; only a scene with the quotes grant gets prices and holdings (quotesFor)',
  }),
  'record:load': row('handle', 'scene', ARGS.asSent, {
    refused: MISSING_RECORD,
    note: 'the generation; a call of an older load reaches no record (scene-binding.js)',
  }),
  'record:save': row('on', 'scene', ARGS.asSent, {
    perSecond: 60,
    keepNewest: true,
    what: 'record saves',
    note: 'the record and the generation; JSON and size checked by the store (records.queue)',
  }),
  'record:keep-copy': row('on', 'scene', ARGS.asSent, {
    perSecond: 5,
    what: 'record copies',
    note: 'the record and the generation; checked by the store (records.keepCopy)',
  }),
  'window:minimize': row('on', 'scene', ARGS.asSent, { note: 'no argument' }),
  'window:close': row('on', 'scene', ARGS.asSent, { note: 'no argument' }),
  'menu:open': row('on', 'scene', ARGS.asSent, { note: 'no argument; the menu is built by main' }),
  'scene:ready': row('on', 'sceneWindow', ARGS.asSent, {
    note: 'the scene name, used only if a string, cut to 40 characters',
  }),
  'scene:failed': row('on', 'sceneWindow', ARGS.asSent, {
    perSecond: 5,
    note: 'the generation; counted as a dead page, only for the scene that is the chosen one',
  }),
  'diag:activity': row('on', 'sceneWindow', ARGS.asSent, {
    note: 'no argument; counts a minute of use',
  }),
  'hint:answered': row('on', 'sceneWindow', ARGS.asSent, {
    note: 'no argument; the first-launch hint stays away until the app is started again',
  }),
  'diag:visibility': row('on', 'scene', ARGS.text(20), { perSecond: 20 }),
  'diag:fps': row('on', 'scene', ARGS.finite, { perSecond: 20 }),
  'diag:error': row('on', 'scene', ARGS.text(2000), { perSecond: 20 }),
  'diag:note': row('on', 'scene', ARGS.text(2000), { perSecond: 20 }),
  'scene:menu': row('reply', 'sceneWindow', ARGS.asSent, {
    note: 'the lines and items of the tray menu; cleaned by sanitizeSceneMenu',
  }),
  'scene:saved': row('reply', 'sceneWindow', ARGS.asSent, { note: 'no argument' }),

  // The Settings window (preload-settings.cjs, `window.desktop2Settings`).
  'settings-window:state': row('handle', 'settings', ARGS.asSent, {
    refused: null,
    note: 'no argument',
  }),
  'settings-window:set': row('handle', 'settings', ARGS.asSent, {
    refused: null,
    note: 'a key and a value; applySetting changes only the keys it knows, with values of their type',
  }),
  'settings-window:scene-option': row('handle', 'settings', ARGS.asSent, {
    refused: null,
    note: 'an id and a value; checked against the manifest (changeSceneOption)',
  }),
  'settings-window:scene-reset': row('handle', 'settings', ARGS.asSent, {
    refused: null,
    note: 'no argument',
  }),
  'settings-window:market-key': row('handle', 'settings', ARGS.texts(2, 400), {
    refused: null,
    note: 'the key ID and the secret, two texts; checked again by checkKey, never sent back (market/settings.js)',
  }),
  'settings-window:market-key-remove': row('handle', 'settings', ARGS.asSent, {
    refused: null,
    note: 'no argument',
  }),
  'settings-window:market-change': row('handle', 'settings', ARGS.plainObject, {
    refused: null,
    note: 'one change of the holdings or the references, an object; its fields are checked by changeStored',
  }),
  'settings-window:check': row('handle', 'settings', ARGS.asSent, {
    refused: null,
    note: 'no argument; one check at a time',
  }),
  'settings-window:download': row('on', 'settings', ARGS.asSent, {
    note: 'no argument; one fixed address',
  }),
  'settings-window:city-search': row('handle', 'settings', ARGS.asSent, {
    refused: null,
    note: 'the typed text; cut and checked by the search (citySearch.search)',
  }),
  'settings-window:city': row('handle', 'settings', ARGS.asSent, {
    refused: null,
    note: 'the number of a result of the last search (citySearch.pick); the page never writes a place',
  }),
  'settings-window:city-guess': row('handle', 'settings', ARGS.asSent, {
    refused: null,
    note: 'no argument; only with no city chosen and a scene that reads the weather',
  }),
  'settings-window:open-meteo': row('on', 'settings', ARGS.asSent, {
    note: 'no argument; one fixed address',
  }),
  'settings-window:diagnostics': row('handle', 'settings', ARGS.asSent, {
    refused: false,
    note: 'no argument',
  }),
  'settings-window:report': row('on', 'settings', ARGS.asSent, { note: 'no argument' }),
  'settings-window:close': row('on', 'settings', ARGS.asSent, { note: 'no argument' }),
  'settings-window:escape-mine': row('on', 'settings', ARGS.yes),

  // The error report window (preload-report.cjs, `window.desktop2Report`).
  'report:build': row('handle', 'report', ARGS.asSent, {
    refused: '',
    note: 'what happened, in the player words; cut by reportData',
  }),
  'report:copy': row('handle', 'report', ARGS.asSent, { refused: false, note: 'as report:build' }),
  'report:issue': row('handle', 'report', ARGS.asSent, {
    refused: false,
    note: 'as report:build; the address must be the fixed issue page',
  }),
  'report:copy-address': row('handle', 'report', ARGS.asSent, {
    refused: false,
    note: 'no argument',
  }),
  'report:cancel': row('on', 'report', ARGS.asSent, { note: 'no argument' }),
});

function row(
  kind,
  from,
  args,
  { refused, perSecond = null, keepNewest = false, what, note = '' } = {},
) {
  return Object.freeze({ kind, from, args, refused, perSecond, keepNewest, what, note });
}

/**
 * Registers a handler for every row that is not a `reply`, behind its sender check, its argument check and its limit.
 * Throws when a row has no handler, a handler has no row (or is for a reply), or a sender has no check.
 * @param {{handle: Function, on: Function}} ipc  `ipcMain`
 * @param {Record<string, (event: any, ...args: any[]) => unknown>} handlers
 * @param {{isFrom: Record<string, (event: any) => boolean>, log: (line: string) => void,
 *   channels?: typeof CHANNELS, now?: () => number}} options
 */
export function registerChannels(ipc, handlers, { isFrom, log, channels = CHANNELS, now }) {
  const wanted = Object.keys(channels).filter((name) => channels[name].kind !== 'reply');
  const missing = wanted.filter((name) => typeof handlers[name] !== 'function');
  const extra = Object.keys(handlers).filter((name) => !wanted.includes(name));
  if (missing.length || extra.length) {
    throw new Error(
      `ipc: the table and the handlers differ (no handler: ${missing.join(', ') || 'none'}; no row: ${extra.join(', ') || 'none'})`,
    );
  }
  for (const [name, spec] of Object.entries(channels)) {
    if (typeof isFrom[spec.from] !== 'function')
      throw new Error(`ipc: no check of the sender "${spec.from}"`);
    if (spec.kind === 'handle' && spec.perSecond)
      throw new Error(`ipc: ${name} is a handle with a limit`);
  }

  // A refused call is written once per channel and reason, so a page that keeps trying cannot fill the log.
  const told = new Set();
  const refuse = (name, reason) => {
    if (told.has(`${name} ${reason}`)) return;
    told.add(`${name} ${reason}`);
    log(`ipc: ${name} refused (${reason}); later ones are not written`);
  };

  for (const name of wanted) {
    const spec = channels[name];
    const handler = handlers[name];
    const fromOk = isFrom[spec.from];
    const checked = (event, raw) => {
      if (!fromOk(event)) {
        refuse(name, `not from the ${spec.from}`);
        return null;
      }
      const args = spec.args(raw);
      if (!args) refuse(name, 'arguments');
      return args;
    };
    if (spec.kind === 'handle') {
      ipc.handle(name, (event, ...raw) => {
        const args = checked(event, raw);
        return args ? handler(event, ...args) : spec.refused;
      });
      continue;
    }
    const call = spec.perSecond
      ? limitHandler(handler, {
          log,
          perSecond: spec.perSecond,
          keepNewest: spec.keepNewest,
          what: spec.what,
          ...(now ? { now } : {}),
        })
      : handler;
    ipc.on(name, (event, ...raw) => {
      const args = checked(event, raw);
      if (args) call(event, ...args);
    });
  }
}
