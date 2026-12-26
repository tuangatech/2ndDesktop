/**
 * The page of the "Send error report..." window (v0.3 V3b), as one string, like about.js. It has one small script (the
 * buttons and the live text) and talks to the main process only through the bridge of `preload-report.cjs`; the script
 * is let through the page's content policy by its hash (no `unsafe-inline` for scripts), and every text is escaped here.
 */

import { createHash } from 'node:crypto';
import { escapeHtml } from './about.js';

// The script is fixed text (nothing in it comes from outside), so its hash is the same for every page.
const SCRIPT = `
const api = window.desktop2Report;
const what = document.getElementById('what');
const report = document.getElementById('report');
const note = document.getElementById('note');
let timer = 0;
let turn = 0;
async function refresh() {
  const mine = ++turn;
  const text = await api.build(what.value);
  if (mine === turn) report.value = text;
}
function say(text) { note.textContent = text; }
what.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(refresh, 120); });
document.getElementById('copy').addEventListener('click', async () => {
  say((await api.copy(what.value)) ? 'Copied.' : 'Could not copy.');
});
document.getElementById('issue').addEventListener('click', async () => {
  say((await api.openIssue(what.value))
    ? 'Your browser opened a form. The report is on your clipboard: paste it into the Report field.'
    : 'Could not open the browser. Use “Copy report” and paste it into a new issue.');
});
const address = document.getElementById('address');
if (address) address.addEventListener('click', async () => {
  say((await api.copyAddress()) ? 'Address copied.' : 'Could not copy.');
});
document.getElementById('cancel').addEventListener('click', () => api.cancel());
refresh().then(() => what.focus());
`;

export const scriptHash = () => `sha256-${createHash('sha256').update(SCRIPT).digest('base64')}`;

/**
 * @param {{name: string, supportAddress?: string, dark?: boolean}} content  `dark` as in `aboutHtml`
 * @returns {string}
 */
export function errorReportHtml({ name, supportAddress = '', dark = false }) {
  const support = supportAddress
    ? `<p class="small">No GitHub account? Write to <button id="address" class="link" type="button">${escapeHtml(supportAddress)}</button> (click to copy) and paste the report into the mail.</p>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src '${scriptHash()}'">
<title>Send error report</title>
<style>
  :root { color-scheme: ${dark ? 'dark' : 'light'}; }
  body { background: ${dark ? '#1e1e1e' : '#ffffff'}; color: ${dark ? '#f0f0f0' : '#1a1a1a'}; margin: 0; padding: 20px 24px; font: 13.5px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif; display: flex; flex-direction: column; height: 100vh; box-sizing: border-box; }
  h1 { margin: 0 0 6px; font-size: 18px; font-weight: 600; }
  p { margin: 8px 0 0; overflow-wrap: anywhere; }
  .small { font-size: 12.5px; opacity: 0.85; }
  label { display: block; margin-top: 12px; font-weight: 600; }
  textarea { width: 100%; box-sizing: border-box; margin-top: 4px; padding: 6px 8px; font: inherit; background: ${dark ? '#2a2a2a' : '#fafafa'}; color: inherit; border: 1px solid ${dark ? '#555' : '#bbb'}; border-radius: 4px; resize: none; }
  #what { height: 64px; }
  #report { flex: 1; min-height: 120px; font: 12px/1.4 ui-monospace, Consolas, Menlo, monospace; white-space: pre; }
  .buttons { display: flex; gap: 8px; margin-top: 14px; justify-content: flex-end; }
  button { font: inherit; padding: 5px 14px; border-radius: 4px; border: 1px solid ${dark ? '#666' : '#aaa'}; background: ${dark ? '#333' : '#f3f3f3'}; color: inherit; cursor: pointer; }
  button.primary { background: #2d6cdf; border-color: #2d6cdf; color: #fff; }
  button.link { padding: 0; border: 0; background: none; color: ${dark ? '#8ab4ff' : '#1a56c4'}; text-decoration: underline; }
  #note { min-height: 1.4em; margin-top: 8px; }
</style>
</head>
<body>
<h1>Send error report</h1>
<p>Below is exactly what will be shared. ${escapeHtml(name)} does not send this report by itself: "Open GitHub issue" opens your browser with a short form, and the report goes there only when you paste it and press the button on GitHub. <strong>An issue on GitHub is visible to everyone</strong>, and the address of the form holds what you wrote in the first box, so your browser keeps it in its history.</p>
<label for="what">What happened? (optional)</label>
<textarea id="what" maxlength="2000" placeholder="In your own words, as short as you like"></textarea>
<label for="report">The report</label>
<textarea id="report" readonly spellcheck="false"></textarea>
${support}
<div id="note" class="small" role="status"></div>
<div class="buttons">
<button id="cancel" type="button">Cancel</button>
<button id="copy" type="button">Copy report</button>
<button id="issue" type="button" class="primary">Open GitHub issue</button>
</div>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
