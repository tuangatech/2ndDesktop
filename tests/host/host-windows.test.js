import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { createHostWindow, createHostWindows } from '../../app/main/host-windows.js';

/** A window that records what was asked of it, in order, and can be closed like a real one. */
function fakeWindow(calls, name = 'win') {
  const win = new EventEmitter();
  let destroyed = false;
  win.webContents = new EventEmitter();
  win.show = () => calls.push(`${name}.show`);
  win.focus = () => calls.push(`${name}.focus`);
  win.showInactive = () => calls.push(`${name}.showInactive`);
  win.isDestroyed = () => destroyed;
  win.visible = true;
  win.isVisible = () => win.visible;
  win.close = () => {
    calls.push(`${name}.close`);
    destroyed = true;
    win.emit('closed');
  };
  return win;
}

function setup({ platform = 'darwin', mode = 'desktop', quiet = false } = {}) {
  const calls = [];
  const state = { mode };
  const hosts = createHostWindows({
    platform,
    mode: () => state.mode,
    raiseApp: () => calls.push('raise'),
    giveBackFront: () => calls.push('giveBack'),
    log: (line) => calls.push(`log: ${line}`),
    quiet,
  });
  return { hosts, calls, state };
}

describe('a quiet run (tests on the owner’s own machine)', () => {
  it('shows the window without raising the app and without the focus', () => {
    const { hosts, calls } = setup({ quiet: true });
    const { win } = hosts.open('about', () => fakeWindow(calls));
    hosts.present(win);
    expect(calls).toContain('win.showInactive');
    expect(calls).not.toContain('raise');
    expect(calls).not.toContain('win.show');
    expect(calls).not.toContain('win.focus');
  });
});

describe('opening a host window', () => {
  it('makes the window once, and brings the same one forward on every later request', () => {
    const { hosts, calls } = setup();
    let made = 0;
    const create = () => {
      made += 1;
      return fakeWindow(calls);
    };
    const first = hosts.open('about', create);
    expect(first.isNew).toBe(true);
    expect(calls).toEqual([]); // the creator presents it when it is ready
    hosts.present(first.win);
    expect(calls).toEqual(['raise', 'win.show', 'win.focus']);
    calls.length = 0;
    const second = hosts.open('about', create);
    expect(second).toEqual({ win: first.win, isNew: false });
    expect(made).toBe(1);
    expect(calls).toEqual(['raise', 'win.show', 'win.focus']);
  });

  it('keeps one window for each id', () => {
    const { hosts, calls } = setup();
    const a = hosts.open('about', () => fakeWindow(calls, 'a'));
    const b = hosts.open('settings', () => fakeWindow(calls, 'b'));
    expect(a.win).not.toBe(b.win);
    expect(hosts.openCount()).toBe(2);
  });

  it('raises the app before it shows the window, so the window takes the keyboard (macOS)', () => {
    const { hosts, calls } = setup();
    const { win } = hosts.open('about', () => fakeWindow(calls));
    hosts.present(win);
    expect(calls.indexOf('raise')).toBeLessThan(calls.indexOf('win.show'));
    expect(calls.indexOf('win.show')).toBeLessThan(calls.indexOf('win.focus'));
  });

  it('does not raise the app on Windows, where show and focus are enough', () => {
    const { hosts, calls } = setup({ platform: 'win32' });
    const { win } = hosts.open('about', () => fakeWindow(calls));
    hosts.present(win);
    expect(calls).toEqual(['win.show', 'win.focus']);
  });

  it('makes a new window when the old one is gone', () => {
    const { hosts, calls } = setup();
    const first = hosts.open('about', () => fakeWindow(calls, 'old'));
    first.win.close();
    const second = hosts.open('about', () => fakeWindow(calls, 'new'));
    expect(second.isNew).toBe(true);
    expect(second.win).not.toBe(first.win);
  });

  it('leaves no state behind when making the window fails', () => {
    const { hosts } = setup();
    expect(() =>
      hosts.open('about', () => {
        throw new Error('no window');
      }),
    ).toThrow('no window');
    expect(hosts.isOpen('about')).toBe(false);
    expect(hosts.openCount()).toBe(0);
  });

  it('closes the window on Escape and on no other key', () => {
    const { hosts, calls } = setup();
    const { win } = hosts.open('about', () => fakeWindow(calls), { escapeCloses: true });
    win.webContents.emit('before-input-event', {}, { type: 'keyDown', key: 'a' });
    win.webContents.emit('before-input-event', {}, { type: 'keyUp', key: 'Escape' });
    expect(calls).not.toContain('win.close');
    win.webContents.emit('before-input-event', {}, { type: 'keyDown', key: 'Escape' });
    expect(calls).toContain('win.close');
    expect(hosts.isOpen('about')).toBe(false);
  });

  it('asks a function given as escapeCloses at each Escape (a page that uses the key itself keeps the window)', () => {
    const { hosts, calls } = setup();
    let mine = true;
    const { win } = hosts.open('settings', () => fakeWindow(calls), { escapeCloses: () => !mine });
    win.webContents.emit('before-input-event', {}, { type: 'keyDown', key: 'Escape' });
    expect(calls).not.toContain('win.close');
    mine = false;
    win.webContents.emit('before-input-event', {}, { type: 'keyDown', key: 'Escape' });
    expect(calls).toContain('win.close');
  });

  it('leaves a window open on Escape unless it asked for it (a text box must not lose what was typed)', () => {
    const { hosts, calls } = setup();
    const { win } = hosts.open('report', () => fakeWindow(calls));
    win.webContents.emit('before-input-event', {}, { type: 'keyDown', key: 'Escape' });
    expect(calls).not.toContain('win.close');
    expect(hosts.isOpen('report')).toBe(true);
  });

  it('does not show a window that was destroyed meanwhile', () => {
    const { hosts, calls } = setup();
    const { win } = hosts.open('about', () => fakeWindow(calls));
    win.close();
    calls.length = 0;
    hosts.present(win);
    expect(calls).toEqual([]);
  });
});

