import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  escapeHtml,
  megabytes,
  pickAssets,
  renderPage,
  safeUrl,
} from '../../scripts/download-page.mjs';

const base = 'https://github.com/tuangatech/2ndDesktop/releases/download/v0.3.0/';
const assets = [
  { name: 'latest.yml', url: `${base}latest.yml`, size: 400 },
  {
    name: '2ndDesktop-Setup-0.3.0-x64.exe',
    url: `${base}2ndDesktop-Setup-0.3.0-x64.exe`,
    size: 122_491_458,
  },
  {
    name: '2ndDesktop-0.3.0-arm64.dmg',
    url: `${base}2ndDesktop-0.3.0-arm64.dmg`,
    size: 114_500_000,
  },
  {
    name: '2ndDesktop-0.3.0-arm64.zip',
    url: `${base}2ndDesktop-0.3.0-arm64.zip`,
    size: 111_100_000,
  },
  { name: 'SHA256SUMS.txt', url: `${base}SHA256SUMS.txt`, size: 300 },
];

describe('the download page', () => {
  it('links the exact installers of the release and the checksums', () => {
    const html = renderPage({ tag: 'v0.3.0', assets });
    expect(html).toContain(`href="${base}2ndDesktop-Setup-0.3.0-x64.exe"`);
    expect(html).toContain(`href="${base}2ndDesktop-0.3.0-arm64.dmg"`);
    expect(html).toContain(`href="${base}SHA256SUMS.txt"`);
    expect(html).not.toContain('.zip"');
    expect(html).toContain('122 MB');
    expect(html).toContain('Version 0.3.0, a preview');
  });

  it('says Apple silicon in words and gives the first-open steps and the two ways to check a file', () => {
    const html = renderPage({ tag: 'v0.3.0', assets });
    expect(html).toContain('Apple silicon only');
    expect(html).toContain('Open Anyway');
    expect(html).toContain('Run anyway');
    expect(html).toContain('gh attestation verify');
    expect(html).toContain('SHA256SUMS.txt');
  });

  it('asks for nothing outside itself: no external address in a src, a link tag or the style', () => {
    const html = renderPage({ tag: 'v0.3.0', assets });
    expect(html).not.toMatch(/<(img|link|iframe)\b/i);
    expect(html).not.toMatch(/<script[^>]*\bsrc=/i);
    expect(html).not.toMatch(/url\(/);
  });

  it('allows only its own inline script, by the hash in its policy', () => {
    const html = renderPage({ tag: 'v0.3.0', assets });
    const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
    const hash = createHash('sha256').update(script).digest('base64');
    expect(html).toContain(`script-src 'sha256-${hash}'`);
    expect(html).toContain("default-src 'none'");
    expect(html.match(/<script/g)).toHaveLength(1);
  });

  it('refuses a release without both installers, and a link that is not a file of this repository', () => {
    expect(() => pickAssets(assets.filter((a) => !a.name.endsWith('.dmg')))).toThrow(
      /both installers/,
    );
    expect(() => pickAssets([])).toThrow(/no files/);
    expect(() => safeUrl('https://example.com/2ndDesktop-0.3.0-arm64.dmg')).toThrow();
    expect(() => safeUrl(undefined)).toThrow();
    const bad = assets.map((a) =>
      a.name.endsWith('.dmg') ? { ...a, url: 'https://evil.example/x.dmg' } : a,
    );
    expect(() => renderPage({ tag: 'v0.3.0', assets: bad })).toThrow();
  });

  it('works without the checksums file (the line about it stays, the link goes)', () => {
    const html = renderPage({
      tag: 'v0.3.0',
      assets: assets.filter((a) => a.name !== 'SHA256SUMS.txt'),
    });
    expect(html).not.toContain(`href="${base}SHA256SUMS.txt"`);
  });

  it('escapes what comes from outside', () => {
    expect(escapeHtml('<a href="x">&\'')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;');
    const html = renderPage({ tag: 'v0.3.0"><script>x</script>', assets });
    expect(html).not.toContain('"><script>x');
    expect(megabytes(114_500_000)).toBe('115 MB');
  });
});
