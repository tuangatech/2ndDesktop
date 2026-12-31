import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from '../../../tests/e2e/helpers.js';

// The market board in the real page (tests/e2e/contract.spec.js runs it through create, resize, options and dispose).
const marketDir = (options) => {
  const dir = makeDataDir();
  fs.writeFileSync(
    path.join(dir, 'settings.json'),
    JSON.stringify({ activeScene: 'market', sceneOptions: { market: options } }),
  );
  return dir;
};

const texts = (run) => run.page.evaluate(() => window.__scene.fishtank.debug.texts());

test.describe('the market board', () => {
  test('draws the sample day with money amounts hidden', async () => {
    const run = await launch({ dataDir: marketDir({}) });
    try {
      const shown = await texts(run);
      for (const expected of ['My portfolio', 'VOO', 'ONEQ', 'AAPL', 'TSLA']) {
        expect(shown).toContain(expected);
      }
      expect(shown.some((text) => text.startsWith('Sample data'))).toBe(true);
      expect(shown.filter((text) => text.includes('$'))).toEqual([]);
    } finally {
      await run.close();
    }
  });

  test('takes what the host tells it, and dims when the answers have stopped', async () => {
    const run = await launch({ dataDir: marketDir({}) });
    try {
      const tell = (minutesAgo) =>
        run.page.evaluate((ago) => {
          const quote = { previousClose: 100, price: 101, today: [100.5], daily: [99, 100] };
          window.__scene.fishtank.onData('quotes@1', {
            keySaved: true,
            holdings: [],
            references: [{ symbol: 'VOO', name: 'S&P 500' }],
            quotes: {
              updatedAt: window.__scene.clock.now() - ago * 60_000,
              time: '10:00',
              open: true,
              day: 'Dec 30',
              isToday: true,
              hours: { open: '09:30', close: '16:00' },
              steps: 78,
              dates: ['Dec 28', 'Dec 29'],
              symbols: { VOO: quote },
            },
          });
          return window.__scene.fishtank.debug.state();
        }, minutesAgo);
      expect(await tell(9)).toEqual({ kind: 'live', stale: false });
      expect((await texts(run)).join()).toContain('Add your holdings');
      expect(await texts(run)).not.toContain('AAPL');
      // With no further answer the scene sees in `update` that the table has grown old (a test calls it itself).
      const later = await run.page.evaluate(() => {
        window.__scene.clock.jump(2 * 60_000);
        window.__scene.fishtank.update(0.1);
        return window.__scene.fishtank.debug.state();
      });
      expect(later.stale).toBe(true);
      expect(await tell(11)).toEqual({ kind: 'live', stale: true });
      const old = await texts(run);
      expect(old).toContain('No answer from Alpaca since 10:00 ET, Dec 30');
      expect(old).toContain('Dec 30, from the previous close');
      expect(old.join()).not.toMatch(/Market open|Today/);
    } finally {
      await run.close();
    }
  });

  test('shows the amounts once they are not hidden', async () => {
    const run = await launch({ dataDir: marketDir({ hideAmounts: false }) });
    try {
      // The portfolio, its month and the twelve tiles.
      expect((await texts(run)).filter((text) => text.includes('$'))).toHaveLength(14);
    } finally {
      await run.close();
    }
  });
});
