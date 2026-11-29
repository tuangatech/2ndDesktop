// The small pieces of the release workflow that are worth a test (.github/workflows/release.yml, RELEASING.md).
//   node scripts/release-files.mjs check <tag>              the tag names the version of package.json
//   node scripts/release-files.mjs sums <dir>               writes <dir>/SHA256SUMS.txt for every file in <dir>
//   node scripts/release-files.mjs notes <tag> <out-file>   the CHANGELOG.md entry of the version, with the
//                                                            first-open and checking lines of a preview
// No shell-only commands: the same script runs on both runners.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SUMS_FILE = 'SHA256SUMS.txt';

/** `v0.3.0` and `v0.3.0-test` are the tag of version 0.3.0 (the suffix is for a trial run); `v0.3.1` is not. */
export function tagMatchesVersion(tag, version) {
  if (typeof tag !== 'string' || typeof version !== 'string' || version === '') return false;
  return tag === `v${version}` || tag.startsWith(`v${version}-`);
}

/** A tag with a suffix (`-beta.1`, `-test`) is a trial or a beta; every release of the preview years is a pre-release. */
export function versionOfTag(tag) {
  return String(tag).replace(/^v/, '');
}

/** The lines of `sha256sum -c` / `shasum -a 256 -c`: the hash, two spaces, the file name; sorted by name. */
export function sumsText(entries) {
  return (
    [...entries]
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
      .map(({ name, sha256 }) => `${sha256}  ${name}`)
      .join('\n') + '\n'
  );
}

/** The body of the entry for `version` in a CHANGELOG.md, or null when there is none or it is empty. */
export function changelogEntry(changelog, version) {
  const lines = changelog.replace(/\r\n/g, '\n').split('\n');
  const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const head = new RegExp(`^##\\s+\\[?v?${escaped}\\]?(\\s|$)`);
  const start = lines.findIndex((line) => head.test(line));
  if (start < 0) return null;
  let end = lines.findIndex((line, i) => i > start && /^##\s/.test(line));
  if (end < 0) end = lines.length;
  const body = lines
    .slice(start + 1, end)
    .join('\n')
    .trim();
  return body === '' ? null : body;
}

/** What the Release page says: the entry, then what a preview is and how to check a download. */
export function releaseBody(entry, tag) {
  return [
    entry,
    '',
    '---',
    '',
    `**A preview, not signed.** Windows shows "Windows protected your PC" (More info, then Run anyway); macOS (Apple silicon only) says "Not Opened" and needs Open Anyway twice, and again after each update. The first-open steps are in the [README](https://github.com/tuangatech/2ndDesktop/blob/${tag}/README.md).`,
    '',
    `**Check a download.** \`${SUMS_FILE}\` has the SHA-256 of every file (\`shasum -a 256 -c ${SUMS_FILE}\` on a Mac, \`Get-FileHash <file>\` in PowerShell). Each file is also attested by GitHub as built by this repository's release workflow from this commit: \`gh attestation verify <file> --repo tuangatech/2ndDesktop\`. The unsigned app is no more than that: the attestation says where the file was built, not that the code was audited.`,
    '',
  ].join('\n');
}

function sha256File(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function main(argv) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const [command, ...args] = argv;
  if (command === 'check') {
    const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
    if (!tagMatchesVersion(args[0], version)) {
      console.error(
        `The tag "${args[0]}" does not name the version of package.json ("${version}"): v${version} or v${version}-<suffix>.`,
      );
      return 1;
    }
    console.log(`tag ${args[0]} is version ${version}`);
    return 0;
  }
  if (command === 'sums') {
    const dir = args[0];
    const names = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && e.name !== SUMS_FILE)
      .map((e) => e.name);
    if (names.length === 0) {
      console.error(`No files in ${dir}.`);
      return 1;
    }
    const text = sumsText(
      names.map((name) => ({ name, sha256: sha256File(path.join(dir, name)) })),
    );
    fs.writeFileSync(path.join(dir, SUMS_FILE), text);
    process.stdout.write(text);
    return 0;
  }
  if (command === 'notes') {
    const [tag, out] = args;
    const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
    const version = versionOfTag(tag).replace(/-.*$/, '');
    // A trial run (a tag with a suffix) may be made before the entry of its version is written: it uses "Unreleased".
    const entry =
      changelogEntry(changelog, version) ??
      (tag.includes('-') ? changelogEntry(changelog, 'Unreleased') : null);
    if (entry === null) {
      console.error(`CHANGELOG.md has no entry for ${version} (RELEASING.md, step 2).`);
      return 1;
    }
    fs.writeFileSync(out, releaseBody(entry, tag));
    return 0;
  }
  console.error('usage: release-files.mjs check <tag> | sums <dir> | notes <tag> <out-file>');
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
