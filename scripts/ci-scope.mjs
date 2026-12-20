// Which checks CI runs for a change (DEC-172). `.github/workflows/ci.yml` passes the commit to compare with and reads
// `scope` from the step's output:
//   docs  only Markdown files and files under docs/: the format check
//   unit  also unit test files and CHANGELOG.md (a unit test reads it): lint, format check, unit tests
//   full  anything else, and whenever the change cannot be worked out: everything, the build and end to end included

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// By place or ending, never by the kind of a picture: outside docs/ a .png is an icon or the art of a scene.
const isDoc = (file) =>
  file.startsWith('docs/') || (file.endsWith('.md') && file !== 'CHANGELOG.md');

// What Vitest runs (vitest.config.js). Nothing else imports these files; a helper beside them is not one.
const isUnitTest = (file) => /^(tests\/host|scenes\/[^/]+\/tests)\/.+\.test\.js$/.test(file);

/**
 * @param {string[]} files  the changed files, with forward slashes
 * @returns {'docs'|'unit'|'full'}
 */
export function scopeOf(files) {
  if (files.length === 0) return 'full';
  if (files.every(isDoc)) return 'docs';
  const small = (file) => isDoc(file) || isUnitTest(file) || file === 'CHANGELOG.md';
  return files.every(small) ? 'unit' : 'full';
}

/**
 * The files that differ between `base` and HEAD, or null when that cannot be said: no base (a manual run, a tag), or a
 * commit git does not have (all zeros for a new branch).
 */
export function changedFiles(base, cwd = process.cwd()) {
  if (!base) return null;
  try {
    // `-z`: names as they are, never quoted. `--no-renames`: a moved file counts at both places.
    const out = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', base, 'HEAD'], {
      cwd,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return out.split('\0').filter(Boolean);
  } catch {
    return null;
  }
}

function main([base]) {
  const files = changedFiles(base) ?? [];
  const scope = scopeOf(files);
  console.log(['Changed files:', ...files, `Scope: ${scope}`].join('\n'));
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `scope=${scope}\n`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
