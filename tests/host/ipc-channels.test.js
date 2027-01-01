import { describe, expect, it } from 'vitest';
import { ARGS, CHANNELS, SENDERS, registerChannels } from '../../app/main/ipc-channels.js';

// A stand-in for ipcMain: it keeps the registered functions so a test can call them as a page would.
function fakeIpc() {
  const handles = new Map();
  const ons = new Map();
  return {
    handles,
    ons,
    handle: (name, fn) => handles.set(name, fn),
    on: (name, fn) => ons.set(name, fn),
  };
}

const TABLE = {
  'a:ask': { kind: 'handle', from: 'scene', args: ARGS.asSent, refused: null, perSecond: null },
  'a:tell': { kind: 'on', from: 'settings', args: ARGS.yes, perSecond: null },
  'a:line': { kind: 'on', from: 'scene', args: ARGS.text(5), perSecond: 2, what: 'lines' },
  'a:fps': { kind: 'on', from: 'scene', args: ARGS.finite, perSecond: null },
  'a:answer': { kind: 'reply', from: 'scene', args: ARGS.asSent },
};
const scenePage = { sender: 'scene' };
const settingsPage = { sender: 'settings' };
const isFrom = {
  scene: (event) => event.sender === 'scene',
  sceneWindow: (event) => event.sender === 'scene',
  settings: (event) => event.sender === 'settings',
  report: (event) => event.sender === 'report',
};

function setUp(handlers, { now = () => 0 } = {}) {
  const ipc = fakeIpc();
  const lines = [];
  registerChannels(ipc, handlers, {
    isFrom,
    log: (line) => lines.push(line),
    channels: TABLE,
    now,
  });
  return { ipc, lines };
}
const allHandlers = (calls = []) => ({
  'a:ask': (_event, x) => `answer ${x}`,
  'a:tell': (_event, yes) => calls.push(['tell', yes]),
  'a:line': (_event, text) => calls.push(['line', text]),
  'a:fps': (_event, fps) => calls.push(['fps', fps]),
});

describe('the checks of the arguments of the market channels', () => {
  const change = CHANNELS['settings-window:market-change'].args;
  const key = CHANNELS['settings-window:market-key'].args;

  it('takes one plain object for a change, and nothing else', () => {
    const asked = { action: 'add', symbol: 'VOO', shares: 2 };
    expect(change([asked])).toEqual([asked]);
    expect(change([Object.assign(Object.create(null), asked)])).not.toBeNull();
    for (const bad of [[], [null], ['add'], [7], [[asked]], [new Map()], [asked, asked]]) {
      expect(change(bad)).toBeNull();
    }
  });

  it('takes the two parts of a key as two texts, and nothing else', () => {
    expect(key(['PKTESTKEYID1234', 'secret-secret'])).toEqual(['PKTESTKEYID1234', 'secret-secret']);
    for (const bad of [
      [],
      ['one'],
      ['a', 'b', 'c'],
      ['a', 7],
      [null, 'b'],
      ['a', 'x'.repeat(401)],
    ]) {
      expect(key(bad)).toBeNull();
    }
  });
});

