import { describe, expect, it } from 'vitest';
import { changedFiles, scopeOf, specsOf } from '../../scripts/ci-scope.mjs';

describe('what CI runs for a change', () => {
  it('only checks the format of documents', () => {
    expect(scopeOf(['README.md', 'TODO-Win.md', 'scenes/fishtank/DESIGN.md'])).toBe('docs');
    expect(scopeOf(['docs/scenes/lake/DESIGN.md', 'docs/scenes/lake/trees.png'])).toBe('docs');
    expect(scopeOf(['docs/icon/2nddesktop-app-icon.svg'])).toBe('docs');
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
