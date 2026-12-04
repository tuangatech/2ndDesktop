---
name: review-pr-comment
description: Handle the review comments on a pull request of this repository as the developer. A reviewer's comment is a claim, not an order - check each point against the code, decide fix, push back or ask, make the fixes, and draft the reply (prefix [Developer]) to show the owner before it is posted. Use when asked in plain words to check, answer or fix the review comments of a PR, or to look at the PR feedback. Finds the PR and the comment itself; no number needed.
---

# review-pr-comment

Plain words are enough: "check the review comments on PR 160", "answer the reviewer", "any new comments on my PRs?". With a number, handle that PR. Without one, find the PRs of this branch or the open PRs with a `[Reviewer]` comment (older ones start `[Mac]`) that you have not answered yet. You fix on the PR's own branch and draft the reply; **you never post the reply before the owner has seen it, never merge, never push to `main`.**

## Overview

A review is a claim about the code, made by someone who read a diff, not an order. It can be right, wrong, right but out of scope, or a question that only the owner can answer. Doing every point blindly adds bugs and noise; refusing without a check loses real bugs. So each point is checked against the code first, then one of three answers:

- **Fix**: the point is right (or right enough) and in scope. Change it, prove it, say where.
- **Push back**: the point is wrong, already handled, or against a decision of the log (`docs/DECISIONS.md`). Say why, with the line, the test or the DEC that shows it.
- **Ask**: it depends on something only the owner can decide (a new rule, a scope change, a trade-off, a DEC). Put the question, with your recommendation, in the report; leave the point open in the reply.

The reply is written for the reviewer and the owner reads it first. Every claim in it is something you ran or read.

## Procedure

1. **Get the facts.**
   - `gh pr view <n> --json number,title,headRefName,headRefOid,comments,reviews` and the inline comments (`gh api repos/{owner}/{repo}/pulls/<n>/comments`). Take the newest `[Reviewer]` review you have not answered (an answer of yours starts `[Developer]`; later comments by the owner are context, not a review).
   - The review names the head it checked (first line, a short sha). If the PR head is newer, diff `<reviewed>..<head>`: some points may be fixed already. If the reviewed sha is not in the branch any more, say so in the reply.
   - Use a worktree or check out the PR branch only when the checkout is clean; the owner works in the same folder (commit with explicit paths, check the branch first). `gh pr checks <n> | cut -f1,2`: read the status column; "pending" is not green.
   - Number the points as the review does (Must fix 1, Should fix 2, Optional 1, Questions 1). Keep those numbers in the reply.

2. **Verify each point.** For every point, before any opinion:
   - Read the code it names, and the code around it; confirm the line and the behaviour exist at the head.
   - Reproduce what can be reproduced: run the failing input in a throwaway script (in the scratchpad folder, see step 5; never in the repo), run the named test alone, turn the code off and on.
   - Check the claim against the rules: `CLAUDE.md`, `docs/DECISIONS.md` (the log wins), `docs/platform/01` and `02`, the version plan in `implementation-plan/`.
   - A point you cannot reproduce is not yet wrong: say what you ran.

3. **Decide.** One answer per point, with its reason in one sentence:
   - **Fix** when verified and in scope, including small things you would have done anyway.
   - **Push back** when verified wrong, already handled, or contrary to a DEC. A change of a decision is the owner's: it becomes a new dated line in the log, never a quiet change. Push back when:
     - you ran the case and the code does the right thing (the failing input passes, the named line does not do what the review says);
     - the review reads an older head and the new head already fixes or removes the point;
     - the code is deliberate and a DEC, `docs/platform/*` or a comment in the code says why (cite it);
     - the fix would break another rule or proof of `CLAUDE.md` (a golden hash, the memory limits, "a scene never reads the clock");
     - the point is taste with no behaviour behind it, and the fix costs more than it gives (say so, and leave the choice to the owner when the reviewer insists).

     Do not push back because the fix is large, boring or late, or because you wrote the code. A push-back names its evidence (`file:line`, the test, the DEC id, the output of your probe) and is polite and short; if you cannot name evidence, it is an **Ask**, not a push-back.

   - **Ask** when it needs the owner, or when a fix would exceed the PR (one concern per PR, about 400 lines, no move mixed with a rename, no feature before its version starts). A good point that does not belong in this PR becomes a follow-up item, and the reply says so.
   - A request for changing app code, deleting or publishing, that you agree with, is still a fix you make on the branch; releasing, tagging and merging stay with the owner.

