import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MENU_ICONS, menuIcons } from '../../app/main/menu-icons.js';

const load = (platform, dark) => {
  const images = [];
  const icons = menuIcons({
    dir: 'menu',
    platform,
    dark,
    createFromPath: (file) => {
      const image = { file: path.basename(file), template: false };
      image.setTemplateImage = (yes) => (image.template = yes);
      images.push(image);
      return image;
    },
  });
  return { icons, images };
};

describe('the icons of the tray menu', () => {
  it('takes the dark ink for a light menu and the light ink for a dark one on Windows', () => {
    expect(load('win32', false).icons.settings.file).toBe('settings.png');
    expect(load('win32', true).icons.settings.file).toBe('settings-dark.png');
    expect(load('win32', true).images.some((i) => i.template)).toBe(false);
  });

  it('gives macOS template images, which it colours itself', () => {
    const { images } = load('darwin', true);
    expect(images.map((i) => i.file)).toEqual(MENU_ICONS.map((name) => `${name}.png`));
    expect(images.every((i) => i.template)).toBe(true);
  });

  it('has every file, at both sizes and in both inks', () => {
    const dir = path.join(import.meta.dirname, '..', '..', 'assets', 'menu');
    for (const name of MENU_ICONS) {
      for (const suffix of ['', '@2x', '-dark', '-dark@2x']) {
        expect(fs.existsSync(path.join(dir, `${name}${suffix}.png`)), name + suffix).toBe(true);
      }
    }
  });
});
