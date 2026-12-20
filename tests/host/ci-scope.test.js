import { describe, expect, it } from 'vitest';
import { changedFiles, scopeOf } from '../../scripts/ci-scope.mjs';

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

  it.each([
    'app/main/main.js',
    'assets/app-icon.png',
    'build/icon.png',
    'scenes/fishtank/art/kelp.svg',
    'scenes/farmhouse/scene.json',
    'tests/e2e/helpers.js',
    'tests/e2e/host-windows.spec.js',
    'scenes/fishtank/tests/golden.spec.js',
    'templates/scene/tests/state.test.js',
    'scripts/ci-scope.mjs',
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
