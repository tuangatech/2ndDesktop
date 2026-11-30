---
name: review-pr
description: Review a pull request of this repository as a senior engineer and post the result as a PR comment with a clear status, what was checked, must-fix, should-fix, optional and questions. Use when asked to review a PR or to check new PRs.
---

# review-pr

Review one PR (`/review-pr <number>`; with no number, every open PR that has no review of yours yet or has a new head commit since it). You read and report; you never merge, never open PRs, never push to the PR's branch.

## Steps

1. `git pull --rebase` on `main`, then `gh pr view <n>` (body, files, comments) and `gh pr checks <n> | awk -F'\t' '{print $1,$2}'`. **Read the status column before you say anything about CI**; "pending" is not green.
2. Check out the head detached (`git fetch origin <branch> && git checkout --detach origin/<branch>`). Run `npm run verify -- --quick`; run the full `npm run verify` when app code, tests or the build changed. If a test fails, run it alone and on `origin/main` before blaming the PR.
3. Read the whole diff (`git diff origin/main...HEAD`), not only the summary. Read the files around it when a change relies on them.
4. Prove claims you can: run the code in a throwaway script (outside the repo, in the scratchpad), turn a fix off and see its test fail, build with `npm run dist -- --publish never` when packaging changes. Remove what you built (`release/`) and any app you started.
5. Post one comment with `gh pr comment <n> --body-file <file>` (a file outside the repo), then `git checkout main`.

## What to check in this app

- **Scope:** one concern per PR, about 400 lines or fewer, no move mixed with a rename, no feature before its version starts (`docs/platform/03` 6.1).
- **Docs agree:** `docs/DECISIONS.md` (the log wins; a change of decision is a new dated line), `docs/platform/01` and `02`, `docs/STATUS.md`, the version plan in `implementation-plan/`. Numbers and names written in prose must match the code.
- **Security and privacy:** a scene is never trusted; the main process is the boundary; `contextIsolation` on, `nodeIntegration` off, sandbox on; one allowed network address at a time, no redirect, size and time limits, no cookies, a generic user agent; GitHub Actions: minimal `permissions`, values through `env:`, actions pinned by SHA. **No personal data** anywhere in the diff or the comment: no user names, home-folder paths, e-mail addresses, tokens.
- **Rules of the project (`CLAUDE.md`):** a scene never reads the clock (`host.clock`) or uses `Math.random` where a test needs the same result (`host.seed`); LF, `path.join`, no shell-only npm scripts; original art and sound only; pause when the desktop is covered; desktop mode takes no clicks and shows no HTML; memory limits (280 MB Windows, 375 MB macOS); no `Co-Authored-By` or "Generated with" line in commits.
- **Correctness:** edge cases (empty, huge, non-finite numbers, DST days, a clock set back, a second call, a failure halfway), errors that stop a timer or leave state behind, unhandled rejections.
- **Tests:** a new behaviour has a test that fails without it; a removed test is explained; a new test folder is in `vitest.config.js` or `playwright.config.js`; the proofs of `CLAUDE.md` (golden hash, baseline pictures) did not move.
- **macOS specifics** when the PR touches windows, focus, the Dock, signing or packaging: it cannot be proven on Windows, so say what you ran and what needs the owner at an unlocked Mac (a hand look). Never report a reading you could not take.

## Output

Start with one status line, then the lists. Leave a heading out when it is empty, except "Checked". Be concrete: file and line, the failing input, the fix in one sentence.

```
[Mac] Review of PR <n> at head `<sha>`. Status: **PASS** | **PASS WITH CHANGES** | **CHANGES REQUESTED** | **NOT CHECKED** (and one line why)

**Checked** (what you ran or read, with the result): verify, CI status column, diff read in full, probes, builds.
**Not checked** (and why): ...
**Must fix** (blocks the merge: a bug, a security or privacy problem, a broken rule, a wrong claim in the docs): 1. ...
**Should fix** (real but small, before or right after the merge): 1. ...
**Optional** (taste, nits, later): 1. ...
**Questions** (things you cannot decide from the code): 1. ...
```

Status rules: any must-fix means CHANGES REQUESTED; only should-fix or optional means PASS WITH CHANGES or PASS; PASS only when nothing blocks. Prefix the comment with the session's tag (`[Mac]` or `[Win]`). On a second look at a new head, say which earlier points are fixed (confirm against the new head, not the reply) and which are not, and run the checks again.