describe('giving the front back', () => {
  it('does it once, when the last host window closes in desktop mode on a Mac', () => {
    const { hosts, calls } = setup();
    const about = hosts.open('about', () => fakeWindow(calls, 'about')).win;
    const other = hosts.open('settings', () => fakeWindow(calls, 'other')).win;
    calls.length = 0;
    about.close();
    expect(calls).toEqual(['about.close']); // another host window is still open
    other.close();
    expect(calls).toEqual(['about.close', 'other.close', 'giveBack']);
  });

  it('does nothing in window mode, where the tank window is the front app', () => {
    const { hosts, calls } = setup({ mode: 'window' });
    hosts.open('about', () => fakeWindow(calls)).win.close();
    expect(calls).not.toContain('giveBack');
  });

  it('does nothing on Windows', () => {
    const { hosts, calls } = setup({ platform: 'win32' });
    hosts.open('about', () => fakeWindow(calls)).win.close();
    expect(calls).not.toContain('giveBack');
  });

  it('uses the mode at the moment of closing, not the one at opening', () => {
    const { hosts, calls, state } = setup({ mode: 'window' });
    const { win } = hosts.open('about', () => fakeWindow(calls));
    state.mode = 'desktop';
    win.close();
    expect(calls).toContain('giveBack');
  });

  it('survives a failing giveBackFront and says so in the log', () => {
    const calls = [];
    const hosts = createHostWindows({
      platform: 'darwin',
      mode: () => 'desktop',
      raiseApp: () => {},
      giveBackFront: () => {
        throw new TypeError('no app');
      },
      log: (line) => calls.push(line),
    });
    expect(() => hosts.open('about', () => fakeWindow([])).win.close()).not.toThrow();
    expect(calls).toEqual(['host window: giving the front back failed (TypeError)']);
  });
});

