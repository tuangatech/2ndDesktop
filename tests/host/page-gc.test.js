import { describe, expect, it, vi } from 'vitest';
import { PAGE_GC_DELAY_MS, collectPage, createPageGc } from '../../app/main/page-gc.js';

// A stand-in for a web contents with a debugger that keeps what was sent to it.
function fakeContents({ destroyed = false, attached = false, failOn = null } = {}) {
  const calls = [];
  const contents = {
    destroyed,
    attached,
    calls,
    isDestroyed: () => contents.destroyed,
    debugger: {
      isAttached: () => contents.attached,
      attach: (version) => {
        if (failOn === 'attach') throw new Error('Another debugger is already attached');
        contents.attached = true;
        calls.push(['attach', version]);
      },
      sendCommand: async (method) => {
        if (failOn === 'send') throw new Error('gone');
        calls.push(['send', method]);
      },
      detach: () => {
        contents.attached = false;
        calls.push(['detach']);
      },
    },
  };
  return contents;
}

describe('collectPage', () => {
  it('attaches, collects once and lets go', async () => {
    const contents = fakeContents();
    expect(await collectPage(contents)).toBe(true);
    expect(contents.calls).toEqual([
      ['attach', '1.3'],
      ['send', 'HeapProfiler.collectGarbage'],
      ['detach'],
    ]);
    expect(contents.attached).toBe(false);
  });

  it('leaves a page alone that is gone or that already has a debugger', async () => {
    const gone = fakeContents({ destroyed: true });
    const watched = fakeContents({ attached: true });
    expect(await collectPage(gone)).toBe(false);
    expect(await collectPage(watched)).toBe(false);
    expect(gone.calls).toEqual([]);
    expect(watched.calls).toEqual([]);
    expect(watched.attached).toBe(true); // not detached: it is not ours
  });

  it('never throws, says why in the log, and lets go of what it attached', async () => {
    const lines = [];
    const refused = fakeContents({ failOn: 'attach' });
    expect(await collectPage(refused, (line) => lines.push(line))).toBe(false);
    const failed = fakeContents({ failOn: 'send' });
    expect(await collectPage(failed, (line) => lines.push(line))).toBe(false);
    expect(lines).toHaveLength(2);
    expect(failed.attached).toBe(false);
  });

  it('does not detach a page that was destroyed while it was collected', async () => {
    const contents = fakeContents();
    contents.debugger.sendCommand = async () => {
      contents.destroyed = true;
    };
    expect(await collectPage(contents)).toBe(true);
    expect(contents.calls).toEqual([['attach', '1.3']]);
  });
});

describe('createPageGc', () => {
  it('collects once, a few seconds after a page has loaded', async () => {
    vi.useFakeTimers();
    try {
      const contents = fakeContents();
      const gc = createPageGc();
      gc.loaded(contents);
      expect(gc.pending()).toBe(1);
      await vi.advanceTimersByTimeAsync(PAGE_GC_DELAY_MS - 1);
      expect(contents.calls).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      expect(contents.calls.map((call) => call[0])).toEqual(['attach', 'send', 'detach']);
      expect(gc.pending()).toBe(0);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(contents.calls).toHaveLength(3); // once, not again
    } finally {
      vi.useRealTimers();
    }
  });

  it('starts the wait again when the same window loads a new page (a switch)', async () => {
    vi.useFakeTimers();
    try {
      const contents = fakeContents();
      const gc = createPageGc();
      gc.loaded(contents);
      await vi.advanceTimersByTimeAsync(PAGE_GC_DELAY_MS - 100);
      gc.loaded(contents);
      await vi.advanceTimersByTimeAsync(200);
      expect(contents.calls).toEqual([]);
      await vi.advanceTimersByTimeAsync(PAGE_GC_DELAY_MS);
      expect(contents.calls.filter((call) => call[0] === 'send')).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
