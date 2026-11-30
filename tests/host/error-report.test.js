import { describe, expect, it } from 'vitest';
import {
  ISSUE_TEMPLATE,
  LOG_LINES,
  MAX_REPORT_BYTES,
  MAX_URL_LENGTH,
  MAX_WHAT,
  NEW_ISSUE_URL,
  buildReport,
  cleanWhat,
  issueUrl,
} from '../../app/main/error-report.js';

const appInfo = {
  version: '0.3.0',
  platform: 'win32',
  arch: 'x64',
  electron: '45.4.1',
  chrome: '156.0.1',
};
const who = { home: 'C:\\Users\\Pat Example', userName: 'Pat Example' };
const base = { appInfo, mode: 'desktop', scene: { id: 'fishtank', name: 'Fish Tank' } };

describe('cleanWhat', () => {
  it('keeps text and new lines, drops other control characters, trims and cuts', () => {
    expect(cleanWhat('  it froze\r\nwhen I\ttried \u0007 this\u0000  ')).toBe(
      'it froze\nwhen I\ttried   this',
    );
    expect(cleanWhat('x'.repeat(MAX_WHAT + 500))).toHaveLength(MAX_WHAT);
  });

  it('gives an empty text for anything that is not text', () => {
    for (const value of [undefined, null, 5, {}, ['a']]) expect(cleanWhat(value)).toBe('');
  });
});

describe('buildReport', () => {
  it('has the facts, what the player wrote and the log, in that order', () => {
    const { text, facts } = buildReport(
      { ...base, whatHappened: 'The fish stopped.', logLines: ['one', 'two'] },
      who,
    );
    expect(text).toBe(
      [
        '2ndDesktop error report',
        'Version: 0.3.0',
        'System: win32 x64',
        'Electron 45.4.1, Chromium 156.0.1',
        'Display mode: desktop',
        'Scene: Fish Tank (fishtank)',
        '',
        'What happened:',
        'The fish stopped.',
        '',
        'Recent log (2 lines):',
        'one',
        'two',
      ].join('\n'),
    );
    expect(facts).toEqual({
      version: '0.3.0',
      system: 'win32 x64',
      scene: 'Fish Tank (fishtank)',
      mode: 'desktop',
    });
  });

  it('says so when nothing was written, and when there is no scene', () => {
    const { text } = buildReport({ appInfo, logLines: [] }, who);
    expect(text).toContain('What happened:\n(not written)\n');
    expect(text).toContain('Scene: none');
    expect(text).toContain('Recent log (0 lines):');
  });

  it('removes the home folder and the user name from everything, what the player wrote included', () => {
    const { text } = buildReport(
      {
        ...base,
        whatHappened:
          'See C:\\Users\\Pat Example\\Documents and /Users/pat/notes. I am Pat Example.',
        logLines: ['error at file:///C:/Users/Pat Example/AppData/app.js:10:5', 'user Pat Example'],
      },
      who,
    );
    expect(text).not.toMatch(/Pat Example/i);
    expect(text).not.toMatch(/Users[\\/]/);
    expect(text).toContain('~');
  });

  it('takes the last 200 lines of the log', () => {
    const lines = Array.from({ length: 500 }, (_, i) => `line ${i}`);
    const { text } = buildReport({ ...base, logLines: lines }, who);
    expect(text).toContain(`Recent log (${LOG_LINES} lines):`);
    expect(text).toContain('line 499');
    expect(text).toContain('line 300');
    expect(text).not.toContain('line 299\n');
  });

  it('stays under 64 KB by dropping the oldest log lines first', () => {
    const lines = Array.from(
      { length: 200 },
      (_, i) => `${String(i).padStart(3, '0')} ${'x'.repeat(2000)}`,
    );
    const { text } = buildReport({ ...base, logLines: lines }, who);
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(MAX_REPORT_BYTES);
    expect(text).toContain('199 xxx');
    expect(text).not.toContain('000 xxx');
    expect(text).toContain('Version: 0.3.0');
  });

  it('shows no more than the host knows: no settings, no records, no scene data', () => {
    const { text } = buildReport({ ...base, logLines: [] }, who);
    expect(text.split('\n').filter((l) => /:/.test(l)).length).toBeLessThan(10);
  });
});

describe('issueUrl', () => {
  const facts = {
    version: '0.3.0',
    system: 'win32 x64',
    scene: 'Fish Tank (fishtank)',
    mode: 'desktop',
  };

  it('is the new-issue page of this repository with the form and the short facts, and no log', () => {
    const url = new URL(issueUrl(facts, 'It froze.', who));
    expect(`${url.origin}${url.pathname}`).toBe(NEW_ISSUE_URL);
    expect(url.searchParams.get('template')).toBe(ISSUE_TEMPLATE);
    expect(url.searchParams.get('version')).toBe('0.3.0');
    expect(url.searchParams.get('system')).toBe('win32 x64');
    expect(url.searchParams.get('scene')).toBe('Fish Tank (fishtank)');
    expect(url.searchParams.get('what-happened')).toBe('It froze.');
    expect(url.searchParams.get('title')).toBe('Error report: 2ndDesktop 0.3.0 on win32 x64');
    // The form's report field is required and is not pre-filled: pressing Submit without pasting must be an error.
    expect(url.searchParams.has('log')).toBe(false);
  });

  it('is always an address on github.com, whatever the player wrote', () => {
    const href = issueUrl(
      facts,
      '"><script>alert(1)</script> https://evil.example/?a=b&template=x',
      who,
    );
    expect(new URL(href).origin).toBe('https://github.com');
    expect(new URL(href).searchParams.get('template')).toBe(ISSUE_TEMPLATE);
  });

  it('cuts a long text to fit under the length limit, keeps the facts and says it was cut', () => {
    const href = issueUrl(facts, 'word '.repeat(1000), who);
    expect(href.length).toBeLessThanOrEqual(MAX_URL_LENGTH);
    const params = new URL(href).searchParams;
    expect(params.get('version')).toBe('0.3.0');
    expect(params.get('what-happened')).toMatch(/\.\.\. \(the whole text is in the report\)$/);
  });

  it('does not carry the home folder or the user name either', () => {
    const href = issueUrl(facts, 'in C:\\Users\\Pat Example\\x as Pat Example', who);
    expect(decodeURIComponent(href)).not.toMatch(/Pat Example/);
  });

  it('works with nothing written', () => {
    const params = new URL(issueUrl(facts, '', who)).searchParams;
    expect(params.get('what-happened')).toBe('');
  });
});