4. **Fix.**
   - On the PR's branch, one commit for each concern with a message that names the point; commit with explicit paths; no `Co-Authored-By` or "Generated with" line.
   - Every fix has a test that fails without it, or says why none can. Run `npm run verify -- --quick`, and the full `npm run verify` when `CLAUDE.md` (DEC-99) asks for it (`app/main/`, `app/page/`, `tests/e2e/`, the build, windows, focus; not for wording or style alone, DEC-104); tell the owner before a full run. After a build change, `npm run build` before a Playwright spec by hand.
   - A fix that moves the golden hash or a baseline picture is a stop: find what moved, do not widen the step.
   - Push with a plain `git push` (no force; if the branch has moved, merge, do not rewrite). Docs that the fix makes wrong (STATUS, the plan, the DEC text) are fixed in the same push.

5. **Draft the reply** in a file named `reply-pr<n>.md` in the **session's scratchpad directory** (the full path is given in the environment section of the session; use it, written out in full, and never a path relative to the repo). If the session has none, use the system temp folder (`$env:TEMP` on Windows, `$TMPDIR` on macOS). Never write it in the repo or in its parent folder (`Weekend-Projects`): it would be committed by mistake or left behind as litter. Post it later with `gh pr comment <n> --body-file <that full path>`. The throwaway probe scripts of step 2 go in the same folder. Start the reply with the prefix and the head:

   ```
   [Developer] Answer to the review of PR <n> at head `<reviewed sha>`; fixes pushed as `<new sha>`.

   **Fixed**: Must fix 1 - what changed, `file:line`, the test that proves it. ...
   **Not changed** (pushed back): Should fix 2 - the reason, with the line, the test or the DEC. ...
   **Open** (needs the owner or a later PR): Optional 1 - the question or the follow-up item. ...
   **Checked**: verify result, the CI status column of the new head, probes you ran.
   **For the reviewer**: what to look at again (only the delta), and anything you could not run.
   ```

   Rules: one line for each point, in the reviewer's numbers; plain words, concrete, no thanks or apology; the reply never claims a test passed that you did not run, and never says "CI is green" with a pending row; no personal data (names, home-folder paths, e-mail addresses, tokens).

6. **Report to the user, and stop.** Show: for each point the verdict (Fix, Push back or Ask) in one line with its reason; what you pushed (commit shas, the verify result); the **full text of the draft reply**; and the questions that need the owner, each with your recommendation. Say that nothing is posted. Post it only after the owner's yes (a change to the draft is made first), then say where it is posted. Do not merge: that is a separate step with its own rule (review PASS on the head and green rows).

## Red flags

Stop and think again when you notice yourself:

- doing a point because the reviewer wrote it, without having read the line it names ("they know best");
- pushing back because the fix is boring, large or late, and not because it is wrong;
- posting the reply, or any comment, before the owner has seen the draft;
- saying "fixed" for a point without a test that fails without the fix, or without having run the new head;
- answering a point in the reply that you did not number the way the review does, or answering only the easy ones;
- changing the code in a way the review did not ask for ("while I am here"), or widening the PR past one concern;
- rewriting history or force-pushing to answer a review (a new commit shows the reviewer the delta);
- editing a DEC, or deciding a question that is the owner's, in the reply;
- treating a review of an older head as if it were of the new one, or a review of this PR as if it covered another;
- calling a flaky or red check unrelated without running it alone and on `origin/main`;
- merging, tagging or deleting a branch as part of "answering the review".
