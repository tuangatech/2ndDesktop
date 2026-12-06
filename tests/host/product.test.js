import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_ID, DEV_DATA_FOLDER, PRODUCT_NAME } from '../../app/main/product.js';

const root = path.join(import.meta.dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

describe('the product names (one place: app/main/product.js)', () => {
  it('are the ones of DEC-41 (bundle id, product name)', () => {
    expect(PRODUCT_NAME).toBe('2ndDesktop');
    expect(APP_ID).toBe('com.tuangatech.2nddesktop');
    expect(DEV_DATA_FOLDER).toBe('2ndDesktop (dev)');
  });

  it('agree with electron-builder.yml, package.json and the window page, which cannot import them', () => {
    const builder = read('electron-builder.yml');
    expect(builder.split(/\r?\n/)).toContain(`appId: ${APP_ID}`);
    expect(builder.split(/\r?\n/)).toContain(`productName: ${PRODUCT_NAME}`);
    const pkg = JSON.parse(read('package.json'));
    expect(pkg.name).toBe('2nddesktop');
    // At run time Electron names the data folder from package.json, not from electron-builder.yml (DEC-41).
    expect(pkg.productName).toBe(PRODUCT_NAME);
    expect(pkg.desktop2.channel).toBe('release');
    expect(pkg.fishtank).toBeUndefined();
    const html = read('app/page/index.html');
    expect(html).toContain(`<title>${PRODUCT_NAME}</title>`);
    expect(html).toContain(`<span class="grip">${PRODUCT_NAME}</span>`);
  });

  it('ships the manifests of the scenes, which the main process reads to choose the scene', () => {
    expect(read('electron-builder.yml').split(/\r?\n/)).toContain('  - scenes/*/scene.json');
  });

  it('ships every file the main process imports from outside app/main (the page source is not shipped)', () => {
    const shipped = read('electron-builder.yml')
      .split(/\r?\n/)
      .filter((line) => line.startsWith('  - ') && !line.includes('*') && !line.includes("'"))
      .map((line) => line.slice(4));
    const outside = new Set();
    const walk = (dir) => {
      for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
        const file = `${dir}/${entry.name}`;
        if (entry.isDirectory()) walk(file);
        else if (/\.(js|cjs)$/.test(entry.name)) {
          for (const [, from] of read(file).matchAll(/^import .* from '(\.[^']+)'/gm)) {
            const target = path.posix.normalize(`${dir}/${from}`);
            if (!target.startsWith('app/main/')) outside.add(target);
          }
        }
      }
    };
    walk('app/main');
    // Only the shared helpers may be reached, and each must be on the list of shipped files.
    for (const target of outside) {
      expect(target.startsWith('shared/'), target).toBe(true);
      expect(shipped, target).toContain(target);
    }
    expect(shipped).toContain('shared/units.js');
  });

  it('ships for Apple silicon and English only on the Mac', () => {
    const lines = read('electron-builder.yml').split(/\r?\n/);
    expect(lines).toContain('  electronLanguages: en');
    const target = lines.indexOf('    - target: dmg');
    expect(lines[target + 1]).toBe('      arch: arm64');
  });
});
