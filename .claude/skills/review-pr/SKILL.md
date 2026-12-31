---
name: review-pr
description: Review pull requests of this repository as a senior engineer and post each result as a PR comment with a clear status, what was checked, must-fix, should-fix, optional and questions. Use when asked in plain words to review a PR, the latest or new PRs, or to check open PRs, new commits on a PR already reviewed, or the author's replies. Finds the PRs itself; no number needed.
---

# review-pr

Plain words are enough: "review PR 134", "pls review the latest PRs", "check new PRs", "any new commits on the PRs you reviewed?". With a number, review that PR. Without one, find the work yourself (below) and review every PR that needs it. You read and report; you never merge, never open PRs, never push to the PR's branch.

## Which PRs need a review

`gh pr list --state open --json number,title,headRefOid,author`, then for each PR read your own earlier reviews (the comments that start with `[Reviewer]`; older ones start with `[Mac]`; `gh pr view <n> --json comments`). A PR needs work when:

- **New:** it has no review of yours. Review it in full.
- **Updated:** its head commit is not the one your last review names (the review's first line has the short sha), or the author replied after your last review. Run a second look: diff the new head against the one you reviewed (`git diff <old>..<new>`), confirm each earlier point against the new head, then check what is new.
- **Unchanged:** nothing new since your review. Skip it and say so in one line.

Review PRs whoever opened them, also when this computer did: read the diff as a reviewer who did not write it. If nothing needs a review, answer in one line and stop. Say which PRs you will review before you start, then handle them one by one.

## Steps

1. `git pull --rebase` on `main` (PR comments are where reviews live; the `TODO-*.md` files may add requests), then `gh pr view <n>` (body, files, comments) and `gh pr checks <n> | cut -f1,2`. **Read the status column before you say anything about CI**; "pending" is not green.
2. Check out the head detached (`git fetch origin <branch> && git checkout --detach origin/<branch>`). **When `Check (macos-latest)` and `Check (windows-latest)` are green on that head, do not run the suite again** (DEC-252): read the run's `flaky` count (`gh run list --commit <head sha>` gives the run, then `gh run view <run-id> --log | grep -E "[0-9]+ flaky"`) and run a flaky test of the area the PR changed here, alone. Run here only the tests and probes for what looks doubtful, and what CI cannot show (the table "When to run what locally" in `CLAUDE.md`: focus, the baseline pictures, macOS behaviour, packaging). When a check is pending or red, say so in the status line: a local run does not stand in for CI. When you run a Playwright spec by hand, run `npm run build` first: the specs use the renderer in `dist/`, which is the one of the last build, not of the head you checked out. If a test fails, run it alone and on `origin/main` before blaming the PR.
3. Read the whole diff (`git diff origin/main...HEAD`), not only the summary. Read the files around it when a change relies on them.
4. Prove claims you can: run the code in a throwaway script (in the session's scratchpad folder, never in the repo or its parent folder), turn a fix off and see its test fail, build with `npm run dist -- --publish never` when packaging changes. Remove what you built (`release/`) and any app you started.
5. Write the review to `review-pr<n>.md` in the session's scratchpad folder (the full path is in the environment section of the session; if there is none, `$env:TEMP` on Windows or `$TMPDIR` on macOS; never in the repo or in `Weekend-Projects`), post it with `gh pr comment <n> --body-file <that full path>`, then `git checkout main`.

## What to check in this app

- **Scope:** one concern per PR, about 400 lines or fewer, no move mixed with a rename, no feature before its version starts (`docs/platform/03` 6.1).
- **Docs agree:** `docs/DECISIONS.md` (the log wins; a change of decision is a new dated line), `docs/platform/01` and `02`, `docs/STATUS.md`, the version plan in `implementation-plan/`. Numbers and names written in prose must match the code.
- **Security and privacy:** a scene is never trusted; the main process is the boundary; `contextIsolation` on, `nodeIntegration` off, sandbox on; one allowed network address at a time, no redirect, size and time limits, no cookies, a generic user agent; GitHub Actions: minimal `permissions`, values through `env:`, actions pinned by SHA. **No personal data** anywhere in the diff or the comment: no user names, home-folder paths, e-mail addresses, tokens.
- **Rules of the project (`CLAUDE.md`):** a scene never reads the clock (`host.clock`) or uses `Math.random` where a test needs the same result (`host.seed`); LF, `path.join`, no shell-only npm scripts; original art and sound only; pause when the desktop is covered; desktop mode takes no clicks and shows no HTML; memory limits (320 MB Windows, 410 MB macOS); no `Co-Authored-By` or "Generated with" line in commits.
- **Correctness:** edge cases (empty, huge, non-finite numbers, DST days, a clock set back, a second call, a failure halfway), errors that stop a timer or leave state behind, unhandled rejections.
- **Tests:** a new behaviour has a test that fails without it; a removed test is explained; a new test folder is in `vitest.config.js` or `playwright.config.js`; the proofs of `CLAUDE.md` (golden hash, baseline pictures) did not move.
- **macOS specifics** when the PR touches windows, focus, the Dock, signing or packaging: it cannot be proven on Windows, so say what you ran and what needs a test on a Mac (the owner runs it, with the screen unlocked and hands off the keyboard). Never report a reading you could not take.

## Output

Start with one status line, then the lists. Leave a heading out when it is empty, except "Checked". Be concrete: file and line, the failing input, the fix in one sentence.

```
[Reviewer] Review of PR <n> at head `<sha>`. Status: **PASS** | **PASS WITH CHANGES** | **CHANGES REQUESTED** | **NOT CHECKED** (and one line why)

**Checked** (what you ran or read, with the result): CI status column and `flaky` count, diff read in full, tests run here, probes, builds.
**Not checked** (and why): ...
**Must fix** (blocks the merge: a bug, a security or privacy problem, a broken rule, a wrong claim in the docs): 1. ...
**Should fix** (real but small, before or right after the merge): 1. ...
**Optional** (taste, nits, later): 1. ...
**Questions** (things you cannot decide from the code): 1. ...
```

Status rules: any must-fix means CHANGES REQUESTED; only should-fix or optional means PASS WITH CHANGES or PASS; PASS only when nothing blocks. Prefix the comment with `[Reviewer]`. On a second look at a new head, say which earlier points are fixed (confirm against the new head, not the reply) and which are not, and check CI again on the new head.
