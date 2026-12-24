# The repository: GitHub settings and development notes

What a maintainer needs that is not in `README.md` (how to run it) or `CLAUDE.md` (the rules for a session). It was written down when the start-up document `docs/bootstrap/BOOTSTRAP.md` was removed (DEC-84); that document, with the copy script, stays in the git history of this repository: `git log --diff-filter=D -- docs/bootstrap` finds the commit, and `git show <commit>^:docs/bootstrap/BOOTSTRAP.md` prints it.

## 1. GitHub settings

The repository is public (`tuangatech/2ndDesktop`). Changing a shared setting needs the owner's yes; the Windows session's `gh` does it.

- **General:** merge commits allowed (a PR is merged with `--merge`; squash and rebase may stay off), "Automatically delete head branches" on, no Wiki, Projects, Discussions or Pages until the download page of 0.3.
- **Actions, General:** workflow permissions "Read repository contents" only; fork pull requests "Require approval for all outside collaborators" (a public repository runs the workflow of a PR, so a stranger could burn minutes or try to read secrets); "Allow GitHub Actions to create and approve pull requests" off. CI is free on the Windows and macOS runners of a public repository.
- **Code security:** secret scanning with push protection, Dependabot alerts and security updates, and private vulnerability reporting (the contact path that `SECURITY.md` names).
- **Ruleset for `main`:** block force pushes and deletion; require the two checks `Check (macos-latest)` and `Check (windows-latest)` for pull requests; the owner (repository admin) is on the bypass list, because the sessions commit `TODO-Win.md`, `TODO-Mac.md` and `docs/STATUS.md` straight to `main`. Without the bypass those commits are refused. A check name appears in the ruleset only after the workflow has run once. Since the end-to-end tests run in three shards (`check.yml`), the two names belong to two small jobs of `ci.yml` (`check-macos`, `check-windows`) that only read the result of their system's jobs, and stay green when the scope leaves a job out; rename or remove one and the ruleset waits for a check that never comes.
- **Commit identity:** the GitHub no-reply address as `user.email` in each clone (never `--global`), and "Block command line pushes that expose my email" on. Every commit of a public repository shows the address for good.
- **Labels** (`host`, `scene`, `docs`, `mac-only`, `win-only`, `good first scene`): later, with 0.5.

## 2. Two rules about the mailbox files and `main`

- The mailbox files stay in the public repository, short and clean: nothing private is ever written in them (no path with a user name, no address, no token). Strangers can read them.
- Pull requests are for app code, green on both runners. The owner may push to `main` directly (the bypass); the sessions push only the mailbox files and `docs/STATUS.md` directly.

## 3. Things that cost time before

- A tank (or any scene) left running **in desktop mode holds the single-instance lock**, so a second `npm start` shows nothing. Quit from the tray menu, or end the process.
- **Desktop mode cannot be tested in CI** (a runner has no real desktop). It is checked by hand on a real Windows PC and a real Mac, with the owner at the keyboard.
- A CI memory number is only a comparison with an empty scene in the same run. Real numbers come from real machines (Windows private bytes, Mac `phys_footprint`; never the Mac "working set").
- If Vitest will not start on a machine, `npx vitest run --pool=vmThreads` was the workaround (Windows, 2026-11).
- On Windows with Git Bash, an `electronDist` path for electron-builder must be `C:/...`, not `/c/...`.
- Paths: `path.join` and `app.getPath` only; file names lowercase with dashes (macOS is case-insensitive, CI is not); LF line endings (`.gitattributes`).
- A test never depends on `Math.random` or on where an object happens to be: one macOS CI flake (a floating pellet under the fish took the click) took three runs to find. Park the objects or use the seed.
- The macOS build is unsigned until 0.6 (DEC-87, DEC-90): the first open shows "Not Opened", then Privacy & Security, Open Anyway, and **a second question with its own Open Anyway button** (steps 1 to 4 of "Trying a build that is not signed yet" in `README.md`; nobody should stop after the first).
- An environment variable for one run is set differently in each shell: `DESKTOP2_MODE=desktop npm start` in zsh, bash and Git Bash; `$env:DESKTOP2_MODE='desktop'; npm start` in PowerShell. The PowerShell form does nothing in zsh and gives no error (the app starts in window mode, so `DESKTOP2_MODE` or `DESKTOP2_SCENE_OPTIONS` silently does nothing), and in PowerShell the variables stay set for the whole session (clear with `Remove-Item Env:DESKTOP2_MODE`).
- Chromium's WebGL on a Mac costs about 245 MB for an empty page (ANGLE over Metal), which is why the Mac memory limit is high (DEC-63).
- Keep a read-only checkout of the old private `fish-tank` repository until 0.3: it is the only place with the full history before the import (the PR conversations and the two old mailboxes).
