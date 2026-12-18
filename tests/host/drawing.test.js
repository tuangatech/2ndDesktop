import { describe, expect, it } from 'vitest';
import { MAX_DRAWING_PIXELS, drawingResolution } from '../../app/page/drawing.js';

// The CPU and memory budgets depend on the page never drawing more than 1600 x 900, in a window as on the desktop.
const pixels = (width, height, resolution) => width * resolution * height * resolution;

describe('drawingResolution', () => {
  it('draws a window that fits the cap at the full pixel ratio of the display', () => {
    expect(drawingResolution(480, 320, 2)).toBe(2);
    expect(drawingResolution(1200, 800, 1)).toBe(1);
  });

  it('caps the largest window on a high-density display at 1600 x 900 of pixels (DEC-148)', () => {
    const retina = drawingResolution(1200, 800, 2);
    expect(retina).toBeLessThan(2);
    expect(pixels(1200, 800, retina)).toBeCloseTo(MAX_DRAWING_PIXELS, -1);
    const windows = drawingResolution(1200, 800, 1.5);
    expect(pixels(1200, 800, windows)).toBeCloseTo(MAX_DRAWING_PIXELS, -1);
  });

  it('caps a large desktop at 1600 x 900 of pixels', () => {
    // A 4K display at 100% scaling, and the Retina Mac (1512 x 982 points at 2x).
    const fourK = drawingResolution(3840, 2160, 1);
    expect(fourK).toBeCloseTo(Math.sqrt(MAX_DRAWING_PIXELS / (3840 * 2160)), 6);
    const mac = drawingResolution(1512, 982, 2);
    expect(mac).toBeLessThan(2);
    expect(pixels(1512, 982, mac)).toBeCloseTo(MAX_DRAWING_PIXELS, -1);
  });

  it('does not upscale a page that is already small enough', () => {
    expect(drawingResolution(1600, 900, 1)).toBe(1);
    expect(drawingResolution(1280, 720, 1)).toBe(1);
  });

  it('survives a zero size while the window is being created', () => {
    expect(Number.isFinite(drawingResolution(0, 0, 2))).toBe(true);
  });
});
