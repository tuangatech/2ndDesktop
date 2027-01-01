import { describe, expect, it } from 'vitest';
import { hourMarks } from '../figures.js';
import { boardState, dayName, GRACE_MS, isStale, STALE_MS, statusText } from '../state.js';

const quote = { previousClose: 100, price: 101, today: [100.5], daily: [99, 100] };
const quotes = (over) => ({
  updatedAt: 1_000_000,
  time: '10:00',
  open: true,
  day: 'Dec 30',
  isToday: true,
  hours: { open: '09:30', close: '16:00' },
  steps: 78,
  dates: ['Dec 28', 'Dec 29'],
  symbols: { MSFT: quote, VOO: quote },
  ...over,
});
const given = (over) => ({
  keySaved: true,
  quotes: quotes(),
  holdings: [{ symbol: 'MSFT', shares: 2, favourite: false }],
  references: [{ symbol: 'VOO', name: 'S&P 500' }],
  ...over,
});

describe('what the board is to show', () => {
  it('shows the sample day with no key, and says where to add one', () => {
    for (const none of [null, undefined, given({ keySaved: false })]) {
      const state = boardState(none);
      expect(state.kind).toBe('sample');
      expect(state.model.tiles).toHaveLength(12);
      expect(statusText(state)).toContain('Sample data');
      expect(statusText(state)).toContain('Settings');
    }
  });

  it("shows the owner's figures once there is a key", () => {
    const state = boardState(given());
    expect(state.kind).toBe('live');
    expect(state.note).toBeNull();
    expect(state.model.tiles.map((tile) => tile.symbol)).toEqual(['MSFT']);
    expect(statusText(state)).toBe('Market open · updated 10:00 ET · Alpaca');
  });

  it('waits with empty places, not with the sample, while no prices have come', () => {
    const state = boardState(given({ quotes: null }));
    expect(state.kind).toBe('waiting');
    expect(state.model.tiles).toEqual([{ symbol: 'MSFT', missing: true }]);
    expect(state.model.portfolio).toBeNull();
    expect(statusText(state)).toBe('Waiting for prices from Alpaca');
  });

  it('keeps the references and asks for holdings when there are none', () => {
    const state = boardState(given({ holdings: [] }));
    expect(state.model.references.map((r) => r.symbol)).toEqual(['VOO']);
    expect(state.model.tiles).toEqual([]);
    expect(state.note).toContain('Add your holdings');
  });

  it('names the day of the close when the market is closed', () => {
    const state = boardState(given({ quotes: quotes({ open: false, time: '16:00' }) }));
    expect(statusText(state)).toBe('Market closed · Dec 30 close · Alpaca');
  });

  it('is stale after 10 minutes without an answer, only while the market is open', () => {
    const late = 1_000_000 + STALE_MS + 1;
    expect(isStale(boardState(given()), late - 1)).toBe(false);
    expect(isStale(boardState(given()), late)).toBe(true);
    expect(isStale(boardState(given({ quotes: quotes({ open: false }) })), late)).toBe(false);
    expect(isStale(boardState(null), late)).toBe(false);
  });
});

describe('what an old table may still claim', () => {
  // 2026-12-30 14:00 in New York.
  const made = Date.UTC(2026, 11, 30, 19, 0);
  const at = (over) =>
    boardState(given({ quotes: quotes({ updatedAt: made, time: '14:00', ...over }) }));

  it('does not say that the market is open, or "Today", once the answers have stopped', () => {
    const state = at();
    for (const now of [made + STALE_MS + 1, made + 20 * 3_600_000]) {
      const stale = isStale(state, now);
      expect(stale).toBe(true);
      expect(statusText(state, stale)).toBe('No answer from Alpaca since 14:00 ET, Dec 30');
      expect(dayName(state, now)).toBe('Dec 30');
    }
    expect(dayName(state, made + STALE_MS)).toBe('Today');
  });

  it('stops saying "Today" of a closed session at New York\'s midnight', () => {
    const state = at({ open: false, time: '16:00' });
    expect(dayName(state, made + 9 * 3_600_000)).toBe('Today'); // 23:00
    expect(dayName(state, made + 11 * 3_600_000)).toBe('Dec 30'); // 01:00
  });

  it('keeps "Today" for the sample, and the day of a table that was never of today', () => {
    expect(dayName(boardState(null), made)).toBe('Today');
    expect(dayName(at({ isToday: false }), made)).toBe('Dec 30');
  });
});

describe('a board with nothing to ask for, or a key that cannot be read', () => {
  it('says so instead of waiting for prices for good', () => {
    const state = boardState(given({ quotes: null, holdings: [], references: [] }));
    expect(state.kind).toBe('empty');
    expect(statusText(state)).toContain('No symbols to show');
    const references = boardState(given({ quotes: null, holdings: [] }));
    expect(references.kind).toBe('waiting');
  });

  it('does not ask for a key that is saved already', () => {
    const state = boardState(given({ keySaved: false, keyUnreadable: true }));
    expect(state.kind).toBe('sample');
    expect(statusText(state)).toContain('the saved key cannot be read');
    expect(statusText(state)).not.toContain('add your');
  });
});

describe('a board that comes back into sight', () => {
  it('waits for a new table before it says there is no answer', () => {
    const state = boardState(given());
    const late = 1_000_000 + STALE_MS + 1;
    expect(isStale(state, late)).toBe(true);
    expect(isStale(state, late, late + GRACE_MS)).toBe(false);
    expect(isStale(state, late + GRACE_MS, late + GRACE_MS)).toBe(true);
    expect(dayName(state, late, late + GRACE_MS)).toBe('Today');
  });
});

describe('a key that Alpaca refuses', () => {
  it('says so instead of waiting for prices for good', () => {
    const state = boardState(given({ quotes: null, keyRefused: true }));
    expect(state.kind).toBe('waiting');
    expect(state.refused).toBe(true);
    expect(statusText(state)).toBe('Alpaca refuses the saved key · Settings › This scene');
  });

  it('says so over the figures of an earlier table, which stay', () => {
    const state = boardState(given({ keyRefused: true }));
    expect(state.kind).toBe('live');
    expect(statusText(state)).toContain('refuses the saved key');
    expect(state.model.tiles.map((tile) => tile.symbol)).toEqual(['MSFT']);
  });

  it('is not said of a board with nothing to ask for, or of a board without a key', () => {
    expect(
      boardState(given({ quotes: null, holdings: [], references: [], keyRefused: true })).refused,
    ).toBe(false);
    expect(statusText(boardState(given({ keySaved: false, keyRefused: true })))).toContain(
      'Sample data',
    );
    expect(boardState(given()).refused).toBe(false);
  });
});

describe('the hours under the chart of today', () => {
  const texts = (hours) => hourMarks(hours).map(([, text]) => text);

  it('follows the session, a half day too', () => {
    expect(texts({ open: '09:30', close: '16:00' })).toEqual([
      '9:30',
      '10:00',
      '12:00',
      '14:00',
      '16:00',
    ]);
    expect(texts({ open: '09:30', close: '13:00' })).toEqual(['9:30', '10:00', '12:00', '13:00']);
    expect(hourMarks({ open: '09:30', close: '13:00' })[2][0]).toBeCloseTo(2.5 / 3.5);
  });
});
