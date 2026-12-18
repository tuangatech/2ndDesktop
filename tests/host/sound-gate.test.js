import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { SOUND_WINDOW_MS, createSoundGate } from '../../app/main/sound-gate.js';

// A stand-in for a web contents: it keeps the muted flag and can send input events as Electron does.
function fakeContents() {
  const contents = new EventEmitter();
  contents.muted = false;
  contents.changes = 0;
  contents.setAudioMuted = (muted) => {
    contents.muted = muted;
    contents.changes++;
  };
  contents.isAudioMuted = () => contents.muted;
  contents.isDestroyed = () => false;
  contents.input = (type, extra = {}) => contents.emit('input-event', {}, { type, ...extra });
  contents.key = (type, extra = {}) => contents.emit('before-input-event', {}, { type, ...extra });
  return contents;
}

// A clock and timers that move only when the test says so.
function setUp({ soundOn = () => true } = {}) {
  let time = 1000;
  const timers = [];
  const gate = createSoundGate({
    soundOn,
    now: () => time,
    setTimer: (fn, ms) => {
      const timer = { fn, at: time + ms };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => timers.splice(timers.indexOf(timer), 1),
  });
  const pass = (ms) => {
    time += ms;
    for (const timer of [...timers]) {
      if (timer.at <= time) {
        timers.splice(timers.indexOf(timer), 1);
        timer.fn();
      }
    }
  };
  return { gate, pass };
}

describe('the sound gate', () => {
  it('mutes the scene as soon as its page is attached', () => {
    const { gate } = setUp();
    const contents = fakeContents();
    gate.attach(contents);
    expect(contents.muted).toBe(true);
    expect(gate.state()).toEqual({ open: false, muted: true });
  });

  it('opens for a few seconds after a mouse-down or a touch in the window, then mutes again', () => {
    const { gate, pass } = setUp();
    const contents = fakeContents();
    gate.attach(contents);
    contents.input('mouseMove');
    contents.input('mouseUp');
    expect(contents.muted).toBe(true);
    contents.input('mouseDown');
    expect(contents.muted).toBe(false);
    pass(SOUND_WINDOW_MS - 100);
    expect(contents.muted).toBe(false);
    pass(200);
    expect(contents.muted).toBe(true);
    contents.input('touchStart');
    expect(contents.muted).toBe(false);
  });

  it('opens for a key in the window, but not for a key held down', () => {
    const { gate, pass } = setUp();
    const contents = fakeContents();
    gate.attach(contents);
    contents.key('keyUp');
    contents.key('keyDown', { isAutoRepeat: true });
    expect(contents.muted).toBe(true);
    contents.key('keyDown');
    expect(contents.muted).toBe(false);
    pass(SOUND_WINDOW_MS + 10);
    expect(contents.muted).toBe(true);
  });

  it('opens for a scene action from the tray or the menu bar, and a later action makes it longer', () => {
    const { gate, pass } = setUp();
    const contents = fakeContents();
    gate.attach(contents);
    gate.opened('menu');
    expect(contents.muted).toBe(false);
    pass(SOUND_WINDOW_MS - 500);
    gate.opened('menu');
    pass(1000);
    expect(contents.muted).toBe(false);
    pass(SOUND_WINDOW_MS);
    expect(contents.muted).toBe(true);
  });

  it('stays muted while the player has Sound off, and an action does not open it', () => {
    let on = false;
    const { gate } = setUp({ soundOn: () => on });
    const contents = fakeContents();
    gate.attach(contents);
    contents.input('mouseDown');
    expect(contents.muted).toBe(true);
    on = true;
    gate.settingChanged();
    expect(contents.muted).toBe(true); // on again: the next action opens it
    contents.input('mouseDown');
    expect(contents.muted).toBe(false);
    on = false;
    gate.settingChanged();
    expect(contents.muted).toBe(true); // off: at once
  });

  it('follows the page of the scene as it is now, and adds its listeners once', () => {
    const { gate } = setUp();
    const old = fakeContents();
    const fresh = fakeContents();
    gate.attach(old);
    gate.attach(old); // a reload of the same page
    expect(old.listenerCount('input-event')).toBe(1);
    gate.attach(fresh); // a mode switch: a new window
    old.input('mouseDown'); // the old window does not open the new one
    expect(fresh.muted).toBe(true);
    fresh.input('mouseDown');
    expect(fresh.muted).toBe(false);
  });

  it('sets the flag only when it changes', () => {
    const { gate } = setUp();
    const contents = fakeContents();
    gate.attach(contents);
    contents.input('mouseDown');
    contents.input('mouseDown');
    contents.input('mouseDown');
    expect(contents.changes).toBe(2); // muted at the attach, unmuted once
  });
});
