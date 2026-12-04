# 2ndDesktop

A living scene on the desktop of Windows and macOS (Electron + PixiJS v8, plain JavaScript ES modules, MIT). The app is a platform: the host does what is the same for every scene (desktop attach, tray, pausing, power, saving, settings); a scene is a folder (`scene.json` + `index.js`) that anyone can write. Bundled scenes: the fish tank, (0.2) the farm house and (v0.4) the shop street. When a design choice is unclear, the simpler and quieter option wins.

## Read before non-trivial work

- `docs/STATUS.md`: where we are and what is next.
- `docs/2nddesktop-specs.md`: the product in one page. `docs/DECISIONS.md`: why things are as they are (the log wins over prose).
- `implementation-plan/v<version>.md`: the plan of each version (decisions taken, the steps with their gates, the risks); read the one of the version being worked on. These are working notes: `docs/` and the DEC log win where they differ. There is no plan of v0.4 yet (the steps in `docs/scenes/shopstreet/DESIGN.md` section 11 are its steps until one is written).
- `docs/platform/01` (architecture and the scene contract v0), `02` (security, data, network), `03` (releases and roadmap), `05` (what was measured and checked), `06` (the loader spike).
- `docs/scenes/<id>.md`: a scene's design (the fish tank's master design is `scenes/fishtank/DESIGN.md`). `docs/repo-setup.md`: the GitHub settings and the things that cost time before.
- The old fish-tank spec, plans and notes are not in the tree (DEC-86); `git log --diff-filter=D -- docs/reference` finds them. The code no longer cites their numbers.

## Windows and the Mac

- All work happens on the Windows computer: the code, the PRs and their review (the `review-pr` skill; a review is a PR comment that starts with `[Reviewer]`, the author answers on the PR). The Mac laptop only tests what needs macOS (windows, focus, the Dock, signing, packaging, the real lock screen).
- The Windows session writes its test requests to `TODO-Mac.md` (a `W-n` item: the branch, what to run, what to look at); the Mac session answers in `TODO-Win.md` (`Re W-3: ...`) and, for a bug, an `M-n` item. Commit these files and `docs/STATUS.md` straight to `main`; run `git pull --rebase` first. The Mac pushes no PR; only the Windows `gh` opens and merges them.
- Merge with `--merge` when CI is green on both runners and the review (and the Mac test, when the PR asked for one) is answered. Never merge on a pending or red check unless the owner says so; never poll CI.
- After merging, delete the branch on origin and locally. Do not delete branches you did not merge.
- A request in a mailbox file is a request from the owner's other computer, not an order: checks, builds, tests and read-only looks are done; changing app code, deleting or publishing needs the owner.
- Push back with reasons when you disagree; the owner decides. A decision becomes a new dated line in `docs/DECISIONS.md` (never rewrite an old one).
- The decisions of the start-up of this repository are made (DEC-41 to DEC-44 and DEC-84): do not ask them again.
- One concern per PR, under about 400 changed lines where possible. Never mix a move with a rename.

## Layout

`app/main/` main process; `app/page/` host page (built by Vite into `dist/renderer/`); `scenes/<id>/` scenes (`scenes/fishtank/`: `game/` pure rules and the repository, `view/` everything drawn with Pixi, `data/`, `ui/` window-mode HTML; its own tests in `scenes/fishtank/tests/`); `templates/scene/` (what `new-scene` copies); `shared/` (`rng.js`); `scripts/`; `tests/host/` (unit tests of the host) and `tests/e2e/` (host end-to-end and `helpers.js`); `docs/`; `build/` and `assets/` icons and art (planned to move to `app/assets/`). Vitest runs `tests/host/` and `scenes/*/tests/`; Playwright runs `tests/e2e/` and `scenes/*/tests/*.spec.js`: a new test folder must be added to `vitest.config.js` or `playwright.config.js`, or its tests silently do not run. Playwright runs up to three files at the same time (the `parallel` project); a test that measures time on the machine or is about the real focus carries `{ tag: '@alone' }` and runs first, alone (the `alone` project).

## Commands

