import { describe, expect, it } from 'vitest';
import { pagePolicy } from '../../app/main/page-policy.js';

const directives = (policy) =>
  Object.fromEntries(
    policy.split(';').map((part) => {
      const [name, ...sources] = part.trim().split(/\s+/);
      return [name, sources];
    }),
  );

describe('the content policy of the scene page', () => {
  it('allows nothing a line does not name, and no script, style or frame of any other kind', () => {
    const policy = directives(pagePolicy());
    expect(policy['default-src']).toEqual(["'none'"]);
    expect(policy['script-src']).toEqual(["'self'"]);
    expect(policy['style-src']).toEqual(["'self'"]);
    expect(policy['connect-src']).toEqual(["'self'"]);
    for (const name of ['frame-src', 'object-src', 'form-action', 'base-uri'])
      expect(policy[name], name).toEqual(["'none'"]);
    expect(pagePolicy()).not.toMatch(/unsafe-|wasm|\*|https?:/);
  });

  it('gives a development run only the dev server and the inline styles of its hot reload', () => {
    const dev = directives(pagePolicy({ dev: true }));
    expect(dev['style-src']).toEqual(["'self'", "'unsafe-inline'"]);
    expect(dev['connect-src']).toContain('ws://localhost:5173');
    expect(dev['script-src']).toEqual(["'self'"]);
  });
});
