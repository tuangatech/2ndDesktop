// Packs the Mac disk images of a build again with LZMA (format ULMO, macOS 10.15 and later; electron-builder's own list
// of formats stops at bzip2, and it writes latest-mac.yml after any of its hooks, so this runs after it: scripts/dist.mjs).
// The image holds the same files in the same layout. The feed names the file with its SHA-512 and its size, so the feed
// is patched, and the block map of the image (nothing reads it: the Mac updater uses the zip) is deleted.
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { patchFeed } from './slim-package.mjs';

/** Packs every .dmg of `dir` again; returns [{ file, before, after }]. A failure leaves that image as it was. */
export function repackDmgs(dir) {
  const done = [];
  if (process.platform !== 'darwin' || !fs.existsSync(dir)) return done;
  for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.dmg'))) {
    const file = path.join(dir, name);
    const packed = path.join(dir, `${name}.ulmo.dmg`);
    try {
      execFileSync('hdiutil', ['convert', file, '-format', 'ULMO', '-o', packed, '-quiet'], {
        stdio: 'inherit',
      });
      const before = fs.statSync(file).size;
      fs.renameSync(packed, file);
      const bytes = fs.readFileSync(file);
      const sha512 = crypto.createHash('sha512').update(bytes).digest('base64');
      const feed = path.join(dir, 'latest-mac.yml');
      if (fs.existsSync(feed)) {
        fs.writeFileSync(
          feed,
          patchFeed(fs.readFileSync(feed, 'utf8'), name, sha512, bytes.length),
        );
      }
      fs.rmSync(`${file}.blockmap`, { force: true });
      done.push({ file, before, after: bytes.length });
    } catch (error) {
      fs.rmSync(packed, { force: true });
      console.warn(
        `  • repacking      ${name} failed, the image stays as it was: ${error.message}`,
      );
    }
  }
  return done;
}
