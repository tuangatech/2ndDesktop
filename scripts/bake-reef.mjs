// Builds the fish tank's two rocks once, when the app is built, and writes them to assets/meshes/fishtank-reef.json
// (DEC-248). The tank reads them instead of building them at every start (scenes/fishtank/view/reef3d/baked.js).
// The same code builds them (reefPlan.js), so the picture is the same.
// Usage: node scripts/bake-reef.mjs   (also run by `npm run assets`, `npm run build` and `npm run dev`)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import { DECOR_SEED } from '../scenes/fishtank/game/tank.js';
import { ARRAYS } from '../scenes/fishtank/view/reef3d/baked.js';
import { buildReef } from '../scenes/fishtank/view/reef3d/reefPlan.js';

/** The other side of `unpackReef`. */
export function packReef(reef) {
  const parts = [];
  const rocks = {};
  for (const [name, rock] of Object.entries(reef)) {
    const rest = { ...rock };
    const arrays = {};
    for (const key of ARRAYS) {
      const array = rock[key];
      arrays[key] = [array.constructor.name, array.length];
      parts.push(Buffer.from(array.buffer, array.byteOffset, array.byteLength));
      delete rest[key];
    }
    rocks[name] = { ...rest, arrays };
  }
  return {
    rocks,
    bytes: zlib.deflateRawSync(Buffer.concat(parts), { level: 9 }).toString('base64'),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = path.join(import.meta.dirname, '..', 'assets', 'meshes', 'fishtank-reef.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const text = JSON.stringify(packReef(buildReef(DECOR_SEED)));
  fs.writeFileSync(file, text);
  console.log(`assets (fishtank): the rock built, ${Math.round(text.length / 1024)} kB`);
}
