## What

<!-- One or two sentences: what this does. Name the step or item it belongs to (plan section, DEC-n, M-n, W-n).
     One concern per PR. Never mix a move with a rename. -->

## Why

<!-- The problem, or the decision behind it. -->

## Changes

<!-- The main changes, a bullet each: the part or file, then what it does now. Name anything removed, new settings,
     contract fields or network use.
     Over about 400 changed lines: say how many, and why it is not split. -->

## Behaviour to know

<!-- What a player or the next developer might not expect: interim states until a later step, old saved data,
     a choice you want the reviewer to check. Write "Nothing a player sees" if so. -->

## Checked

<!-- Say what you ran, where (Windows or macOS) and the result. Delete a line that does not apply.
     CLAUDE.md says which changes need which local run (DEC-99, DEC-104); CI is the full run. -->

- Lint and format:
- Unit tests (passed / failed):
- End-to-end (passed / skipped / failed):
- Golden hash and the two baseline pictures:
- New tests fail without the change:
- Removed tests, and why:

- [ ] Docs, `docs/STATUS.md` and `CLAUDE.md` match the code
- [ ] No personal data or secret (user name, home path, address, token) in the diff

## Not checked

<!-- Be plain: a platform not tried, a window not looked at by eye, a path not run. -->
