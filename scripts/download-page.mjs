// The download page (GitHub Pages), made again at each published release (.github/workflows/pages.yml).
//   node scripts/download-page.mjs <release.json> <out-dir>
// <release.json> is `gh release view <tag> --json tagName,url,isPrerelease,assets`. The page is one static file with no
// request to anywhere else (no font, no script file, no analytics); the two buttons are links to the exact files of the
// release, so they never point at an old one, and a small inline script only marks the button that fits the computer.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = 'tuangatech/2ndDesktop';

const WIN = /^2ndDesktop-Setup-.+-x64\.exe$/;
const MAC = /^2ndDesktop-.+-arm64\.dmg$/;
const SUMS = 'SHA256SUMS.txt';

export function escapeHtml(text) {
  return String(text).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}

export function megabytes(bytes) {
  return `${Math.round(Number(bytes) / 1e6)} MB`;
}

/** The three files the page links to; a release without the two installers is not a release to point people at. */
export function pickAssets(assets) {
  const find = (test) =>
    assets.find((a) => (test instanceof RegExp ? test.test(a.name) : a.name === test));
  const win = find(WIN);
  const mac = find(MAC);
  if (!win || !mac) {
    throw new Error(
      `The release needs both installers; found: ${assets.map((a) => a.name).join(', ') || 'no files'}.`,
    );
  }
  return { win, mac, sums: find(SUMS) ?? null };
}

/** Only an address of this repository's release files is put in a link (a tampered JSON cannot send people elsewhere). */
export function safeUrl(url) {
  const prefix = `https://github.com/${REPO}/releases/download/`;
  if (typeof url !== 'string' || !url.startsWith(prefix))
    throw new Error(`Not a release file of ${REPO}: ${url}`);
  return url;
}

const SCRIPT = `(function () {
  var p = navigator.userAgent + ' ' + (navigator.platform || '');
  var touch = navigator.maxTouchPoints > 1;
  var which = /Mac/i.test(p) && !touch ? 'mac' : /Win/i.test(p) ? 'win' : '';
  if (!which) return;
  var el = document.getElementById(which);
  if (el) el.classList.add('yours');
})();`;

export function renderPage({ tag, assets, prerelease = true }) {
  const { win, mac, sums } = pickAssets(assets);
  const version = tag.replace(/^v/, '');
  const hash = createHash('sha256').update(SCRIPT).digest('base64');
  const csp = `default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'`;
  const button = (id, label, note, asset) =>
    `<a id="${id}" class="button" href="${escapeHtml(safeUrl(asset.url))}"><strong>${label}</strong><span>${escapeHtml(note)} &middot; ${escapeHtml(megabytes(asset.size))}</span></a>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<title>2ndDesktop</title>
<style>
  :root { color-scheme: light dark; --ink: #24303a; --quiet: #5d6b76; --paper: #f6f4ee; --card: #fff; --line: #d9d5c8; --accent: #2f6f8f; }
  @media (prefers-color-scheme: dark) { :root { --ink: #e6e9ec; --quiet: #9aa7b1; --paper: #161b20; --card: #1f262c; --line: #323b43; --accent: #7fb6d2; } }
  body { margin: 0; background: var(--paper); color: var(--ink); font: 17px/1.55 system-ui, -apple-system, 'Segoe UI', sans-serif; }
  main { max-width: 40rem; margin: 0 auto; padding: 3rem 1.25rem 4rem; }
  h1 { font-size: 2rem; margin: 0 0 .25rem; }
  h2 { font-size: 1.1rem; margin: 2.2rem 0 .5rem; }
  p { margin: .5rem 0; }
  .lead { color: var(--quiet); margin-bottom: 1.5rem; }
  .buttons { display: grid; gap: .75rem; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); }
  .button { display: block; padding: 1rem 1.1rem; border: 1px solid var(--line); border-radius: .6rem; background: var(--card); color: var(--ink); text-decoration: none; }
  .button strong { display: block; font-size: 1.1rem; }
  .button span { color: var(--quiet); font-size: .9rem; }
  .button:hover, .button:focus-visible { border-color: var(--accent); }
  .button.yours { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); }
  a { color: var(--accent); }
  code { font-size: .9em; }
  ol { padding-left: 1.3rem; }
  footer { margin-top: 2.5rem; color: var(--quiet); font-size: .9rem; }
</style>
</head>
<body>
<main>
<h1>2ndDesktop</h1>
<p class="lead">Your desktop, alive, and quiet about it. Version ${escapeHtml(version)}${prerelease ? ', a preview' : ''}.</p>
<div class="buttons">
${button('win', 'Windows', 'Windows 10 or 11, 64-bit', win)}
${button('mac', 'macOS', 'Apple silicon only (not Intel)', mac)}
</div>
<h2>Not signed yet</h2>
<p>This preview is not signed, so each system warns once. The warning is expected; it does not mean the file is damaged.</p>
<p><strong>Windows.</strong> Run the installer. If it says &ldquo;Windows protected your PC&rdquo;, click <em>More info</em>, then <em>Run anyway</em>.</p>
<p><strong>macOS.</strong> Open the disk image, drag 2ndDesktop to Applications and open it. It says &ldquo;Not Opened&rdquo;; click <em>Done</em>. Open <em>System Settings</em>, <em>Privacy &amp; Security</em>, scroll to <em>Security</em> and click <em>Open Anyway</em> next to 2ndDesktop. A second question has its own <em>Open Anyway</em>. After an update the same steps come again.</p>
<h2>Check what you downloaded</h2>
<p>${sums ? `<a href="${escapeHtml(safeUrl(sums.url))}">${SUMS}</a> has the SHA-256 of every file: ` : ''}<code>shasum -a 256 -c ${SUMS}</code> on a Mac, <code>Get-FileHash &lt;file&gt;</code> in PowerShell. GitHub also attests that each file was built by this project&rsquo;s release workflow from the tagged commit: <code>gh attestation verify &lt;file&gt; --repo ${REPO}</code>. That says where the file was built, not that the code was audited.</p>
<footer>
<p>No account, no ads. A daily count of the scene in use is sent. <a href="https://github.com/${REPO}/blob/${encodeURIComponent(tag)}/PRIVACY.md">What leaves your computer</a> &middot; <a href="https://github.com/${REPO}/blob/${encodeURIComponent(tag)}/README.md">README</a> &middot; <a href="https://github.com/${REPO}/releases/tag/${encodeURIComponent(tag)}">This release</a> &middot; <a href="https://github.com/${REPO}/blob/${encodeURIComponent(tag)}/SECURITY.md">Report a vulnerability</a></p>
</footer>
</main>
<script>${SCRIPT}</script>
</body>
</html>
`;
}

function main(argv) {
  const [jsonFile, outDir] = argv;
  if (!jsonFile || !outDir) {
    console.error('usage: download-page.mjs <release.json> <out-dir>');
    return 2;
  }
  const release = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  const html = renderPage({
    tag: release.tagName,
    assets: release.assets,
    prerelease: release.isPrerelease !== false,
  });
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.html'), html);
  // GitHub Pages runs Jekyll on a folder unless it finds this file; the page needs no Jekyll.
  fs.writeFileSync(path.join(outDir, '.nojekyll'), '');
  console.log(`wrote ${path.join(outDir, 'index.html')} for ${release.tagName}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
