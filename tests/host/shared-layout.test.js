import { describe, expect, it } from 'vitest';
import { coverFit, toDesign, visibleDesign } from '../../shared/layout.js';

const DESIGN = { width: 2100, height: 900 };

describe('shared/layout.js: a design space on a screen of any shape', () => {
  it('scales to cover the screen and anchors at the bottom', () => {
    const fit = coverFit(DESIGN, 1920, 1080);
    expect(fit.scale).toBeCloseTo(1.2, 5);
    expect(fit.y).toBeCloseTo(0, 5);
    expect(fit.x).toBeCloseTo((1920 - 2100 * 1.2) / 2, 5);
    const tall = coverFit(DESIGN, 1000, 1000);
    expect(tall.y + DESIGN.height * tall.scale).toBeCloseTo(1000, 5);
  });

  it('works for any design size, and never divides by zero', () => {
    const fit = coverFit({ width: 1920, height: 1080 }, 3840, 2160);
    expect(fit.scale).toBeCloseTo(2, 5);
    expect(coverFit(DESIGN, 0, 0).scale).toBeGreaterThan(0);
  });

  it('toDesign is the inverse of the fit, and visibleDesign is the corners of the screen in design units', () => {
    const fit = coverFit(DESIGN, 1280, 720);
    const p = toDesign(fit, 640, 360);
    expect(p.x).toBeCloseTo(DESIGN.width / 2, 5);
    const view = visibleDesign(DESIGN, 1280, 720);
    expect(view.bottom).toBeCloseTo(DESIGN.height, 5);
    expect(view.right - view.left).toBeCloseTo(1280 / fit.scale, 5);
  });
});
