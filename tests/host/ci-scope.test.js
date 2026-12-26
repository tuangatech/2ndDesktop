import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { changedFiles, mergedAfterItsRun, scopeOf, specsOf } from '../../scripts/ci-scope.mjs';

describe('what CI runs for a change', () => {
  it('only checks the format of documents', () => {
    expect(scopeOf(['README.md', 'TODO-Win.md', 'scenes/fishtank/DESIGN.md'])).toBe('docs');
    expect(scopeOf(['docs/scenes/lake/DESIGN.md', 'docs/scenes/lake/trees.png'])).toBe('docs');
    expect(scopeOf(['docs/icon/2nddesktop-app-icon.svg'])).toBe('docs');
  });

  it('takes the mockups and pictures of a scene as documents, and nothing else in its folder', () => {
    expect(scopeOf(['scenes/lake/mockups/trees.png', 'scenes/lake/pictures/lake-night.jpg'])).toBe(
      'docs',
    );
    expect(scopeOf(['scenes/lake/art/pictures/sky.png'])).toBe('scene');
    expect(scopeOf(['scenes/lake/pictures.js'])).toBe('scene');
    expect(scopeOf(['templates/scene/mockups/a.png'])).toBe('full');
  });

  it('runs the unit tests, not end to end, for unit tests and the changelog', () => {
    expect(scopeOf(['tests/host/ci-scope.test.js'])).toBe('unit');
    expect(scopeOf(['scenes/fishtank/tests/tank.test.js', 'README.md'])).toBe('unit');
    expect(scopeOf(['CHANGELOG.md'])).toBe('unit');
    expect(scopeOf(['CHANGELOG.md', 'docs/STATUS.md'])).toBe('unit');
  });

  it('runs the host and only the changed scenes end to end for a change inside scene folders', () => {
    expect(scopeOf(['scenes/lake/art/snow.js'])).toBe('scene');
    expect(scopeOf(['scenes/fishtank/art/kelp.svg', 'scenes/farmhouse/scene.json'])).toBe('scene');
    expect(scopeOf(['scenes/fishtank/tests/golden.spec.js'])).toBe('scene');
    expect(
      scopeOf(['scenes/lake/index.js', 'scenes/lake/tests/life.test.js', 'docs/STATUS.md']),
    ).toBe('scene');
    expect(scopeOf(['scenes/lake/index.js', 'CHANGELOG.md'])).toBe('scene');
    // One file outside the scenes, even a documents-only change beside it, decides: everything.
    expect(scopeOf(['scenes/lake/index.js', 'shared/sky.js'])).toBe('full');
    expect(scopeOf(['scenes/lake/index.js', 'tests/e2e/helpers.js'])).toBe('full');
  });

  it('gives Playwright the host tests and the folder of each changed scene, once', () => {
    expect(specsOf(['scenes/lake/index.js', 'scenes/lake/art/snow.js'])).toEqual([
      'tests/e2e',
      'scenes/lake/',
    ]);
    expect(specsOf(['scenes/lake/a.js', 'docs/STATUS.md', 'scenes/farmhouse/b.js'])).toEqual([
      'tests/e2e',
      'scenes/farmhouse/',
      'scenes/lake/',
    ]);
  });

  it.each([
    'app/main/main.js',
    'assets/app-icon.png',
    'build/icon.png',
    'tests/e2e/helpers.js',
    'tests/e2e/host-windows.spec.js',
    'templates/scene/tests/state.test.js',
    'scripts/ci-scope.mjs',
    'shared/sky.js',
    'scenes/stray.js',
    'scenes/lake.js',
    'scenes/Lake/index.js',
    'scenes/lake x/index.js',
    'templates/scene/index.js',
    '.github/workflows/ci.yml',
    'package.json',
  ])('runs everything for %s, alone or among documents', (file) => {
    expect(scopeOf([file])).toBe('full');
    expect(scopeOf(['README.md', file])).toBe('full');
  });

  it('runs everything when the change cannot be worked out', () => {
    expect(scopeOf([])).toBe('full');
    expect(changedFiles('')).toBeNull();
    expect(changedFiles('0'.repeat(40))).toBeNull();
    expect(changedFiles('HEAD')).toEqual([]);
  });
});

describe('the run after the merge of a pull request', () => {
  /** A repository where `main` has one commit; returns helpers to commit a file, branch and merge as GitHub does. */
  function repo() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-scope-'));
    const git = (...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 'test@users.noreply.github.com');
    git('config', 'user.name', 'test');
    git('config', 'commit.gpgsign', 'false');
    const commit = (file) => {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.appendFileSync(path.join(dir, file), 'x\n');
      git('add', '-A');
      git('commit', '-q', '-m', `change ${file}`);
    };
    const merge = (branch, subject) => git('merge', '-q', '--no-ff', '-m', subject, branch);
    return { dir, git, commit, merge };
  }
  const subject = 'Merge pull request #7 from someone/branch';

  it('is not run again when main gained only documents since the branch was cut', () => {
    const { dir, git, commit, merge } = repo();
    commit('app/a.js');
    git('switch', '-q', '-c', 'branch');
    commit('scenes/lake/index.js');
    git('switch', '-q', 'main');
    commit('TODO-Win.md');
    commit('docs/STATUS.md');
    merge('branch', subject);
    expect(mergedAfterItsRun(dir)).toBe(true);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('is run when main gained code beside the branch', () => {
    const { dir, git, commit, merge } = repo();
    commit('app/a.js');
    git('switch', '-q', '-c', 'branch');
    commit('scenes/lake/index.js');
    git('switch', '-q', 'main');
    commit('shared/sky.js');
    merge('branch', subject);
    expect(mergedAfterItsRun(dir)).toBe(false);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('is run for any other commit, a merge that is not a pull request included', () => {
    const { dir, git, commit, merge } = repo();
    commit('app/a.js');
    git('switch', '-q', '-c', 'branch');
    commit('scenes/lake/index.js');
    git('switch', '-q', 'main');
    commit('TODO-Win.md');
    expect(mergedAfterItsRun(dir)).toBe(false); // a plain commit
    merge('branch', "Merge remote-tracking branch 'origin/branch'");
    expect(mergedAfterItsRun(dir)).toBe(false);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
