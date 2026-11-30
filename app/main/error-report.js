// "Send error report..." (docs/platform/02 section 12.1, DEC-6, v0.3 V3b): the text of the report and the address of
// the pre-filled GitHub issue. Nothing here sends anything: the window shows the exact text, and the player presses
// "Open GitHub issue" (the browser opens a form that holds the short facts; the full report is on the clipboard to be
// pasted) or "Copy report". Plain Node, so it is unit-tested.
//
// Everything goes through `sanitize` (diagnostics.js), the same cleaner as "Copy diagnostics": the home folder and the
// user name never leave. The report is a short summary and the last 200 log lines, at most 64 KB. A scene's own log
// lines (a scene that is granted private data kinds could write task text) stay out of the text of the public issue;
// there are none yet (no `host.log`), so every line of the log is the host's. When scenes log, they are passed apart.

import { sanitize } from './diagnostics.js';
import { PRODUCT_NAME } from './product.js';

export const NEW_ISSUE_URL = 'https://github.com/tuangatech/2ndDesktop/issues/new';
export const ISSUE_TEMPLATE = 'error-report.yml'; // .github/ISSUE_TEMPLATE/error-report.yml
// The mailbox for a player with no GitHub account (DEC-6). DEC-6 says a dedicated address; until more than 10 people have
// sent a report it is the owner's own (DEC-97), and this is the only place it is written. The window shows the line about
// it only when it is set.
export const SUPPORT_ADDRESS = 'acuratesla@gmail.com';

export const LOG_LINES = 200;
export const MAX_WHAT = 2000; // characters of "What happened?"
export const MAX_REPORT_BYTES = 64 * 1024;
// GitHub documents an error for a long address and gives no number; the address stays under about 2,000 characters.
export const MAX_URL_LENGTH = 1900;

/** What the player typed: text, new lines kept, other control characters gone, at most `MAX_WHAT` characters. */
export function cleanWhat(value) {
  if (typeof value !== 'string') return '';
  return Array.from(value.replace(/\r\n?/g, '\n').slice(0, MAX_WHAT * 2), (c) => {
    const code = c.charCodeAt(0);
    return (code < 32 && c !== '\n' && c !== '\t') || code === 127 ? ' ' : c;
  })
    .join('')
    .trim()
    .slice(0, MAX_WHAT);
}

/**
 * @param {{appInfo: {version: string, platform: string, arch?: string, electron?: string, chrome?: string},
 *          mode?: string, scene?: {id?: string, name?: string}|null, whatHappened?: string, logLines?: string[]}} data
 * @param {{home?: string, userName?: string}} [who]
 * @returns {{text: string, facts: {version: string, system: string, scene: string, mode: string}}}
 */
export function buildReport(data, who) {
  const { appInfo, mode = 'unknown', scene = null, whatHappened = '', logLines = [] } = data;
  const what = sanitize(cleanWhat(whatHappened), who);
  const system = `${appInfo.platform} ${appInfo.arch ?? ''}`.trim();
  const sceneText = scene?.name
    ? `${scene.name}${scene.id ? ` (${scene.id})` : ''}`
    : (scene?.id ?? 'none');
  const head = [
    `${PRODUCT_NAME} error report`,
    `Version: ${appInfo.version}`,
    `System: ${system}`,
    `Electron ${appInfo.electron ?? '?'}, Chromium ${appInfo.chrome ?? '?'}`,
    `Display mode: ${mode}`,
    `Scene: ${sceneText}`,
    '',
    'What happened:',
    what || '(not written)',
    '',
  ];
  const make = (lines) =>
    sanitize([...head, `Recent log (${lines.length} lines):`, ...lines].join('\n'), who);

  let lines = logLines.slice(-LOG_LINES);
  let text = make(lines);
  // Over the limit: the oldest log lines go first.
  while (Buffer.byteLength(text) > MAX_REPORT_BYTES && lines.length > 0) {
    lines = lines.slice(Math.max(1, Math.ceil(lines.length / 10)));
    text = make(lines);
  }
  return {
    text,
    facts: { version: appInfo.version, system, scene: sceneText, mode },
  };
}

/**
 * The address of the pre-filled issue form (`.github/ISSUE_TEMPLATE/error-report.yml`; the fields are named by id).
 * The full report is too long for an address, so the form carries only the short facts and what the player wrote
 * (cut to fit); the rest is on the clipboard, to be pasted into the form's report field (which is required and so is
 * not pre-filled: pressing Submit with nothing pasted is an error).
 * @param {ReturnType<typeof buildReport>['facts']} facts
 * @param {string} whatHappened
 * @param {{home?: string, userName?: string}} [who]
 */
export function issueUrl(facts, whatHappened, who) {
  let what = sanitize(cleanWhat(whatHappened), who);
  let cut = false;
  const make = () => {
    const url = new URL(NEW_ISSUE_URL);
    const params = {
      template: ISSUE_TEMPLATE,
      title: `Error report: ${PRODUCT_NAME} ${facts.version} on ${facts.system}`,
      version: facts.version,
      system: facts.system,
      scene: facts.scene,
      'what-happened': cut ? `${what} ... (the whole text is in the report)` : what,
    };
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    return url.href;
  };
  let href = make();
  // Cut what the player wrote until the address fits; the facts are short and always stay.
  while (href.length > MAX_URL_LENGTH && what.length > 0) {
    what = what
      .slice(0, Math.max(0, what.length - Math.max(50, Math.ceil(what.length / 8))))
      .trimEnd();
    cut = true;
    href = make();
  }
  return href;
}