describe('registerChannels', () => {
  it('answers a call from the sender of the row, and the refused value to any other page', () => {
    const { ipc, lines } = setUp(allHandlers());
    expect(ipc.handles.get('a:ask')(scenePage, 7)).toBe('answer 7');
    expect(ipc.handles.get('a:ask')(settingsPage, 7)).toBeNull();
    expect(ipc.handles.get('a:ask')(settingsPage, 8)).toBeNull();
    // One line per channel and reason, however often a page tries.
    expect(lines).toEqual(['ipc: a:ask refused (not from the scene); later ones are not written']);
  });

  it('drops a send from the wrong page before its handler', () => {
    const calls = [];
    const { ipc } = setUp(allHandlers(calls));
    ipc.ons.get('a:tell')(scenePage, true);
    ipc.ons.get('a:tell')(settingsPage, 'yes');
    ipc.ons.get('a:tell')(settingsPage, true);
    expect(calls).toEqual([
      ['tell', false],
      ['tell', true],
    ]);
  });

  it('gives the handler the checked arguments, and refuses what the check refuses', () => {
    const calls = [];
    const { ipc, lines } = setUp(allHandlers(calls));
    ipc.ons.get('a:line')(scenePage, 'a\nlonger line');
    ipc.ons.get('a:fps')(scenePage, Number.NaN);
    ipc.ons.get('a:fps')(scenePage, '30');
    ipc.ons.get('a:fps')(scenePage, 30);
    expect(calls).toEqual([
      ['line', 'a lon'],
      ['fps', 30],
    ]);
    expect(lines).toEqual(['ipc: a:fps refused (arguments); later ones are not written']);
  });

  it('limits a send to its calls a second, and a refused page does not use the budget', () => {
    const calls = [];
    const { ipc } = setUp(allHandlers(calls));
    ipc.ons.get('a:line')(settingsPage, 'x');
    for (let i = 0; i < 5; i++) ipc.ons.get('a:line')(scenePage, `l${i}`);
    expect(calls).toEqual([
      ['line', 'l0'],
      ['line', 'l1'],
    ]);
  });

  it('registers nothing for a reply, which the code that asks listens for', () => {
    const { ipc } = setUp(allHandlers());
    expect([...ipc.handles.keys(), ...ipc.ons.keys()].sort()).toEqual([
      'a:ask',
      'a:fps',
      'a:line',
      'a:tell',
    ]);
  });

  it('fails at start when the table and the handlers differ', () => {
    const noFps = allHandlers();
    delete noFps['a:fps'];
    expect(() => setUp(noFps)).toThrow(/no handler: a:fps/);
    expect(() => setUp({ ...allHandlers(), 'a:other': () => {} })).toThrow(/no row: a:other/);
    expect(() => setUp({ ...allHandlers(), 'a:answer': () => {} })).toThrow(/no row: a:answer/);
  });
});

describe('the table of channels', () => {
  const rows = Object.entries(CHANNELS);

  it('names a known sender, a kind and an argument check on every row', () => {
    for (const [name, spec] of rows) {
      expect([name, SENDERS.includes(spec.from)]).toEqual([name, true]);
      expect([name, ['handle', 'on', 'reply'].includes(spec.kind)]).toEqual([name, true]);
      expect([name, typeof spec.args]).toEqual([name, 'function']);
    }
  });

  it('gives each channel the prefix of its window', () => {
    for (const [name, spec] of rows) {
      const prefix = name.split(':')[0];
      const expected =
        prefix === 'settings-window' ? 'settings' : prefix === 'report' ? 'report' : 'scene';
      const from = spec.from === 'sceneWindow' ? 'scene' : spec.from;
      expect([name, from]).toEqual([name, expected]);
    }
  });

  it('limits only sends, and keeps the limits of the records and the lines', () => {
    const limits = Object.fromEntries(
      rows.filter(([, spec]) => spec.perSecond).map(([name, spec]) => [name, spec.perSecond]),
    );
    expect(limits).toEqual({
      'record:save': 60,
      'record:keep-copy': 5,
      'diag:visibility': 20,
      'diag:fps': 20,
      'diag:error': 20,
      'diag:note': 20,
      'scene:failed': 5,
    });
    for (const name of Object.keys(limits)) expect(CHANNELS[name].kind).toBe('on');
    expect(CHANNELS['record:save'].keepNewest).toBe(true);
  });

  it('lets only the window of the scene as it is now say it is ready or active', () => {
    const now = rows.filter(([, spec]) => spec.from === 'sceneWindow').map(([name]) => name);
    expect(now.sort()).toEqual([
      'diag:activity',
      'hint:answered',
      'scene:failed',
      'scene:menu',
      'scene:ready',
      'scene:saved',
    ]);
  });

  it('works with the real table and a handler for every row', () => {
    const ipc = fakeIpc();
    const handlers = Object.fromEntries(
      rows.filter(([, spec]) => spec.kind !== 'reply').map(([name]) => [name, () => 'ok']),
    );
    registerChannels(ipc, handlers, { isFrom, log: () => {} });
    expect(ipc.handles.get('record:load')(settingsPage)).toEqual({ status: 'missing' });
    expect(ipc.handles.get('report:build')(scenePage)).toBe('');
    expect(ipc.handles.get('settings-window:diagnostics')(scenePage)).toBe(false);
    expect(ipc.handles.get('settings-window:state')(settingsPage)).toBe('ok');
  });
});
