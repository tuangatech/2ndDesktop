import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { errorReportHtml, scriptHash } from '../../app/main/error-report-page.js';

const scriptOf = (html) => html.match(/<script>([\s\S]*?)<\/script>/)[1];

describe('errorReportHtml', () => {
  it('lets exactly its one script run: the policy holds the hash of the script that is in the page', () => {
    const html = errorReportHtml({ name: '2ndDesktop' });
    const hash = `sha256-${createHash('sha256').update(scriptOf(html)).digest('base64')}`;
    expect(html).toContain(`script-src '${hash}'`);
    expect(scriptHash()).toBe(hash);
    expect(html).toContain("default-src 'none'");
    expect(html.match(/<script/g)).toHaveLength(1);
    expect(html).not.toContain('unsafe-eval');
    expect(html).not.toMatch(/script-src[^;"]*unsafe-inline/);
  });

  it('has the three buttons, the box for the player and the box with the report', () => {
    const html = errorReportHtml({ name: '2ndDesktop' });
    for (const id of ['cancel', 'copy', 'issue', 'what', 'report']) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toContain('Open GitHub issue');
    expect(html).toContain('Copy report');
    expect(html).toContain('visible to everyone');
  });

  it('shows the support address only when there is one, and escapes it', () => {
    expect(errorReportHtml({ name: '2ndDesktop' })).not.toContain('id="address"');
    const html = errorReportHtml({ name: '2ndDesktop', supportAddress: 'a<b>@example.org' });
    expect(html).toContain('id="address"');
    expect(html).toContain('a&lt;b&gt;@example.org');
    expect(html).not.toContain('a<b>@example.org');
  });

  it('uses its own colours for the dark and the light theme', () => {
    expect(errorReportHtml({ name: 'x', dark: true })).toContain('color-scheme: dark');
    expect(errorReportHtml({ name: 'x' })).toContain('color-scheme: light');
  });
});
