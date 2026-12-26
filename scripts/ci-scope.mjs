// Which checks CI runs for a change (DEC-172). `.github/workflows/ci.yml` passes the commit to compare with and reads
// `scope` from the step's output:
//   docs  only Markdown files, files under docs/ and the pictures of a scene (`mockups/`, `pictures/`): the format check
//   unit  also unit test files and CHANGELOG.md (a unit test reads it): lint, format check, unit tests
//   scene a change inside the folders of one or more scenes (`scenes/<id>/`), besides documents and unit tests: the
//         checks of `unit`, the build, and the end-to-end tests of the host (`tests/e2e`) and of the changed scenes only;
//         the end-to-end tests of the other scenes are left out (a scene shares nothing with another one but `shared/`,
//         which is `full`). The step output `specs` holds the paths to give Playwright.
//   A push to `main` that is the merge of a pull request, when `main` gained only documents since the branch was cut, counts
//   as `docs`: the code in it is the code the pull request's own run checked (`mergedAfterItsRun`).
//   full  anything else, and whenever the change cannot be worked out: everything, the build and end to end included

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// By place or ending, never by the kind of a picture: elsewhere a .png is an icon or the art of a scene. A scene's
// `mockups/` (drawn before it was built) and `pictures/` (how it looks now) are read by people only (DEC-196).
const SCENE_PICTURES = /^scenes\/[a-z0-9][a-z0-9-]*\/(mockups|pictures)\//;
const isDoc = (file) =>
  file.startsWith('docs/') ||
  SCENE_PICTURES.test(file) ||
  (file.endsWith('.md') && file !== 'CHANGELOG.md');

// What Vitest runs (vitest.config.js). Nothing else imports these files; a helper beside them is not one.
const isUnitTest = (file) => /^(tests\/host|scenes\/[^/]+\/tests)\/.+\.test\.js$/.test(file);

// The id of the scene a file belongs to: `scenes/<id>/...`. The id is a folder name from the pull request, so it must be
// a plain lowercase-dash name before it goes near a command line (the repository's rule for names).
const sceneOf = (file) => /^scenes\/([a-z0-9][a-z0-9-]*)\/./.exec(file)?.[1] ?? null;

/**
 * @param {string[]} files  the changed files, with forward slashes
 * @returns {'docs'|'unit'|'scene'|'full'}
 */
export function scopeOf(files) {
  if (files.length === 0) return 'full';
  if (files.every(isDoc)) return 'docs';
  const small = (file) => isDoc(file) || isUnitTest(file) || file === 'CHANGELOG.md';
  if (files.every(small)) return 'unit';
  return files.every((file) => small(file) || sceneOf(file)) ? 'scene' : 'full';
}

/**
 * The paths Playwright gets for the `scene` scope: the host's end-to-end tests and those of each changed scene. A
 * filter is a pattern on the path, so a scene's folder is `scenes/<id>/`, with its slash.
 * @param {string[]} files
 * @returns {string[]}
 */
export function specsOf(files) {
  const ids = [...new Set(files.map(sceneOf).filter(Boolean))].sort();
  return ['tests/e2e', ...ids.map((id) => `scenes/${id}/`)];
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

/**
 * True when HEAD is the merge commit of a pull request (GitHub's own words, "Merge pull request #n from ...") and `main`
 * gained nothing but documents between the commit the branch was cut from and the commit `main` was at: the code of the
 * merge is then the code the run of the pull request checked (its merge with `main` had the same code), so the run after
 * the merge would only repeat it. Anything else, a stale branch with code on `main` beside it included, is false.
 * The rule that a pull request is merged only on green checks (CLAUDE.md) is what this relies on.
 */
export function mergedAfterItsRun(cwd = process.cwd()) {
  const git = (...args) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    const [parents, subject] = git('log', '-1', '--format=%P%n%s', 'HEAD').trim().split('\n');
    const [first, second, ...more] = parents.split(' ');
    if (!second || more.length > 0 || !/^Merge pull request #\d+ from /.test(subject)) return false;
    const cut = git('merge-base', first, second).trim();
    const gained = git('diff', '--name-only', '--no-renames', '-z', cut, first)
      .split('\0')
      .filter(Boolean);
    return gained.every(isDoc);
  } catch {
    return false;
  }
}

function main([base]) {
  const files = changedFiles(base) ?? [];
  const scope = base && mergedAfterItsRun() ? 'docs' : scopeOf(files);
  console.log(['Changed files:', ...files, `Scope: ${scope}`].join('\n'));
  if (process.env.GITHUB_OUTPUT) {
    const specs = scope === 'scene' ? `specs=${specsOf(files).join(' ')}\n` : '';
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `scope=${scope}\n${specs}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
