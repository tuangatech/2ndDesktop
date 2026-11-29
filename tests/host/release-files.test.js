import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  changelogEntry,
  releaseBody,
  sumsText,
  tagMatchesVersion,
  versionOfTag,
} from '../../scripts/release-files.mjs';

const root = path.join(import.meta.dirname, '..', '..');

describe('the tag of a release', () => {
  it('names the version of package.json, with an optional suffix for a trial run', () => {
    expect(tagMatchesVersion('v0.3.0', '0.3.0')).toBe(true);
    expect(tagMatchesVersion('v0.3.0-test', '0.3.0')).toBe(true);
    expect(tagMatchesVersion('v0.3.0-beta.1', '0.3.0')).toBe(true);
  });

  it('is refused when it names another version, a prefix of it, or no version', () => {
    expect(tagMatchesVersion('v0.3.1', '0.3.0')).toBe(false);
    expect(tagMatchesVersion('v0.3.00', '0.3.0')).toBe(false);
    expect(tagMatchesVersion('v0.3', '0.3.0')).toBe(false);
    expect(tagMatchesVersion('0.3.0', '0.3.0')).toBe(false);
    expect(tagMatchesVersion('v0.3.0', '')).toBe(false);
    expect(tagMatchesVersion(undefined, '0.3.0')).toBe(false);
  });

  it('gives its version without the v', () => {
    expect(versionOfTag('v0.3.0-test')).toBe('0.3.0-test');
  });
});

describe('SHA256SUMS.txt', () => {
  it('has the hash, two spaces and the name, sorted by name, ending in a newline', () => {
    const text = sumsText([
      { name: 'b.dmg', sha256: 'bb' },
      { name: 'a.exe', sha256: 'aa' },
    ]);
    expect(text).toBe('aa  a.exe\nbb  b.dmg\n');
  });

  it('is what the script writes for a folder, and leaves its own earlier copy out', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sums-'));
    try {
      fs.writeFileSync(path.join(dir, 'one.txt'), 'abc');
      fs.writeFileSync(path.join(dir, 'SHA256SUMS.txt'), 'old');
      execFileSync(process.execPath, [
        path.join(root, 'scripts', 'release-files.mjs'),
        'sums',
        dir,
      ]);
      expect(fs.readFileSync(path.join(dir, 'SHA256SUMS.txt'), 'utf8')).toBe(
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  one.txt\n',
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the release notes', () => {
  const changelog =
    '# Changelog\n\n## [0.3.0] - 2026-12-01\n\n- The weather.\n- The settings window.\n\n## 0.2.0\n\n- The farm house.\n';

  it('are the entry of the version, up to the next one', () => {
    expect(changelogEntry(changelog, '0.3.0')).toBe('- The weather.\n- The settings window.');
    expect(changelogEntry(changelog, '0.2.0')).toBe('- The farm house.');
  });

  it('are missing, not empty, when the version has no entry or an empty one', () => {
    expect(changelogEntry(changelog, '0.4.0')).toBeNull();
    expect(changelogEntry(changelog, '0.3')).toBeNull();
    expect(changelogEntry('## [0.3.0]\n\n## 0.2.0\n- x\n', '0.3.0')).toBeNull();
  });

  it('say that the preview is unsigned and how to check a download', () => {
    const body = releaseBody('- The weather.', 'v0.3.0');
    expect(body).toContain('- The weather.');
    expect(body).toContain('not signed');
    expect(body).toContain('SHA256SUMS.txt');
    expect(body).toContain('gh attestation verify');
  });

  it('exist for the version of package.json (RELEASING.md, step 2)', () => {
    // Only when the version is one that is released: 0.0.1 is the working version between releases.
    const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
    const text = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
    if (version !== '0.0.1') expect(changelogEntry(text, version)).not.toBeNull();
    expect(text).toMatch(/^# Changelog/);
  });
});
