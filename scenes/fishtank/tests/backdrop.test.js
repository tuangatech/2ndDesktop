import { describe, expect, it } from 'vitest';
import { backdropPieces, FAR_FRAMES } from '../view/backdrop.js';
import { computeLayout } from '../view/layout.js';

const layoutFor = (width, height) => computeLayout({ width, height });
const widths = { 'far-rock-a': 234, 'far-rock-b': 160, 'far-coral': 129, 'far-fan': 108 };

describe('backdropPieces (the far reef)', () => {
  it('gives the same pieces for the same seed and size', () => {
    const layout = layoutFor(480, 320);
    expect(backdropPieces(7, layout, widths)).toEqual(backdropPieces(7, layout, widths));
  });

  it('differs between seeds', () => {
    const layout = layoutFor(480, 320);
    expect(backdropPieces(7, layout, widths)).not.toEqual(backdropPieces(8, layout, widths));
  });

  it('uses only the far frames, left to right, and fills the tank', () => {
    const layout = layoutFor(1920, 1080);
    const pieces = backdropPieces(3, layout, widths);
    expect(pieces.length).toBeGreaterThan(4);
    for (const piece of pieces) expect(FAR_FRAMES).toContain(piece.frame);
    const xs = pieces.map((p) => p.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    // No stretch of the tank is left empty: the gap between neighbours stays below one frame width.
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeLessThan(300 * layout.unit);
    expect(xs[xs.length - 1]).toBeGreaterThan(layout.width * 0.8);
  });

  it('stands on the sand line, at most a few units off it', () => {
    const layout = layoutFor(960, 640);
    for (const piece of backdropPieces(5, layout, widths)) {
      expect(Math.abs(piece.y - layout.sandTop)).toBeLessThanOrEqual(5 * layout.unit);
    }
  });

  it('a wider tank keeps every piece of the narrow one in the same place (the reef does not slide when a window is resized)', () => {
    for (const seed of [4, 9]) {
      const narrow = backdropPieces(seed, layoutFor(480, 320), widths);
      const wide = backdropPieces(seed, layoutFor(570, 320), widths);
      expect(narrow.length).toBeGreaterThan(0);
      const wideSet = new Set(wide.map((p) => JSON.stringify(p)));
      for (const piece of narrow) expect(wideSet.has(JSON.stringify(piece))).toBe(true);
      expect(wide.length).toBeGreaterThanOrEqual(narrow.length);
    }
  });
});
