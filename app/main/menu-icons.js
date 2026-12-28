// The icons of the tray menu (assets/menu/, drawn here; `node scripts/make-icons.mjs` renders them). Windows draws an icon as
// it is, so there is one in a dark ink for a light menu and one in a light ink for a dark menu, picked each time the menu
// opens. macOS takes the dark one as a template image and colours it itself. A scene's own items have no icon.
// Plain Node: `createFromPath` is Electron's (`nativeImage.createFromPath`), passed in, so this file is unit-tested.
import path from 'node:path';

export const MENU_ICONS = Object.freeze(['scenes', 'window', 'desktop', 'settings', 'quit']);

/**
 * @param {object} options
 * @param {string} options.dir  `assets/menu`
 * @param {string} options.platform  `process.platform`
 * @param {boolean} options.dark  the theme of the system now
 * @param {(file: string) => any} options.createFromPath  also picks the `@2x` file on a scaled screen
 * @returns {Record<string, any>}  one image per name of `MENU_ICONS`
 */
export function menuIcons({ dir, platform, dark, createFromPath }) {
  const mac = platform === 'darwin';
  const suffix = dark && !mac ? '-dark' : '';
  return Object.fromEntries(
    MENU_ICONS.map((name) => {
      const image = createFromPath(path.join(dir, `${name}${suffix}.png`));
      if (mac) image.setTemplateImage(true);
      return [name, image];
    }),
  );
}