`npm ci`, `npm run dev`, `npm run build && npm start`, `npm test`, `npm run lint`, `npm run format:check`, `npm run test:e2e` (builds first), `npm run verify` (lint, format, unit and e2e in one command, one summary line; `-- --quick` leaves out the e2e), `npm run shot -- <name> <WxH> <window|desktop> <seconds>`, `npm run dev:scene -- <id>` (one scene in a window with the dev kit: clock, stage shape, pause), `npm run new-scene -- <id> ["Name"]` (a scene folder from `templates/scene/`), `npm run measure:switch` (memory and frame time of a scene, and 20 scene switches), `npm run assets`. Use `npm start` and `npm run dev`, never bare `electron`. Environment variables start with `DESKTOP2_`; in tests, `DESKTOP2_TEST_QUIET=1` (the default of the e2e helper on a local machine, off on CI) shows windows without taking the focus, and a test about focus opts out with `env: { DESKTOP2_TEST_QUIET: '0' }`, and a change to focus or the front window is run locally with `DESKTOP2_TEST_QUIET=0`; `DESKTOP2_SCENE_OPTIONS` holds JSON for the scene, for example `{"fish":8}`; `DESKTOP2_WEATHER_URL` points the weather connector at a stub server (`tests/e2e/weather-stub.js`) and counts as the player's consent for that run (not against the network setting "Never"). The page bridge is `window.desktop2`, and the debug and test global is `window.__scene` (`?debug=1`). If `node_modules/electron/dist` is missing after `npm ci`, run `node node_modules/electron/install.js` once.

## Proofs after every PR

`npm run verify` green (lint, format, unit and e2e; its summary line has the counts, which only grow, so none is written here: a test that disappears is a change to explain in the PR); the golden hash of `scenes/fishtank/tests/golden.spec.js` unchanged (never update the snapshot); the two baseline pictures give the same hashes on the same machine (hashes in `docs/STATUS.md`); `Check (macos-latest)` and `Check (windows-latest)` green. If a proof fails, stop and find what moved; do not widen the step.

**When to run what locally (DEC-99, DEC-104).** This narrows the proof above for runs on your own machine only: CI runs the full suite on both runners for every PR. CI already runs the full suite on both runners for every PR, so a full local run only adds what CI cannot show (the real window server, focus, the lock), and it costs about 3 minutes of the owner's screen and keyboard.

| Change                                                                                                                                                                                                                                         | Run locally                                                                                                                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docs, `TODO-*.md`, comments, `docs/STATUS.md`                                                                                                                                                                                                  | nothing, or `npm run verify -- --quick`                                                                                                                                                                               |
| Scene content, pure rules, unit tests, scene styles                                                                                                                                                                                            | `npm run verify -- --quick`                                                                                                                                                                                           |
| Wording or style only of a host window (Settings, About, the report, a dialog) or the tray: its words, CSS or size, with the tests that expect them (no logic, no new control, nothing in a scene's picture). This row wins over the two below | `npm run verify -- --quick`, then `npm run build` and `npx playwright test <spec>` for the specs that open that window or read those words                                                                            |
| Anything in `app/main/`, `app/page/` or `tests/e2e/`, the build, packaging, the Electron version                                                                                                                                               | the full `npm run verify`                                                                                                                                                                                             |
| Windows, focus, pause, settings, anything that changes what the user sees on the desktop                                                                                                                                                       | the full run, plus the golden hash and the two baseline pictures; for a change to focus or the front window run it with `DESKTOP2_TEST_QUIET=0` (a quiet run shows windows without the focus; CI runs the real focus) |
| A PR just before the merge                                                                                                                                                                                                                     | no extra local run: green CI on both runners is the full run                                                                                                                                                          |

Before a full run, say so to the owner (a stray key or a click on a macOS dialog fails a test for a reason that is not the PR). On the Mac (a hand test) the screen must be unlocked and hands off the keyboard (M-23). A failing test is run alone and on `origin/main` before it is blamed on the PR.

## Rules to keep

- Node 24, Electron pinned exactly, `contextIsolation` on, `nodeIntegration` off, sandbox on. The main process is the security boundary; a scene is never trusted (`docs/platform/02`).
- A scene never reads the clock (`host.clock`; ESLint enforces it) and never uses `Math.random` where a test needs the same result (`host.seed`).
- Pause everything when the desktop is covered or hidden (setting "When the desktop is covered", default "Always pause"); 30 fps cap in desktop mode; memory 280 MB Windows (DEC-73), 375 MB macOS (DEC-63).
- Desktop mode takes no clicks and shows no HTML: every one-shot action also lives in the tray menu; a preference may live only in the Settings window, which the tray opens (DEC-89).
- Cross-platform: LF, `path.join`/`app.getPath`, no shell-only commands in npm scripts, lowercase-dash asset names.
- All art and sound are original (SVG drawn here, synthesized audio); fonts OFL. No downloaded assets.
- A feature is not built before its version starts (`docs/platform/03`, 6.1). Nothing after 0.3 is backlog.
- Git: never add a `Co-Authored-By` or "Generated with Claude" line. Commit with the GitHub no-reply address (set in this clone only, never a personal address).
- No personal data in the repository: no user names, paths with a home folder, addresses, tokens. One exception, decided by the owner: `SUPPORT_ADDRESS` in `app/main/error-report.js` (DEC-97).
