import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPageRecovery } from '../../app/main/page-recovery.js';
import { createPageWatch } from '../../app/main/page-watch.js';

const win = (answer) => ({
  isDestroyed: () => false,
  webContents: {
    isLoading: () => false,
    isCrashed: () => false,
    executeJavaScript: vi.fn(() => answer()),
  },
});

function setup({ answer = () => Promise.resolve(1), busy = false, loads = () => true } = {}) {
  const window = win(answer);
  const calls = { reload: 0, kill: 0, activate: [] };
  const lines = [];
  const recovery = createPageRecovery({ defaultScene: 'fishtank' });
  const watch = createPageWatch({
    recovery,
    sceneId: () => 'farmhouse',
    activate: (id) => {
      calls.activate.push(id);
      return true;
    },
    reload: async () => {
      calls.reload++;
      return loads();
    },
    getWindow: () => window,
    kill: () => {
      calls.kill++;
    },
    isBusy: () => busy,
    log: (line) => lines.push(line),
    intervalMs: 1000,
    answerMs: 500,
    misses: 3,
  });
  return { watch, window, calls, lines };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('createPageWatch: a renderer that is gone', () => {
  it('loads the page again after a short wait, once, whatever the number of events', async () => {
    const { watch, calls, lines } = setup();
    watch.gone({ reason: 'killed', exitCode: 1 });
    watch.gone({ reason: 'killed', exitCode: 1 }); // the same death seen twice
    expect(watch.isRecovering()).toBe(true);
    await vi.advanceTimersByTimeAsync(600);
    expect(calls.reload).toBe(1);
    expect(watch.isRecovering()).toBe(false);
    expect(lines[0]).toContain('killed');
  });

  it('leaves a clean exit alone', async () => {
    const { watch, calls } = setup();
    watch.gone({ reason: 'clean-exit', exitCode: 0 });
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls.reload).toBe(0);
  });

  it('makes the bundled scene the active one at the third failure, and still loads the page', async () => {
    const { watch, calls } = setup();
    for (let i = 0; i < 3; i++) {
      watch.gone({ reason: 'crashed', exitCode: 5 });
      await vi.advanceTimersByTimeAsync(4000);
    }
    expect(calls.activate).toEqual(['fishtank']);
    expect(calls.reload).toBe(3);
  });
});

describe('createPageWatch: a page that says its scene failed', () => {
  it('is counted like a dead page: loaded again, then the bundled scene', async () => {
    const { watch, calls } = setup();
    for (let i = 0; i < 3; i++) {
      watch.failed('the scene failed');
      watch.failed('the scene failed'); // while the reload waits, it is the same failure
      await vi.advanceTimersByTimeAsync(5000);
    }
    expect(calls.reload).toBe(3);
    expect(calls.activate).toEqual(['fishtank']);
  });

  it('counts the new page when it fails before its load has finished', async () => {
    const { watch, calls } = setup({ loads: () => new Promise(() => {}) });
    watch.failed('the scene failed');
    await vi.advanceTimersByTimeAsync(600);
    watch.failed('the scene failed');
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls.reload).toBe(2);
  });
});

describe('createPageWatch: a page that hangs', () => {
  it('ends the renderer and loads the page again after three missing answers', async () => {
    const { watch, calls, lines } = setup({ answer: () => new Promise(() => {}) });
    watch.start();
    await vi.advanceTimersByTimeAsync(4400);
    expect(calls.kill).toBe(0); // two silent questions so far
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls.kill).toBe(1);
    await vi.advanceTimersByTimeAsync(600);
    expect(calls.reload).toBe(1);
    expect(lines.some((line) => line.includes('does not answer'))).toBe(true);
    watch.stop();
  });

  it('does nothing while the page answers', async () => {
    const { watch, window, calls } = setup();
    watch.start();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(window.webContents.executeJavaScript).toHaveBeenCalled();
    expect(calls.kill).toBe(0);
    expect(calls.reload).toBe(0);
    watch.stop();
  });

  it('does not ask during a scene switch, or in the grace after the computer woke up', async () => {
    const busy = setup({ answer: () => new Promise(() => {}), busy: true });
    busy.watch.start();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(busy.window.webContents.executeJavaScript).not.toHaveBeenCalled();
    busy.watch.stop();

    const woke = setup({ answer: () => new Promise(() => {}) });
    woke.watch.grace(30_000);
    woke.watch.start();
    await vi.advanceTimersByTimeAsync(25_000);
    expect(woke.window.webContents.executeJavaScript).not.toHaveBeenCalled();
    woke.watch.stop();
  });

  it('does not count a question that the page rejects (it is navigating)', async () => {
    const { watch, calls } = setup({ answer: () => Promise.reject(new Error('gone')) });
    watch.start();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(calls.kill).toBe(0);
    watch.stop();
  });
});
