import { afterEach, describe, expect, it, vi } from 'vitest';
import { makePicture, paint } from '../../shared/picture/paint.js';

/** A canvas context that only records what it was asked. */
function recorder() {
  const calls = [];
  const ctx = new Proxy(
    { calls },
    {
      get(target, name) {
        if (name in target) return target[name];
        if (name === 'createLinearGradient' || name === 'createRadialGradient')
          return (...args) => {
            calls.push([name, ...args]);
            return { addColorStop: (offset, colour) => calls.push(['stop', offset, colour]) };
          };
        return (...args) => calls.push([String(name), ...args]);
      },
      set(target, name, value) {
        calls.push(['set ' + String(name), value]);
        return true;
      },
    },
  );
  return ctx;
}

describe('shared/picture/paint.js: a picture of drawing operations', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('makePicture sizes the bitmap by the resolution, at least one pixel', () => {
    const picture = makePicture({ y: 10, width: 200, height: 50, resolution: 0.5 }, []);
    expect(picture).toMatchObject({
      x: 0,
      y: 10,
      width: 200,
      height: 50,
      pixelWidth: 100,
      pixelHeight: 25,
    });
    expect(makePicture({ y: 0, width: 1, height: 1, resolution: 0.1 }, []).pixelWidth).toBe(1);
  });

  it('paints every kind of operation, and a clip paints what is inside it', () => {
    vi.stubGlobal('Path2D', class {});
    const ctx = recorder();
    paint(ctx, [
      { t: 'rect', x: 0, y: 0, w: 10, h: 5, fill: '#112233', rx: 2 },
      {
        t: 'ellipse',
        x: 5,
        y: 5,
        rx: 3,
        ry: 2,
        fill: { y0: 0, y1: 4, stops: [[0, '#ffffff', 1]] },
      },
      { t: 'path', d: 'M0 0 L1 1', stroke: '#000000', width: 2, cap: 'round' },
      { t: 'glow', x: 0, y: 0, rx: 4, ry: 2, colour: '#ffcc00', alpha: 0.5 },
      {
        t: 'clip',
        x: 0,
        y: 0,
        rx: 9,
        ry: 9,
        ops: [{ t: 'rect', x: 0, y: 0, w: 1, h: 1, fill: '#abcdef' }],
      },
    ]);
    const names = ctx.calls.map((c) => c[0]);
    expect(names).toContain('roundRect');
    expect(names).toContain('ellipse');
    expect(names).toContain('createRadialGradient');
    expect(names).toContain('clip');
    expect(ctx.calls.filter((c) => c[0] === 'set fillStyle').some((c) => c[1] === '#abcdef')).toBe(
      true,
    );
    expect(ctx.calls.at(-1)).toEqual(['set globalAlpha', 1]);
  });

  it('refuses an operation it does not know', () => {
    expect(() => paint(recorder(), [{ t: 'star' }])).toThrow(/unknown drawing operation star/);
  });
});
