import { describe, expect, it } from 'vitest';
import { secureWebPreferences } from '../../app/main/web-preferences.js';

describe('secureWebPreferences', () => {
  it('sandboxes the page, isolates its world and gives it no Node', () => {
    expect(secureWebPreferences()).toEqual({
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    });
  });

  it('adds what the window needs', () => {
    expect(secureWebPreferences({ preload: '/p.cjs', spellcheck: false })).toEqual({
      preload: '/p.cjs',
      spellcheck: false,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    });
  });

  it('does not let a window turn one of the three off', () => {
    const prefs = secureWebPreferences({
      sandbox: false,
      contextIsolation: false,
      nodeIntegration: true,
    });
    expect(prefs.sandbox).toBe(true);
    expect(prefs.contextIsolation).toBe(true);
    expect(prefs.nodeIntegration).toBe(false);
  });
});
