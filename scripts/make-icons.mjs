// Renders the tray icons and the app icon from SVG to PNG (the first piece of `npm run assets`, Step 2).
// Usage: node scripts/make-icons.mjs
import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');

function renderSvg(svg, outPath, size) {
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
  fs.mkdirSync(path.dirname(path.join(root, outPath)), { recursive: true });
  fs.writeFileSync(path.join(root, outPath), png);
  console.log(`${outPath} (${size}px)`);
}

const render = (svgPath, outPath, size) =>
  renderSvg(fs.readFileSync(path.join(root, svgPath), 'utf8'), outPath, size);

// One coloured tile for Windows and macOS: it reads on a light and on a dark taskbar or menu bar alike, so there is no
// macOS template image and no light and dark pair.
// The `@2x` file is picked by Electron on screens scaled to 150% and more.
render('assets/tray/tray.svg', 'assets/tray/tray.png', 16);
render('assets/tray/tray.svg', 'assets/tray/tray@2x.png', 32);
// The icons of the tray menu (app/main/menu-icons.js): one thin-line drawing each, in a dark ink for a light menu (and
// for the macOS template image, which the system colours itself) and in a light ink for a dark menu.
for (const name of ['scenes', 'window', 'desktop', 'settings', 'quit']) {
  const svg = fs.readFileSync(path.join(root, `assets/menu/${name}.svg`), 'utf8');
  for (const [suffix, ink] of [
    ['', '#202020'],
    ['-dark', '#e4e4e4'],
  ]) {
    const inked = svg.replace('currentColor', ink);
    renderSvg(inked, `assets/menu/${name}${suffix}.png`, 16);
    renderSvg(inked, `assets/menu/${name}${suffix}@2x.png`, 32);
  }
}
// App icon. `build/icon.png` (Windows, and what electron-builder converts to .ico) uses the whole canvas. macOS does
// not shape icons itself, and its icon grid puts the rounded square at 824 of 1024 px, so the same drawing is
// scaled down for `build/icon-mac.png` (converted to .icns). `assets/app-icon.png` is the 256 px copy the app loads
// at run time (window icon, About box).
render('build/app-icon.svg', 'build/icon.png', 1024);
render('build/app-icon.svg', 'assets/app-icon.png', 256);

const MAC_SCALE = 824 / 896; // the drawing's square is 896 px of 1024; the macOS grid wants 824
const source = fs.readFileSync(path.join(root, 'build/app-icon.svg'), 'utf8');
const macSvg = source
  .replace(
    /(<svg[^>]*>)/,
    `$1<g transform="translate(512 512) scale(${MAC_SCALE}) translate(-512 -512)">`,
  )
  .replace('</svg>', '</g></svg>');
const macTemp = path.join(root, 'build/.app-icon-mac.svg');
fs.writeFileSync(macTemp, macSvg);
try {
  render('build/.app-icon-mac.svg', 'build/icon-mac.png', 1024);
} finally {
  fs.rmSync(macTemp, { force: true });
}
