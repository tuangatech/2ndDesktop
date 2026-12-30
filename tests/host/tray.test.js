import { describe, expect, it, vi } from 'vitest';

const tooltips = [];

vi.mock('electron', () => ({
  Menu: { buildFromTemplate: (template) => template },
  Tray: class {
    setToolTip(text) {
      tooltips.push(text);
    }
    on() {}
  },
  nativeImage: { createFromPath: (file) => file },
}));

const { createTray } = await import('../../app/main/tray.js');

describe('the tray icon', () => {
  it('names the app and its version when the pointer rests on it', () => {
    createTray({ trayDir: 'tray', version: '1.2.3', buildMenuTemplate: async () => [] });
    expect(tooltips).toEqual(['2ndDesktop v1.2.3']);
  });
});