describe('a window that was never shown', () => {
  it('does not keep the front from being given back after a dialog', async () => {
    const { hosts, calls } = setup();
    const { win } = hosts.open('about', () => fakeWindow(calls));
    win.visible = false; // its page did not load, so it stayed hidden
    await hosts.dialog(async () => {});
    expect(calls.filter((c) => c === 'giveBack')).toHaveLength(1);
  });

  it('still counts once it is shown', async () => {
    const { hosts, calls } = setup();
    const { win } = hosts.open('about', () => fakeWindow(calls));
    await hosts.dialog(async () => {});
    calls.length = 0;
    win.visible = true;
    await hosts.dialog(async () => {});
    expect(calls).not.toContain('giveBack'); // About is in view
  });
});

describe('a host dialog', () => {
  it('raises the app, runs, and gives the front back after it (desktop mode on a Mac)', async () => {
    const { hosts, calls } = setup();
    const answer = await hosts.dialog(async () => {
      calls.push('box');
      expect(hosts.openCount()).toBe(1);
      return { response: 0 };
    });
    expect(answer).toEqual({ response: 0 });
    expect(calls).toEqual(['raise', 'box', 'giveBack']);
    expect(hosts.openCount()).toBe(0);
  });

  it('gives the front back after a dialog that threw, and passes the error on', async () => {
    const { hosts, calls } = setup();
    await expect(
      hosts.dialog(async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(calls).toEqual(['raise', 'giveBack']);
  });

  it('waits for a window that is still open, and for a second dialog', async () => {
    const { hosts, calls } = setup();
    const { win } = hosts.open('about', () => fakeWindow(calls));
    await hosts.dialog(async () => {});
    expect(calls).not.toContain('giveBack'); // About is still open
    win.close();
    expect(calls.filter((c) => c === 'giveBack')).toHaveLength(1);

    calls.length = 0;
    let finishFirst;
    const first = hosts.dialog(() => new Promise((resolve) => (finishFirst = resolve)));
    await hosts.dialog(async () => {});
    expect(calls).not.toContain('giveBack'); // the first box is still up
    finishFirst();
    await first;
    expect(calls.filter((c) => c === 'giveBack')).toHaveLength(1);
  });

  it('only runs the box on Windows, and in window mode', async () => {
    for (const options of [{ platform: 'win32' }, { mode: 'window' }]) {
      const { hosts, calls } = setup(options);
      await hosts.dialog(async () => calls.push('box'));
      expect(calls.filter((c) => c !== 'raise')).toEqual(['box']);
    }
  });
});

describe('what every host window has', () => {
  class FakeBrowserWindow {
    constructor(options) {
      this.options = options;
      this.webContents = new EventEmitter();
    }
  }
  const make = (extra = {}) =>
    createHostWindow(FakeBrowserWindow, {
      title: 'About',
      width: 560,
      height: 360,
      icon: 'icon',
      dark: false,
      alwaysOnTop: false,
      ...extra,
    });

  it('is made hidden, sandboxed, of one size and no document window', () => {
    expect(make().options).toMatchObject({
      show: false,
      useContentSize: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      backgroundColor: '#ffffff',
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
  });

  it('takes its own preload and theme, and cannot lose the sandbox', () => {
    const { options } = make({
      dark: true,
      resizable: true,
      webPreferences: { preload: 'p.cjs', sandbox: false },
    });
    expect(options.backgroundColor).toBe('#1e1e1e');
    expect(options.resizable).toBe(true);
    expect(options.webPreferences).toMatchObject({ preload: 'p.cjs', sandbox: true });
  });

  it('may go nowhere else', () => {
    let prevented = false;
    make().webContents.emit('will-navigate', { preventDefault: () => (prevented = true) });
    expect(prevented).toBe(true);
  });
});
