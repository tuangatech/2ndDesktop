import { describe, expect, it } from 'vitest';
import { BANK_LIP, bankTopAt, landscape } from '../art/landscape.js';
import { BAND_STARTS, WET_REACH, bankForm } from '../art/bankform.js';

const land = landscape();

describe.each([
  ['left', land.left],
  ['right', land.right],
])('the form of the %s bank', (_, bank) => {
  const form = bankForm(bank, 79);
  const first = bank.top[0][0];
  const last = bank.top.at(-1)[0];
  const pairs = (flat) => flat.reduce((a, v, i) => (i % 2 ? a : [...a, [v, flat[i + 1]]]), []);

  it('is the same for the same bank and seed, and another for another seed', () => {
    expect(bankForm(bank, 79)).toEqual(form);
    expect(bankForm(bank, 80)).not.toEqual(form);
  });

  it('has one band of shade for each start, each ending at the foot and none above the bank', () => {
    expect(form.bands).toHaveLength(BAND_STARTS.length);
    for (const band of form.bands) {
      const pts = pairs(band);
      expect(pts.every(([x, y]) => x >= first - 1e-6 && x <= last + 1e-6 && y <= bank.foot)).toBe(
        true,
      );
      for (const [x, y] of pts) {
        expect(y).toBeGreaterThanOrEqual(Math.min(bankTopAt(bank, x) + BANK_LIP, bank.foot) - 1);
      }
    }
  });

  it('shades deeper toward the water: each band starts lower than the one before', () => {
    const mean = (band) => {
      const pts = pairs(band).filter(([, y]) => y < bank.foot);
      return pts.reduce((a, [, y]) => a + y, 0) / pts.length;
    };
    for (let i = 1; i < form.bands.length; i++) {
      expect(mean(form.bands[i])).toBeGreaterThan(mean(form.bands[i - 1]));
    }
  });

  it('has a wet strip at the foot that reaches a little into the water, and none where the bank has ended', () => {
    const pts = pairs(form.wet);
    const below = Math.max(...pts.map(([, y]) => y)) - bank.foot;
    expect(below).toBeGreaterThan(0.5);
    expect(below).toBeLessThanOrEqual(WET_REACH + 0.4 + 1e-6);
    expect(Math.min(...pts.map(([, y]) => y))).toBeGreaterThan(bank.foot - 14);
    // at the tip the bank is as low as its foot and the strip is a line
    const tip = pts.filter(([x]) =>
      bank.top[0][1] > bank.top.at(-1)[1] ? x === first : x === last,
    );
    expect(tip.length).toBeGreaterThan(0);
    for (const [, y] of tip) expect(y).toBeCloseTo(bank.foot, 6); // it has thinned to nothing
  });

  it('has patches and stones inside the body of the bank', () => {
    expect(form.patches.length).toBeGreaterThan(5);
    expect(form.patches.some((p) => p.light)).toBe(true);
    expect(form.patches.some((p) => !p.light)).toBe(true);
    for (const p of form.patches) {
      expect(p.y).toBeGreaterThan(bankTopAt(bank, p.x) + BANK_LIP);
      expect(p.y).toBeLessThan(bank.foot);
      expect(p.rx).toBeGreaterThan(p.ry);
    }
    expect(form.stones.length).toBeGreaterThan(2);
    for (const s of form.stones) {
      expect(s.y).toBeLessThan(bank.foot);
      expect(s.y).toBeGreaterThan(bank.foot - 6);
      expect(s.rx).toBeGreaterThan(s.ry);
    }
  });
});
