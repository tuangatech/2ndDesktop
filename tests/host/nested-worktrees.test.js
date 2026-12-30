// Other sessions keep git worktrees under .claude/worktrees/: whole copies of the repository, which the tools that walk
// this folder must leave alone (DEC-241). Vitest needs nothing: its `include` starts at the root.
import fs from 'node:fs';
import path from 'node:path';
import { ESLint } from 'eslint';
import { getFileInfo } from 'prettier';
import { describe, expect, it } from 'vitest';
import playwright from '../../playwright.config.js';

const root = path.resolve(import.meta.dirname, '../..');
const nested = path.join(root, '.claude', 'worktrees', 'other', 'app', 'main', 'main.js');

describe('a worktree nested in the repository', () => {
  it('is not linted', async () => {
    expect(await new ESLint({ cwd: root }).isPathIgnored(nested)).toBe(true);
  });

  it('is not format-checked', async () => {
    const ignorePath = ['.gitignore', '.prettierignore'].map((name) => path.join(root, name));
    expect((await getFileInfo(nested, { ignorePath })).ignored).toBe(true);
  });

  // Playwright has no call that answers for one path: it reads .gitignore itself when told to.
  it('has no specs for Playwright', () => {
    expect(playwright.respectGitIgnore).toBe(true);
    const lines = fs.readFileSync(path.join(root, '.gitignore'), 'utf8').split(/\r?\n/);
    expect(lines).toContain('.claude/worktrees/');
  });
});
