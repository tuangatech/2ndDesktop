// `npm run dist` and `npm run dist:test` (DEC-189): the build of the page, electron-builder with the arguments given
// here (the release workflow passes --publish never), and then the Mac disk image packed again with LZMA.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { repackDmgs } from './repack-dmg.mjs';

const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

run('npm', ['run', 'build'], { shell: process.platform === 'win32' });
const cli = createRequire(import.meta.url).resolve('electron-builder/cli.js');
run(process.execPath, [cli, ...process.argv.slice(2)]);
for (const { file, before, after } of repackDmgs('release')) {
  console.log(
    `  • repacking      file=${path.basename(file)} ${(before / 1e6).toFixed(1)} MB -> ${(after / 1e6).toFixed(1)} MB (ULMO)`,
  );
}
