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
      expect(shown.some((text) => text.includes('sample data'))).toBe(true);
      expect(shown.filter((text) => text.includes('$'))).toEqual([]);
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
