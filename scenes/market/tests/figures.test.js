import { describe, expect, it } from 'vitest';
import {
  arrowPercent,
  boardModel,
  day,
  favourites,
  filled,
  portfolio,
  signedMoney,
} from '../figures.js';
import { BOARD, fitBoard, tileRect } from '../layout.js';
import { sampleBoard } from '../sample.js';

const quote = (previousClose, price, today, daily = [previousClose, previousClose]) => ({
  previousClose,
  price,
  today,
  daily,
});
const holding = (symbol, shares, favourite = false) => ({ symbol, shares, favourite });

describe('the figures of the board', () => {
  it('fills a step with no bar with the price before it', () => {
    expect(filled([null, 11, null, 12], 10)).toEqual([10, 11, 11, 12]);
  });

  it("gives a symbol's day from the previous close to now", () => {
    const line = day(quote(100, 103, [101, null]));
    expect(line.values.map((v) => Math.round(v))).toEqual([0, 1, 1, 3]);
    expect(line.change).toBeCloseTo(3);
    expect(day(undefined)).toBeNull();
  });

  it('weighs the portfolio by shares, decimals included, and leaves out an unknown symbol', () => {
    const symbols = {
      AAA: quote(100, 110, [105], [80, 100]),
      BBB: quote(50, 45, [null], [50, 50]),
    };
    const own = portfolio([holding('AAA', 1.5), holding('BBB', 2), holding('ZZZ', 9)], symbols);
    expect(own.count).toBe(2);
    expect(own.value).toBeCloseTo(255);
    expect(own.today.change).toBeCloseTo((255 / 250 - 1) * 100);
    expect(own.today.gain).toBeCloseTo(5);
    expect(own.today.values).toHaveLength(3);
    expect(own.month.values[0]).toBe(0);
    expect(own.month.change).toBeCloseTo((255 / 220 - 1) * 100);
    expect(portfolio([holding('ZZZ', 1)], symbols)).toBeNull();
  });

  it('shows the ticked favourites from A to Z, at most 12, and the first 12 with none ticked', () => {
    const many = [...'ONMLKJIHGFEDCBA'].map((letter) => holding(letter, 1));
    expect(favourites(many)).toEqual([...'ABCDEFGHIJKL']);
    expect(
      favourites([holding('MSFT', 1, true), holding('AAA', 1), holding('KO', 1, true)]),
    ).toEqual(['KO', 'MSFT']);
  });

  it('writes a change with its arrow and sign, and no direction for one that rounds to zero', () => {
    expect(arrowPercent(0.842)).toBe('▲ +0.84%');
    expect(arrowPercent(-0.62)).toBe('▼ −0.62%');
    expect(arrowPercent(-0.001)).toBe('• 0.00%');
    expect(signedMoney(-1234.4)).toBe('−$1,234');
  });

  it('has a sample day with every figure the board draws', () => {
    const { quotes, holdings, references } = sampleBoard();
    const model = boardModel(quotes, holdings, references);
    expect(model.tiles).toHaveLength(12);
    expect(model.references.map((r) => r.symbol)).toEqual(['VOO', 'ONEQ']);
    expect(model.references[1].change).toBeCloseTo(-0.62);
    expect(model.portfolio.month.values).toHaveLength(model.dates.length + 1);
    expect(model.share).toBeCloseTo(56 / 78);
  });
});

describe('the layout of the board', () => {
  const none = { top: 0, right: 0, bottom: 0, left: 0, iconStrip: null };

  it('fits the whole board above the taskbar', () => {
    const fit = fitBoard(1920, 1080, { ...none, bottom: 48 }, false);
    expect(fit.y + BOARD.height * fit.scale).toBeLessThanOrEqual(1032);
    expect(fit.x).toBeGreaterThanOrEqual(0);
  });

  it('keeps both sides of the desktop free for icons, at nearly full size', () => {
    const safe = { ...none, bottom: 48, iconStrip: { side: 'left', width: 140 } };
    const fit = fitBoard(1920, 1080, safe, true);
    expect(fit.x).toBeGreaterThanOrEqual(170);
    expect(fit.x + BOARD.width * fit.scale).toBeLessThanOrEqual(1920 - 170);
    expect(fit.scale).toBeGreaterThan(0.95);
  });

  it('takes the width when asked to, and in a window, which has no icons', () => {
    const desktop = { ...none, iconStrip: { side: 'right', width: 140 } };
    expect(fitBoard(1920, 1080, desktop, false).x).toBeLessThan(120);
    expect(fitBoard(1920, 1080, none, true).x).toBeLessThan(120);
  });

  it('keeps the 12 tiles inside the board', () => {
    const last = tileRect(11);
    expect(last.x + last.width).toBeLessThanOrEqual(BOARD.width);
    expect(last.y + last.height).toBeLessThanOrEqual(BOARD.height);
  });
});
