// Draws the shop street concept (scenes/shopstreet/art) to an SVG and a PNG in the scene's mockups folder, the way
// scenes/farmhouse/mockups/farmhouse-autumn.svg was made for the farm house.
// Usage: node scripts/street-preview.mjs [outDir]   (also `npm run street:preview`)
import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs';
import path from 'node:path';
import { streetLayers } from '../scenes/shopstreet/art/street.js';
import { picturesToSvg } from '../scenes/shopstreet/art/toSvg.js';
import { DESIGN } from '../scenes/shopstreet/layout.js';

const root = path.join(import.meta.dirname, '..');
const outDir = path.resolve(process.argv[2] ?? path.join(root, 'scenes', 'shopstreet', 'mockups'));
fs.mkdirSync(outDir, { recursive: true });

const svg = picturesToSvg(streetLayers(), DESIGN);
fs.writeFileSync(path.join(outDir, 'street-autumn.svg'), svg);
const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1600 } }).render().asPng();
fs.writeFileSync(path.join(outDir, 'street-autumn-preview.png'), png);
console.log(
  `street concept: ${(svg.length / 1024).toFixed(0)} KB svg, ${(png.length / 1024).toFixed(0)} KB png in ${outDir}`,
);
