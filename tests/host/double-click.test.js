import { describe, expect, it } from 'vitest';
import { createDoubleClick } from '../../app/main/double-click.js';

const desktop = () => true;
const read = (clicks, at, down, more = {}) =>
  clicks.read({ down, tapped: false, x: 100, y: 100, at, bare: desktop, ...more });

describe('a double click on the desktop', () => {
  it('is two presses close in time and place, and only once', () => {
    const clicks = createDoubleClick({ maxMs: 500 });
    expect(read(clicks, 0, true)).toBe(false);
    expect(read(clicks, 20, true)).toBe(false); // still held: not a second press
    expect(read(clicks, 80, false)).toBe(false);
    expect(read(clicks, 200, true)).toBe(true);
    read(clicks, 250, false);
    expect(read(clicks, 300, true)).toBe(false); // a third press starts again
  });

  it('counts a tap that was over before the reading', () => {
    const clicks = createDoubleClick();
    expect(read(clicks, 0, false, { tapped: true })).toBe(false);
    expect(read(clicks, 150, false, { tapped: true })).toBe(true);
  });

  it('is not two slow presses, two far apart, or one of them on a window', () => {
    for (const second of [{ at: 900 }, { x: 140 }, { bare: () => false }]) {
      const clicks = createDoubleClick({ maxMs: 500 });
      read(clicks, 0, true);
      read(clicks, 50, false);
      expect(read(clicks, second.at ?? 200, true, second)).toBe(false);
    }
  });
});
