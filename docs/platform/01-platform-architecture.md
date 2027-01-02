# Platform 1 of 5: Architecture and the scene contract

Status: Draft v0.3, rewritten shorter on 2026-12-26 (first written 2026-11-23 from the Fish Tank project). The app is **2ndDesktop** **[owner]**; this document says "the platform" or "the app".
Companion docs: `02-security-data-and-network.md` (what a scene may do, data, network, secrets), `03-distribution-and-roadmap.md` (packs, catalog, release, roadmap). Scene designs are with their scenes (appendix A).

**Staging (owner).** 0.3 (the public preview, with live weather, the app update check and the error report; DEC-87) and 0.4 (the lake) are released. **0.5 adds the market board** (DEC-249), with the first data connector beside the weather and the first secret (`scenes/market/DESIGN.md`; `STATUS.md` has where it stands). No release is signed (DEC-257). Open contributions, further connectors and secrets, session scenes, and the scene store and catalog (1.2) are **design notes**, not backlog, until their version starts (`03`, section 6.1).

"v0" and "proposed" mean not yet built or not yet decided. Decisions the owner has made are marked **[owner]**.

## 1. Idea

The app puts one living scene on the desktop of a Windows or macOS computer, behind the icons, or in a small window. One scene is on screen at a time and each keeps its own saved progress. The scenes are a fish tank, a farm house on a mountain, a lake and (v0.5) a market board; a desk is an idea. Anyone can write more and share them as open source.

Goals

- The platform is small and solid: it does everything that is the same for every scene (desktop, tray, pausing, power, saving, settings, network, secrets, logging, updates), so an author writes only the scene.
- A scene is a folder written without touching the platform code; the player can add scenes from a catalog.
- A scene cannot harm the computer or the player's data (document 2).
- The app is light on CPU, GPU, memory and battery, quiet, and never in the way.
- It works offline. The network is a service a scene may ask for, with the player's consent.

Not goals now: accounts, social features, running unreviewed code from strangers, payments, Linux and mobile.

**Tone belongs to the scene [owner].** The fish tank is calm by design; a desk may show information. What the platform promises for every scene is the politeness of section 7.5.

## 2. The words

| Word | Meaning |
| --- | --- |
| Host | The app itself: desktop window, tray, pausing, power, saving, settings, network, secrets, logging, scene loading |
| Scene | One living picture with its own rules and saved progress: a folder with a manifest, code and assets |
| Shared kit | The pure modules in `shared/` that bundled scenes and the host may import (10.3). A scene gets a **service** from `host.*` while it runs and imports the **kit** when it is built |
| Record | The saved progress of one scene, one file per scene |
| Capability | What a scene must ask for in its manifest to use: network hosts, a data kind, the place, a text dialog. Without it the call fails |
| Data kind | A named, versioned shape of data: `weather@1`, `tasks@1`, `events@1`, `feed@1` |
| Connector | Host code that fetches from one service and turns the answer into a data kind |
| Source | A connector set up by the player and bound to a data kind |
| Pack | A scene packaged as one file for download |
| Catalog | The signed list of packs the player can install |

In the code a scene's class is `<Name>Scene`; the PixiJS drawing tree inside it is the "stage" or the "layers", never "the scene".

## 3. What is host and what is scene

| Host (shared by every scene) | Scene |
| --- | --- |
| Desktop attach, window mode, recovery after Win+D, Explorer restart, display changes | What is on screen and how it moves |
| Tray menu and menu bar, single instance, launch at login, quit | Its tray items (`menuItems`) and what they do |
| Pausing, power policy, frame-rate cap, budgets, watchdog | Its frame-rate hint, its own state over time |
| Settings, settings screens, consent | Its options, declared in the manifest |
| Records on disk (atomic writes, backup) | What is in the record and how old records are migrated |
| Time, place, weather and other data, network, secrets | How to draw and use them |
| Logging, "Send error report", "Copy diagnostics" | Its own log lines through `host.log` |
| Catalog, download, install, update, revoke | Nothing |
| PixiJS app, resolution cap, asset loading | Art, sound, data files |

## 4. Process architecture

```
main process (Node, trusted)           host UI pages (trusted)        scene page (untrusted)
  window and desktop attach              Settings, About,               host loop + PixiJS app
  tray and menu bar                      error report,                  the scene's code
  power and pause policy                 later the scene store          (sandboxed, no Node)
  records, settings, secrets
  network, connectors, catalog
  scene registry, packs
        ^  IPC, every call validated                 ^  narrow bridge: `host`
        +--------------------------------------------+
```

- **Only the main process is trusted** to touch the operating system. Everything in a page is untrusted, the host's drawing loop included, because scene code shares the page with it.
- **The scene page** is one sandboxed page (no Node, context isolation) holding the host's loop and the one active scene. It is to be served from `scene://<id>/`, never `file://` (8.6). The main process checks each bridge call: the sender and the arguments, the scene of a record call from its own assignment (DEC-145), the weather and the place by the manifest (`02` section 4). The full wall between the scene and the host's page code is not built yet; it comes before Developer mode (DEC-57), which is later than 0.5.
- **Host UI pages** are separate windows that never run scene code. A scene cannot draw over them or call their bridge.
- **Switching scenes reloads the page**, which frees all graphics memory and cannot leak between scenes. The main process first waits (with a timeout) until every save the old page sent has arrived; it does **not** call `serialize()` (DEC-49). While the new scene loads, a picture of the old one stays on screen (`app/main/old-picture.js`; in memory only, never saved or sent). The page never navigates itself. After a reload the host sends its state again (pause, power).
- **A lost graphics context** reloads the page; after 3 reloads in a minute the host stops, keeps the scene paused and logs it.
- **A crashed or hung page** (`page-watch.js`, `page-recovery.js`; DEC-74). A dead renderer is loaded again after 0.5 s, then after 3 s; the **third failure of one scene within ten minutes** makes the bundled default scene active (the tray can choose the other again), and if the default itself keeps failing it is retried every minute. A stuck page is found by asking it a question every 10 seconds; after three silent ones its renderer is ended. The watch rests during a scene switch and for 30 seconds after wake or unlock.
- **A scene that does not work** in a page that is alive (DEC-205): a page that cannot start, or a scene whose update or drawing fails on 10 frames in a row, tells the main process, which counts it like a dead page. One bad frame is only written to the log (`app/page/faultGuard.js`).
- **A scene that costs too much processor time** is slowed, then reloaded, then replaced by the default scene (DEC-163; `02` section 7).

## 5. The whole picture: the computer, the scene store and the outside services

### 5.1 The picture

```
 THE PLAYER'S COMPUTER
+--------------------------------------------------------------------------------------+
| 2ndDesktop app                                                                       |
|  +-- main process (trusted) ---------------+      +-- scene page (sandbox) -------+  |
|  | desktop attach, tray, power, pausing    |      | host loop + PixiJS            |  |
|  | scene registry and loader               | IPC  | exactly ONE active scene      |  |
|  | store client: index, install, update    |<---->| (bundled or downloaded)       |  |
|  | connectors: weather, calendar, tasks .. |      +-------------------------------+  |
|  | network, secrets, records, logs         |      +-- host windows (trusted) -----+  |
|  +-----------------------------------------+      | settings, consent, store      |  |
|   installed scenes: bundled and downloaded        +-------------------------------+  |
|   data folder (local): settings.json, records/, cache/, logs/, secrets (encrypted)   |
+--------------------------------------------------------------------------------------+
        |                          |                               |
        |  https, main process only, never the scene page          |
        v                          v                               v
 SCENE STORE                 THIRD-PARTY APIS                ERROR REPORT ENDPOINT
 (static files, GitHub)      weather, geocoding,             (later, optional, one route;
  catalog.json + signature   market prices, calendar,        only when the player presses
  packs, thumbnails          feeds, a player's own URL       "Send error report")
```

- **Only the main process talks to the outside.** A scene gets data only as a data kind that a connector has fetched, checked and mapped. `weather@1` arrives inside `host.world`; `quotes@1` (v0.5, DEC-249) comes as `host.data` and `onData`, to the bundled market board only.
- **The project runs one small server**, which only takes the daily usage ping (document 7). The store is static files.
- **Exactly one scene is active.** Installed scenes are only files on disk.
- **Bundled scenes** are inside the app, read-only, and are to use the same pack format as downloaded ones. A downloaded scene with the same id replaces a bundled one only if it is newer and signed in the index; "Remove" brings the bundled one back. **The fallback scene is always the bundled copy**, so a broken update can never be its own fallback.

### 5.2 Where the player's data lives

Everything about the player stays in the app's data folder (`app.getPath('userData')`).

| What | Where | Leaves the machine? |
| --- | --- | --- |
| Settings (`settings.json`) | local file | no |
| Scene records (`records/<scene>.json`) | local file, one per scene | no |
| Secrets (today the Alpaca key, `market-key.json`) | local, encrypted by the system (`safeStorage`) | only to the service they belong to |
| The market board's holdings (`market.json`) | local file | the symbols to Alpaca, never the share counts |
| Cached data (weather, tasks) | local, with its age; removed with its source | no |
| Logs | local, rotated | only inside an error report the player sends |
| Installed scenes | local | no |

The project's server keeps daily totals of the usage ping, and its random monthly number only until shortly after the day ends (document 7). **No user data at a backend in version 1:** that would mean accounts, sync conflicts, stored personal data and a server to attack. Moving to a second computer is better served by a later **Export and Import** (one zip of settings and records, never secrets).

### 5.3 The scene store (the window)

- **A trusted host window** opened by "Scenes > Get more scenes...". It never runs scene code and never receives a URL: it shows what the main process gives it and sends back `{ id, version }` with "install", "use", "remove" or "update".
- **Tabs:** "Installed" (bundled scenes marked "Included", **Update** where one exists) and "Get more".
- **A card** shows picture, name, one line, author, license, size, version and the capabilities in plain words ("Shows your local weather", "Connects to example.org"). Names and descriptions come from the signed index, are length-capped and drawn as plain text.
- **Pictures.** `assets/thumbnail.webp` (16:9, 640 x 360, at most 150 KB) is required of catalog scenes. The tray shows names only **[owner]**. Bundled scenes have none until the store exists (DEC-109).
- **Offline** it shows the installed scenes and "Cannot reach the store". The first time, it asks "Look for new scenes online?".

### 5.4 Publishing a scene from GitHub to the store

**The need:** a contributor writes a scene in a Git repository and players install it from the store, and nobody can slip other code into the store than what was reviewed.

**Where a scene's source lives [owner].** The bundled scenes stay in the platform repository while the contract is v0: scene and host change in one commit and meet the same tests. Outside scenes stay in their **author's own repository**, and a **catalog repository** (`2nddesktop-catalog`) holds only pointers: one small entry file with the repository, a folder and an exact commit. Authors keep their code, history and issues, the reviewer reads one pinned commit, and the catalog stays tiny. One shared repository of all sources was rejected for outsiders (same review work, grows without limit, takes ownership away); it remains a possible later home for the owner's own scenes (`2nddesktop-scenes`, at contract v1). The survey of similar projects behind this (2026-11-23) is in the git history.

| Repository | Holds | Who writes | Secrets |
| --- | --- | --- | --- |
| `2nddesktop` | app, host, dev kit, pack tool, bundled scenes, docs | maintainers; others by PR | app signing certificates, release token |
| `2nddesktop-catalog` | entry files, PR checks, release workflow, signed `catalog.json`, packs as Release assets | anyone by PR; maintainers merge | the catalog signing key only |
| An author's own | one scene | the author | none of ours |

The catalog is a separate repository because its CI builds strangers' code, which must be far from the certificates that sign the app; more people may review scene entries than may write to the app; and a scene release does not touch an app release. It can also use its own GitHub Pages site. The bundled scenes do not move there for now: the fallback scene must be local, the first run must work offline with no choice to make, and the contract still changes. They use the same pack tool, show as "Included" in the store and can be updated from the catalog without an app release. The owner's later scenes (the desk) need no new repository: an entry can point at a folder of the platform repository.

**The entry file** (`catalog/scenes/desk.json`) is all an author writes in the catalog; everything else is read from `scene.json` at that commit:

```json
{ "id": "desk", "repo": "https://github.com/<owner>/<repo>", "path": "scenes/desk",
  "commit": "<40-character commit hash>", "maintainers": ["github-login"] }
```

**The pipeline**

```
 1. AUTHOR opens a pull request: entry file with repo, path, commit
 2. PR CHECKS (no secrets, read-only token): fetch the commit, npm ci --ignore-scripts,
    build with the PLATFORM's pack tool; manifest, license, size, file types, thumbnail;
    contract and capability tests on Windows and Mac; lint, secret scan, audit;
    REPORT: capabilities in words, diff from the old commit, size change
 3. HUMAN REVIEW of the diff and report (a capability change needs a second maintainer); merge
 4. RELEASE (main only): a) build with no secrets, archive the source tarball
    b) sign in a protected environment with an approval: hashes -> catalog.json -> Ed25519
    c) publish: catalog.json + .sig + thumbnails to Pages; packs as Release assets
 5. THE APP: download catalog.json, verify, show cards; on Install: download, check, unzip,
    validate, move to <data>/scenes/<id>/<version>/, ask consent on first "Use"
```

Rules of the design:

- **The pinned commit is the review.** A later force-push changes nothing in the store; an update is a new PR.
- **CI never runs the scene's own scripts.** Generated art is committed by the author. No `pull_request_target` checkout of a PR, and the job that holds the key reads hashes and executes nothing from a pack.
- **Only the index is signed**; it lists each pack's SHA-256, so the file host need not be trusted. Two public keys are built into the app, for rotation.
- **Against replay and freeze:** the index has a `sequence` and an `expiresAt`. The app refuses an older index and installs nothing from an expired one.
- **Builds are reproducible** (pinned esbuild, fixed zip timestamps and order), and each release keeps the source it was built from.
- **Entries:** only an entry's `maintainers` and the project's can change it (`CODEOWNERS`); ids are first come, lowercase-dash, with a reserved list (`fishtank`, `farmhouse`, `desk`, `default`, `none`); one scene per PR, at most three open PRs per author, closed after three weeks without an answer; at review depth B or C (`02` section 8.1) a testing channel comes before the store.
- **Revoking** is a PR that adds `{ id, version, reason }` to `revoked`; the app disables the scene and falls back to the default (`02` section 8).

**The index** (`catalog.json`): `format`, `sequence`, `generatedAt`, `expiresAt`; `app` with `latest`, `minSupported`, `url`; `scenes`, each with id, name, version, summary, authors, license, `apiVersion`, `minHost`, capabilities, size, `pack` and `thumbnail` (url and sha256) and `source` (repo and commit); and `revoked`.

**Before installing, the app checks** the signature, `sequence` and `expiresAt`; `https` only (redirects too); the size while downloading and the SHA-256; a safe unzip (no path outside the folder, no links, limits on count and size, allowed file types); the manifest, `minHost` and `apiVersion`; and that id and version match the index. `app.url` is opened only after a click and only if it is `https` on `github.com`.

**For the author (not built):** `npm run validate` and `npm run pack` will run the same checks as CI; **Developer mode** (off by default, with a plain warning) loads an unsigned scene folder in the same sandbox, marked "local"; a GitHub Action that opens the catalog PR on a version tag may come later.

**Signing key [owner]:** it starts as a secret of a protected GitHub environment that needs an approval. The second built-in public key belongs to a private key kept offline, made before the first release and used only for rotation. Keys are generated on a clean machine, never in CI logs.

**Checked on 2026-11-23, check again before use:** GitHub artifact attestations can tie each pack and installer to the workflow and commit (`gh attestation verify`); they are an extra for reviewers, **not the trust root** (the app verifies only the Ed25519 signature). GitHub Pages allows sites of 1 GB with a soft limit of 100 GB of traffic a month; no limit on Release downloads was found. Auto-update on macOS needs a signed app, so it waits for the Apple Developer ID (`03` section 3).

### 5.5 The third-party APIs

```
 service  --https-->  CONNECTOR (main process)  -->  data kind  -->  the scene
                      fetch, validate, map,          weather@1,      host.world today;
                      cache, rate limit,             quotes@1        host.data
                      add the secret
```

- **Weather and geocoding** are built in: no key, nothing about the player but rounded coordinates. Weather is fetched once an hour while the computer is awake and a weather scene is active **[owner]**, with the next 24 hours in one request (`02` section 11).
- **Market prices** (v0.5): Alpaca, with the player's own key, for the bundled market board only: every 30 seconds in market hours, every 3 minutes while the desktop is covered (DEC-256), nothing while the computer is locked or asleep or another scene is active (`02` section 11).
- **Calendar** starts as an **ICS link** (a secret, stored as one). The Google Calendar API would need OAuth and Google's app verification: a later project.
- **Tasks and issues:** a local file first, then services with a personal access token (`02` section 10).
- **A scene never names a URL for private data.** Only a scene with no private data kinds may declare a `net` host (`02` section 5).
- Shipped connectors are app code. Contributed ones are **declarative** (JSON mapping) and go through the catalog (`02` section 6.2).

### 5.6 Updates: scenes and the app

**A button first, automatic later**: an update replaces something running on the player's desktop, so version 1 never does it without a click.

- **Scenes (with the store).** Once a day, if the player allows it, the app downloads the index. The tray shows one line ("Scenes > Updates for 2 scenes") and the card shows **Update** with the versions, the size and whether it asks for anything new. The old version folder is kept for rollback; a change of capabilities asks for consent again. Later, "Update scenes automatically" (off by default) never applies an update that changes capabilities. A bundled scene is updated the same way; the higher version wins.
- **The app.** A line and a link (**built**; `03` section 3.5): once a day the app reads the version from the release's update file, not from the store; "Check now" (Settings, Updates) does it on demand. Installing by itself is not planned: on the Mac it needs a signed app (DEC-257). With the store, `minSupported` lets the store window say the app is too old for the catalog.
- **Never** a restart in the middle of the day, a pop-up or a progress bar on the desktop.

## 6. Desktop integration

Learned in the Fish Tank project (its spike notes are in the git history, DEC-86).

- **Desktop mode.** A borderless window on the desktop: on Windows a child of the desktop window behind the icons (`koffi` calls to Win32; re-attached after Win+D, an Explorer restart or a wallpaper change); on macOS a window at desktop level on all Spaces, with no Dock icon. It never takes the keyboard, never covers a window and **receives no clicks**. It shows on one display, the one the window was on at "Show on desktop" (DEC-139).
- **Window mode.** A small normal window, optionally "Always on top" (below full-screen apps on macOS). A scene may show HTML in `host.ui`, in this mode only. Treat it as a first-class mode: in desktop mode the scene is mostly covered.
- **Fallback.** If desktop mode cannot attach or keeps failing, the app uses window mode and says so in a tray line. No pop-ups.
- **Tray and menu bar.** One small monochrome icon, never flashing or badged (the menu: 10.1). **Everything the player does with the scene in desktop mode can be done there: by a tray item, or on Windows by a double click on the bare desktop** (10.1, DEC-244). On Windows 11 a new icon goes into the overflow (^), so the first-run hint says where it is and a second start of the app opens the window or Settings.
- **Host windows** (Settings, error report, About, later the store and consent) open only after a player action, through one helper (`host-windows.js`). On macOS `show()` plus `focus()` makes the app the front app and closing does not give the focus back, so the helper also calls `app.hide()` (and retries the Dock icon). The macOS menu needs `{ role: 'editMenu' }`, or Cmd+C, Cmd+V and Cmd+A do nothing in text fields.
- **Safe area.** Icons, taskbar, menu bar and Dock sit on top of the scene. `host.safeArea` gives the insets and the icon strip, and scenes keep focal points out of them. It is a hint: icons can be hidden or anywhere and the Dock can move, so when the screen changes the main process tells the page and the scene's `resize` is called again, with the same size if only the taskbar or Dock changed (DEC-240). The notch is not reported.
- **Layout** adapts to any shape; sizes are relative to the scene's height.
- **Resolution.** Drawn at no more than 1600 x 900 (in a window too, DEC-148) and scaled up. Art is made for the drawing size (a full-screen layer is 5.8 MB as a texture, 33 MB at 4K). Measurements are taken with the cap on. On Retina screens small text is soft: draw it larger.
- **Several displays:** one scene on one display (**[owner]**). On the Mac it shows on every Space and replaces the wallpaper there.
- **Glances.** With "Always pause", a scene is seen after unlock, Win+D or closing a window. Design for the first second after `resume(gapMs)`; each design document says what the player sees then.
- **Untried on the Mac:** a bright sky under a menu bar tinted for a dark wallpaper may hurt the clock's contrast; whether desktop widgets sit above our window.
- **Later:** *Edit mode* (spiked on both systems): a scene asks for a full-screen window that takes clicks, with Done and Cancel.
- **Launch at login** is off by default.

## 7. Power, pausing and politeness

### 7.1 The rule about covered desktops [owner]

"Pause" only means **stop drawing**. A scene's state follows the clock, so when drawing starts again the host calls `resume(gapMs)` and the scene catches up. A scene may ask for a slow background tick (`background.tickMs`). Pause does not stop a data connector: a covered desktop still asks for the weather once an hour and, for the market board, for prices every 3 minutes (DEC-256).

| Situation | Drawing |
| --- | --- |
| Screen locked, display or system asleep | Always stopped |
| A full-screen app or game in front (on the Mac, Chromium reports the window hidden) | Always stopped |
| The window hidden or minimised | Always stopped |
| The desktop or window covered | The setting below |
| Battery saver, or macOS thermal state serious | **Not built** (check what Electron offers before building) |

**"When the desktop is covered"** (`whenCovered`):

| Value | Shown as | When covered |
| --- | --- | --- |
| `always` (**default**) | "Always pause" | Stop drawing |
| `auto` | "Pause on battery only" | Stop on battery, or if the power state cannot be read; keep drawing on AC |
| `never` | "Never pause" | Keep drawing |

The settings screen adds: "Drawing a scene nobody can see uses power and can make the fans louder." The power state is `powerMonitor.isOnBatteryPower()` with the `on-battery` and `on-ac` events. The default is the quiet one so there is less heat and fan noise, and the player loses nothing they can see.

### 7.2 Budgets [proposed, from the measured old project]

| ID | Budget |
| --- | --- |
| B-1 | Drawing stopped: at most 0.5% of one core; the host wakes at most once a minute (plus `background.tickMs` and data refresh) |
| B-2 | Desktop mode drawing: at most 30 fps and 3% of one core |
| B-3 | Window mode, visible and active: at most 60 fps and 8% of one core |
| B-4 | Memory after one hour: at most 320 MB on Windows (DEC-144) and 410 MB on macOS (DEC-165) for the whole app, growth under 20 MB over 8 hours, with no host window open. Host windows are destroyed when closed, never kept hidden |
| B-5 | The scene is visible within 3 seconds of launch |
| B-6 | GPU and battery are measured too, not only CPU |

Measured in the old project (private bytes on Windows, `phys_footprint` of all processes on the Mac, never Electron's working set there):

| | Empty host | Tank on top | A second scene has |
| --- | --- | --- | --- |
| Windows, desktop mode | 196 MB | +33 MB | about 54 MB |
| Windows, window mode | 172 MB | +48 MB | about 78 MB |
| macOS, desktop mode | 258 to 264 MB | +70 MB | about 88 MB |
| macOS, window mode | 242 to 249 MB | +55 MB | about 100 MB |

The Mac limit is higher because an empty WebGL page costs about 245 MB there (ANGLE over Metal), so Windows is what sizes a scene. CI has no real GPU: it compares a scene with an empty one in the same run.

### 7.3 Frame rate per scene [owner]

A scene asks for what it needs (`fps` in the manifest); the host uses the lower of that and the mode's cap. Fish tank 30 (below about 25 swimming looks jerky), farm house 15, lake 15, desk (an idea) 10.

### 7.4 Reduce motion (accessibility) [owner]

- **Built (DEC-134):** when the system asks for reduced motion (`prefers-reduced-motion`), the host lowers the cap to two thirds of the scene's `fps` (never below 10) and tells the scene through `host.settings.reducedMotion` and `onSettings` (`app/page/motion.js`). The contract test runs with it on.
- **Not built:** a host setting (follow the system, on, off), and each scene's calmer picture: fewer particles, slower and smaller movement, no shimmer or parallax, never blank. Nothing flashes, with the setting on or off.

### 7.5 Politeness, for every scene

The app never takes keyboard focus or moves above other windows by itself (except "Always on top"), never takes a click meant for an icon or window in desktop mode, never flashes or badges the tray icon, never shows a notification, and plays sound only in reaction to the player. A scene cannot opt out.

## 8. The scene contract (v0)

The contract stays **v0 until the third scene of the 1.0 plan** (a small scene loaded from a folder; the lake is not it, `03` section 6.1) has been written against it; nothing is promised to contributors until then. It grows only when a scene needs something, and every change is written here.

### 8.1 A scene folder

```
scenes/<id>/
  scene.json    the manifest (8.2)
  index.js      ES module, default export: async function create(host)
  DESIGN.md     the design document (appendix A)
  CAST.md       optional: an id for everything seen
  mockups/      optional: drawn before the scene was built (people only, DEC-196)
  pictures/     optional: how it looks now (people only)
  assets/       everything the scene loads (9)
  tests/        the scene's own tests
```

### 8.2 The manifest `scene.json`

```json
{
  "id": "farmhouse", "name": "Farm house", "version": "0.1.0",
  "apiVersion": 0, "minHost": "0.1.0",
  "authors": ["Name"], "license": { "code": "MIT", "assets": "CC-BY-4.0" },
  "schema": 1, "fps": 15, "background": { "tickMs": 0 },
  "capabilities": { "data": ["weather@1"], "place": "coarse", "net": null,
                    "secrets": [], "ui": [], "sound": false },
  "options": [],
  "budget": { "memoryMB": 45 },
  "thumbnail": "assets/thumbnail.webp"
}
```

The host reads manifests without loading any scene code. **What the host checks today** (`checkManifest`, `app/main/scene-registry.js`): `id`, `name`, `version`, `schema`, `license.code`, `fps`, `atlas`, `dev` and `options`, and the shape of `summary`, `authors` (DEC-109) and `hint` (DEC-232) when present. The other rules are for the catalog's check, when the store exists. Start a new scene with `npm run new-scene` and `docs/writing-a-scene.md`.

| Field | Required | Rule |
| --- | --- | --- |
| `id` | yes | lowercase-dash, 3 to 32 characters, the folder name, unique, not reserved |
| `name` | yes | plain text, at most 40 characters, no `&` (menus mangle it) |
| `summary` | yes | one line, at most 100 characters, no `&` |
| `version` | yes | semver; a catalog update must be higher |
| `apiVersion`, `minHost` | yes | the contract version and the oldest app that runs it |
| `authors`, `license` | yes | one to ten names of at most 40 characters; `code` and `assets` licenses from the allowed list (`03` section 5) |
| `schema` | yes | version of the record format |
| `hint` | no | one line of the scene in front of the first-launch hint of the host (shown in window mode until the player first uses the scene), plain text of at most 100 characters |
| `atlas` | no | the atlas name, the id by default; `null` for a scene drawn in code |
| `dev` | no | `true`: listed only in a run from source and in the test build |
| `fps` | no | 5 to 30, default 30 (7.3) |
| `background.tickMs` | no | slow tick while drawing is stopped |
| `capabilities` | yes, may be empty | what the scene asks for (`02` section 5), shown to the player in words |
| `options` | no | preferences the host shows in Settings (11.2) |
| `budget.memoryMB` | yes | the share over the empty host, advisory; may be per system (`{ "win": 33, "mac": 70 }`). **Nothing reads it yet:** a warning and a watchdog at twice the budget are design |
| `thumbnail` | yes | see 5.3 |
| `homepage`, `issues` | no | `https` links, opened only after a click |

### 8.3 The factory and the scene object

**The source of truth is `app/page/host.js`** (typedefs `SceneHost` and `Scene`; DEC-132). This section follows it.

```js
export default async function create(host) {
  return {
    id: 'farmhouse',               // the scene id, also the name of its record
    root,                          // a PixiJS Container; the host adds it to the stage
    resize(width, height) {},      // CSS pixels; every size must work, and the same size again
    update(dt) {},                 // seconds since the last frame; not called while stopped; not capped
    setVisible(visible) {},        // false while nobody can see it; true again catches up
    resume(gapMs) {},              // optional: drawing starts again; settle what happened
    pointer(x, y) {},              // or pointer(null) when it left or nobody looks
    click(x, y) {},                // window mode only
    drop(x, y) {},                 // optional: double click on the bare desktop (Windows; DEC-188, DEC-244)
    status() { return { line, diagnostics }; },   // line: not shown (DEC-254); diagnostics: a line of Copy diagnostics
    menuItems() { return []; },    // [{ id, label, enabled? }]; no id means a greyed line
    onMenu(id) {},
    onOption(id, value) {},        // optional: a player option changed
    onSettings(settings) {},       // optional: today { reducedMotion }
    onData(kind, data) {},         // optional: a new answer of a data kind in host.data
    serialize() { return {}; },    // plain data for tests and tools; the host never calls it
    dispose() {},                  // free textures, tickers, listeners
    debug: {},                     // optional: for tests, on window.__scene with ?debug=1
  };
}
```

What `host` gives, and nothing else (no Node, files, window control or `fetch`):

| Member | What it is |
| --- | --- |
| `host.app` | the PixiJS application; the scene draws into `root` and uses `app.renderer` only to make textures |
| `host.art` | `{ textures }` of the scene's atlas; empty with `"atlas": null` |
| `host.record` | `load()` gives `{ status, data? }`; `save(record)`; `keepCopy(record)` keeps a damaged one (8.5) |
| `host.clock` | `now()` in epoch milliseconds, the only source of time |
| `host.rng` | a seeded generator (`shared/rng.js`) |
| `host.time` | `parts()`, `sun()`, `nightness()`: wall time of the computer or the chosen city (DEC-105) |
| `host.world` | `at(ms)`, `now()`, `preview`: season, weather, daylight and snow (10.2). Live weather only with `weather@1` and a coarse place |
| `host.place` | `get()`: `{ name, latitude, longitude, source }`, rounded to 0.1 degree; the saved city only with `place: "coarse"` |
| `host.safeArea` | `get()`: insets of taskbar, menu bar, Dock and icon strip; zero in a window |
| `host.format` | numbers in the computer's regional style, e.g. `temperature(celsius)` (DEC-113) |
| `host.data` | `get(kind)`: the newest answer of a data kind the scene declares, or `null`; later ones come to `onData(kind, data)`. Today only `quotes@1` (DEC-249) |
| `host.sound` | `define(name, recipe)` at creation (at most 16); `play(name)` only for the player's own actions |
| `host.settings` | `{ options, reducedMotion }`, frozen (11.2, 7.4) |
| `host.ui` | `{ root }` for the scene's HTML; `null` in desktop mode |
| `host.mode` | `'window'` or `'desktop'` |
| `host.log` | `log(message)`: one line in the app's log, no personal data |
| `host.options`, `host.tuning` | **not part of the contract**: development switches. A scene must run the same without them |

A scene switch reloads the page, so the product never calls `serialize()` or `dispose()`; the contract test calls both and a scene must pass it.

**Planned, not built** (each comes with the first thing that needs it):

| Member | What | Brought by |
| --- | --- | --- |
| Host setting "Reduce motion", power state in `onSettings` | 7.4 | a Settings PR |
| `host.assets` | files of the scene's `assets/` beyond the atlas | the pack loader (8.6) |
| `host.net` | a named request to a declared host | the first scene that needs one |
| `host.ui.prompt(text)` | a one-line host dialog | the desk |
| `enterEdit(editor)`, `exitEdit()` | Edit mode | not scheduled |
| checks of `apiVersion`, `minHost` | by the host | contract v1 |

### 8.4 Rules every scene keeps

1. **Time** comes only from `host.clock`, never `Date.now()` or `new Date()` (ESLint enforces it). State that changes over time is computed from the clock, not by adding up `dt`.
2. **Randomness** comes from `host.rng`, or `makeRng` with a fixed seed. `Math.random` is for effects only.
3. **Saving:** send every change of the record as it happens (`host.record.save`); the host does not ask for state at a switch, on quit or before sleep (DEC-49). A switch and a quit write what is waiting. Records are JSON, at most 2 MB, written once a second at most.
4. **Draw only through `host.app`**, into `root`. Never change the ticker, stage or renderer settings. Stay within the budgets; make run-time textures (gradients, canvases) once and free them in `dispose()`: one remade on every resize leaked in the fish tank.
5. **Sizes are relative** to the `height` given to `resize`, never fixed pixels.
6. **Desktop mode:** the scene must work with `pointer(null)`, no `click` and no `host.ui`.
7. **Layer order** is part of the design and does not change without a note.
8. **Messages to the player** are drawn by the scene. A `host.notify` is added only if a scene needs one.

### 8.5 Records and settings

- One file per scene, `records/<scene-id>.json`: atomic write, one backup, a corrupt file moved aside. The host stores the object as sent; the scene owns all of it, including its version field and the migration of old records (DEC-132).
- `settings.json` belongs to the host: the settings of section 11, the per-scene options and the consent (live weather is `consent.weather`). Secrets are not in it.
- A page that reloads saves its pending state first.

### 8.6 PixiJS and the page are part of the contract (for the pack loader; not built)

- **The host provides PixiJS**, because two copies do not work together (extension registry, `instanceof`). Recommended: an import map (inline, so it needs a CSP hash), with `pixi.js` marked **external** in the pack tool and in the host's own build, so both use one copy. **The PixiJS major version is part of `apiVersion`.**
- **The page is served from `scene://<id>/`**, the host's runtime at `scene://<id>/_host/`, so `script-src 'self'` works and each scene has its own origin. The scheme is registered as privileged (`standard`, `secure`) before the app is ready.
- **Order (DEC-57):** a loader spike came first (`05` section 12); the bundled scenes stay built by Vite until the loader is built.
- **No third-party runtime packages** in a catalog scene: only PixiJS and `shared/`. The contract is published as a `.d.ts` generated from `host.js`, without moving the project to TypeScript.

## 9. Assets and the scene folder

Three ways to make art, which a scene can mix: **hand-made images** (PNG, WebP, PixiJS spritesheets) in `assets/art/`; **source SVG** in `assets/art-src/`, packed into an atlas by `npm run assets` (the fish tank); or **drawing in code** (good for backdrops, skies, weather).

```
assets/
  thumbnail.webp   store picture (5.3)
  art/             shipped images and atlas.json
  art-src/         sources and generator scripts, not shipped
  audio/           short OGG or WAV
  data/            JSON
  fonts/           OFL only
```

Proposed rules for packs: only PNG, WebP, JSON, OGG, WAV and WOFF2; no HTML, executables, WebAssembly or scripts besides the scene's module; at most 25 MB; all art and sound original or under an allowed license, listed in `scene.json` or `LICENSES.md`; files loaded only from the scene's own folder (`host.assets.load(path)`, planned). The host loads the atlas of the active scene only and releases the decoded image once it is on the graphics card. Sound is short and quiet, follows a player's action and can be switched off.

## 10. Services the host provides (v0)

"Extract, do not design": nothing is built before a scene needs it.

| Service | What a scene gets | First scene |
| --- | --- | --- |
| `host.clock` | the only time source; a manual clock for tests | fishtank |
| `host.time` | date and time of the computer's wall or the chosen city's; sunrise, noon, sunset (from the latitude); `nightness()` 0 to 1 (`app/page/time.js`) | farmhouse |
| `host.world` | one snapshot of season, daylight, weather and snow (10.2) | farmhouse |
| `host.place` | name and rounded coordinates; "Atlanta, GA" until a city is chosen (DEC-88), which only sets hemisphere and day length (`app/page/place.js`) | farmhouse |
| `host.safeArea` | insets and the icon strip (`app/page/safeArea.js`) | farmhouse |
| `host.ui` | `root` for HTML in window mode; `prompt` planned | fishtank |
| `host.sound` | named short sounds from recipes (DEC-51) | fishtank |
| per-scene options | declared in `scene.json`, shown in Settings (11.2) | fishtank |
| `host.data` | `get(kind)`: the data of a declared kind (8.3); today `quotes@1` | market |
| `host.net` | planned (8.3) | none yet |

Host windows are not a service of a scene: see section 6.

### 10.1 The tray menu: host items and scene items

```
  Could not show on the desktop        a note of the host, only when there is one (greyed)
  ---------------------------------
  Feed fish                            the scene's items (menuItems), where nothing else does them
  ---------------------------------
  * Fish Tank                          host: the scenes, the active one checked
    Farm house
    Lake
  ---------------------------------
  Show in a window / Show on desktop   host
  Settings                             host: every preference, updates and support (11.1)
  Version x is available               host: only when a newer version is known
  ---------------------------------
  Quit 2ndDesktop
```

What each bundled scene adds:

| Scene | Items (macOS) |
| --- | --- |
| Fish tank | "Feed fish" |
| Farm house | "Scatter hay" |
| Lake | none |

- **The host part is the same for every scene**: a scene cannot add to it, reorder it or hide it, and the host does not edit the scene's items.
- **A scene's items are listed only where nothing else does them** (DEC-244): on Windows a scene that has `drop` (the three bundled ones) lists none, since a double click on the bare desktop, or a click in the window, does them. On a Mac, and for a scene without `drop`, they are listed. It is all of them or none, so **a scene with `drop` puts no action in `menuItems` that a click or a double click cannot do**: on Windows it could not be reached.
- **No status line and no weather line** (DEC-254): the label that stays on the desktop and Settings, "Time and weather", say it. A scene may still send `line`; the host cleans it and does not show it.
- **Icons** (DEC-216): a thin-line one on Scenes, the display mode, Settings and Quit (`assets/menu/`, `app/main/menu-icons.js`); the scenes have only their check mark, and a scene's items have none.
- **A host note** (for example, "could not attach to the desktop") is a greyed line at the top.
- **Limits:** at most 12 items, 60 characters a label, plain text. The main process asks the scene when the menu opens, waits at most 300 ms, else uses the last answer, and accepts only an id from the last menu it built.
- **The scenes** are shown only when there are two or more. With five or more, and for the store's items ("Get more scenes...", "Updates for 2 scenes"), a submenu is planned, not built.
- **macOS:** the menu bar icon has the same menu. In window mode the app menu bar has About and Settings (Cmd+,), an Edit menu, a menu named after the scene (scenes, mode, and the update notice) and a Window menu with Always on top.

### 10.2 The world: season, weather and time of day as one snapshot (`host.world`; DEC-93)

**Why.** Scenes that show the real season, weather and time must agree with each other, and none should copy 600 lines of curves and simulation. The host works out the numbers; the scenes make the pictures. Code: `app/page/world.js` and `app/page/world/`.

`host.world.at(ms)` is a pure function of the moment, place, seed and granted data; `now()` is `at(host.clock.now())`, cached until the clock, the weather table or the place changes. A snapshot is frozen plain data:

```
{ ms,
  local:    { year, month, day, hour, minute, minuteOfDay, weekday, dayOfYear },
  season:   { name, day: 1..365, position: 0..1, south, dayOfYear },
  daylight: { phase: night|dawn|day|golden|dusk, polar: null|day|night, nightness: 0..1,
              sunrise, noon, sunset, dayLengthMinutes },        // sunrise, sunset null when polar
  weather:  { kind, cloud, precipitation, fog, wind, snowShare, temperature,   // amounts 0..1, degrees C
              precipMmH, windMs, windDeg, tempC, storminess,                   // the same in units
              source: live|simulated|preview },
  snowCover: 0..1,
  today:    { highC, lowC, kind } }
```

- **Season.** `season.day` is the northern day as an exact integer, after the hemisphere shift (a southern place is half a year later) and after a preview or override; never derive it from `position`, which is for smooth values. `season.dayOfYear` is the calendar day the season was worked out for.
- **Live or simulated.** With `weather@1` and a coarse place, the connector's hourly values answer for the hours they cover (`02` section 11). Otherwise the weather is simulated from the seed, date and place, the same on every machine.
- **Amounts and units** are both given; one tested host function maps between them (the kind `fog` is a fog of 1).
- **Rain.** An hourly value is the sum of the hour that *ends* at its time, so `precipMmH` is the **next** row's and steps on the hour, while the amount `precipitation` fades over the first 30 minutes of each hour. Wind direction turns the short way over the same time. A row with a non-finite number is a hole and is simulated.
- **`today`** is of the day of `local` (23 or 25 hours at a time change): high and low from the hours held, the rest simulated, and the kind at noon. In the year in 12 hours every hour has the winter of the day shown, not of its clock time (DEC-231).
- **No capability of its own.** A scene with no grant gets the simulated default place. So **a scene that draws weather declares `weather@1` and `place: "coarse"` from the start** (DEC-94), or a player with live weather would see two scenes disagree.

**Preview** (`host.world.preview`: `set(patch)`, `clear()`, `active`) pins parts of a snapshot for the dev kit and tests; it is not saved.

- `season` is a name, `{ month }` or `{ dayOfYear }`; also `kind` and `temperatureC`; `null` lets go; a patch that does not fit throws and changes nothing. `active` is a new frozen object at every change.
- A named season shows its middle (5 April, 15 July, 20 October, 15 January; half a year later in the south). A previewed kind has its own look with no noise; snow is at most 0 degrees unless pinned and covers at least half the ground. Time of day and live data are left alone, and `today` does not follow a pinned kind or temperature.
- `place` (Reykjavik, London, Singapore, Sydney, Cape Town) works only with `DESKTOP2_DEV=1` and moves `host.place` too.
- **A scene reads `active` and never calls `set` or `clear`.** This is a convention today; scenes loaded from folders get a read-only view (part of the loader, DEC-57).

**The player's simulated world** (DEC-108; `world/choice.js`, `app/main/world-choice.js`). Saved as `world` in `settings.json`: a year in 12 hours (from 6 and from 18 o'clock on the computer's clock, its sun in standard time, snow every winter, DEC-231), a year in 12 days or one held season, with weather `auto` or a kind that fits it. A new install starts in Simulated with the year in 12 hours (`first-run.js`, DEC-230); every other install is real until the player chooses. Season, temperature and snow follow the shown day, and so does the length of the day; the weather is never live; the date and time of day stay the computer's. A preview beats it, and it beats a calendar of a scene's own. No weather request is made while it is on; the player's earlier yes is kept. A change reloads the scene page.

**A calendar of a scene's own:** `at(ms, { dayOfYear })` moves the season, mean temperature and snow to that day and keeps the real day's simulated weather. No bundled scene uses it now.

**What stays in a scene:** palettes, tables by season day, rules that use the numbers (smoke below 15 degrees, who goes out in the rain) and every picture. A scene never has its own copy of the season curve, the weather simulation or the sun.

### 10.3 The shared kit (`shared/`): what a scene may import

`host.*` is live and owned by the host; `shared/` is code, so a second scene does not write a second copy. A scene imports only `pixi.js`, its own folder and `shared/`, never `app/` (ESLint).

| Module | What it gives | Used by |
| --- | --- | --- |
| `rng.js` | `makeRng(seed)`; it is `host.rng` | all |
| `math.js` | `hash`, `unit` (stable numbers from indexes), `clamp`, `lerp`, `smooth`, `ease`, angle wrapping | host, tank, farm house, lake |
| `colour.js` | `'#rrggbb'` helpers: convert, mix, darker, lighter; no pure white or black (`docs/art-style.md`) | farm house, lake, shop street |
| `draw-ops.js` | a picture as plain drawing operations | farm house, lake, shop street |
| `picture/` | `makePicture`, `paint` (pure), `rasterize` into one texture without leaking (imports Pixi) | farm house, lake |
| `layout.js` | a design space fitted to any screen: `coverFit`, `toDesign`, `visibleDesign` | farm house, lake |
| `falling.js` | where a drop, flake, leaf or petal is, from its index and the clock | farm house, lake |
| `events.js` | things that happen now and then, found from the clock alone | lake |
| `sky.js` | sun and moon arcs, sky colours, grade, lightning, cloud, fog | farm house, lake |
| `year.js` | day of year, hemisphere shift, values between dated keys | host, farm house, lake |
| `units.js` | regional temperatures, speeds, lengths; it is `host.format` | host, scenes through it |
| `zone.js` | a time zone's offset at a moment | host |
| `three-d/` | vectors, curves, tubes, two-joint skinning (DEC-146) | tank, farm house, lake |

Rules of the kit:

1. **Pure:** no clock, DOM, network, files or `Math.random`.
2. **One copy:** when a second scene needs something, move it here in its own PR, with no rename and no change of look. Art, palettes, tables and tuning stay in the scene.
3. **Tested** in `tests/host/`.
4. A kit file that the **main process** imports must be listed in `electron-builder.yml` (`tests/host/product.test.js` checks).
5. The farm house's `game/` may import `./` and `shared/` only (**[owner]**, 2026-12-22); its remaining copies move when a PR needs them.
6. **Bundled scenes only:** the kit is reached by the build. How a loaded scene gets it is not decided.

Before writing a helper, read this table and the pure rules of the existing scenes.

## 11. Settings screens, logging and diagnostics

Settings are host pages, never scene pages. The host settings (a scene sees only what `host.settings` shows):

| Setting | Values | Default |
| --- | --- | --- |
| Active scene | a scene id | `fishtank` |
| Display mode | desktop, window | window on the first run, then the last choice |
| Always on top (window mode) | on, off | off |
| Launch at login | on, off | off |
| Sound | on, off | on |
| When the desktop is covered | 7.1 | always pause |
| Keep the city, time and weather on the desktop (DEC-161) | on, off | off |
| Display of desktop mode (DEC-139) | a display | the main one, until chosen |
| Live weather (DEC-107) | on, off | off |
| Time and weather (DEC-108) | real; or simulated (10.2) | real |
| Place (DEC-110) | a typed city, or a guess from the IP address | none until chosen (`02` section 11) |
| App updates | tell me, off (later: install automatically) | tell me |
| Options of the scene | from its `scene.json` | the scene's defaults |
| Market board: holdings, the two references, the Alpaca key (DEC-249, DEC-251; in files of their own, not in `settings.json`) | a form on "This scene" | none; `VOO` and `ONEQ`; none |

Not built: Reduce motion (7.4), scene updates, Developer mode, data sources.

- **Logging** is local: a capped, rotated file in the data folder; `host.log` lines and the host's own events, network calls by host name only. No telemetry but the daily count (`07`).
- **"Copy diagnostics"** (for developers): version, system, GPU, display mode and displays, a few settings, the scene's line, usage measurements and the last 80 log lines. Sanitized: no home folder, user name or tokens.
- **"Send error report..."** (for players): an optional "What happened?" box and the exact text (a short summary and the last 200 log lines, same sanitizer), with **Open GitHub issue**, **Copy report**, **Cancel** and a support address. Nothing is sent unless the player presses one (`02` section 12).
- "Open log folder" is not built.

### 11.1 The settings window, and what stays in the tray (DEC-89) [owner]

**The rule.** The tray holds what a player does often: the scenes, the display mode, Settings, Quit, and a scene's one-shot actions where nothing else does them (10.1). **Every preference, Sound too, and the support actions live in one Settings window** (DEC-216, DEC-244), so the tray does not grow with every scene and version.

**The window:** sections on the left, one shown on the right; changes apply at once; works with the keyboard alone (Esc closes); one window only; not resizable; destroyed when closed.

"This scene", with the fish tank running:

```
  General              |  This scene
  This scene       <   |  Fish Tank
  Time and weather     |    Bubbles    (•) Normal  ( ) Fewer  ( ) Off
  Updates              |               Rising from the rocks and corals.
  Privacy and About    |    Fish follow the pointer  (on)
                       |        Rest the pointer and the fish come to look at it.
                       |    [ Reset to defaults ]      greyed while all are at the default
```

| Section | Contents |
| --- | --- |
| **General** | Always on top (window mode only), Launch at login, Sound; When the desktop is covered (desktop mode only) |
| **This scene** | the scene's name, its options (11.2) and Reset to defaults; the section is left out for a scene without options. For the market board it also holds the holdings, the two references and the Alpaca key (`scenes/market/DESIGN.md`) |
| **Time and weather** | Show: Real time or Simulated (DEC-108). Real: the City box (typed with search, or starting from the IP guess), "Use live weather" (a yes needs a city) and, for a scene that is told the city, the switch that keeps the label. Simulated: season and weather |
| **Updates** | "Tell me about updates", the version, Check now |
| **Privacy and About** | the version, a table of what can leave the computer (what, to whom, when; DEC-116, the whole list is in `PRIVACY.md`), where the data is kept, credits, Copy diagnostics, Send error report... |

**Not built:** a "Scenes" section (installed scenes with version, license, permissions with **Revoke**, reset data, remove; Developer mode, later; the store, 1.2) and "Data sources" (`02` section 6).

**The place label (DEC-114, DEC-161).** For a minute after a city is chosen or live weather is turned on, a line at the bottom left says where the scenes now are: "London 11:02 PM · Clear, 48 °F". "Keep the city, time and weather on the desktop" keeps a smaller, ticking one for scenes that declare the place. The main process writes the words; the label takes no clicks and keeps clear of the taskbar and icons.

**Choices** of up to four values whose labels total 40 characters or fewer are radio buttons in a row, longer ones in a column, and more than four a menu (`app/page/choiceLayout.js`).

**On macOS** (measured; `05`):

- A host window opened from the menu takes the keyboard, but the menu bar stays the previous program's in desktop mode. Closing does not give the front back without `app.hide()` (section 6). The app is not in Cmd+Tab then, so "Settings" focuses the open window.
- Cmd+, works only while the app is in front; Cmd+W and Esc close; Tab goes through the controls in order. Spell check is off in the city and text fields.
- Launch at login is read back from the system every time the window opens: the player can turn it off in System Settings, and an unsigned update may need it turned on again.

### 11.2 Declaring a scene's options (DEC-89)

A scene lists its preferences in `scene.json`. The host draws them under **This scene**, saves them and gives the scene a complete, checked set. The scene draws no settings page of its own.

```json
"options": [
  { "id": "bubbles", "type": "choice", "label": "Bubbles", "description": "Rising from the rocks and corals.",
    "values": [ { "value": "normal", "label": "Normal" }, { "value": "fewer", "label": "Fewer" }, "off" ],
    "default": "normal" },
  { "id": "birds", "type": "toggle", "label": "Birds", "default": true },
  { "id": "fish", "type": "number", "label": "Fish", "min": 3, "max": 12, "step": 1, "unit": "fish", "default": 8 },
  { "id": "greeting", "type": "text", "label": "Greeting", "maxLength": 30, "suggestions": ["Welcome"], "default": "" }
]
```

| Field | Rule |
| --- | --- |
| `id` (required) | `^[a-z][a-zA-Z0-9]{0,31}$`, unique, not a name every object has (`toString`, `constructor`, ...) |
| `type` (required) | `toggle`, `choice`, `number` or `text`. There is no place type: a scene holding a free value and the place could send the place away (`02` section 5) |
| `label` (required) | plain text, at most 40 characters, no `&` |
| `description` | one line, at most 140 characters |
| `default` (required) | valid for the type |
| `values` | `choice`: 2 to 12 strings or `{ value, label }`. `number`: an optional fixed list instead of a range |
| `min`, `max`, `step`, `unit` | `number` without `values`: whole numbers only for now (a decimal comma would be misread); `step` defaults to 1; `unit` at most 20 characters |
| `suggestions`, `maxLength` | `text`: up to 8 quick picks; 1 to 60 UTF-16 units, default 30; control characters stripped |
| `applies` | `"now"` (default: `onOption`) or `"reload"` (the page is loaded again and `create` reads the value; changes that come close together are one reload). Not for sliders |

At most 12 options. A manifest that breaks a rule is refused with the reason, and the scene does not load.

- Values are saved in `settings.json` under `sceneOptions.<sceneId>.<optionId>`, not in the record, so resetting a scene's data keeps them.
- A missing or no longer valid value becomes the default, so a scene never sees a bad value and a new option needs no migration.
- The scene reads `host.settings.options` in `create` and hears changes in `onOption(id, value)`. The main process checks every change against the manifest.
- The window offers **Reset to defaults** and marks a changed control.

Today only the fish tank declares options: `followPointer` (toggle) and `bubbles` (Normal, Fewer, Off). `templates/scene/scene.json` has one of each type, and the contract test changes each option and changes it back.

## 12. Developing and testing a scene

- **`npm run dev:scene -- <id>`** runs one scene with its own data folder, in window mode with `DESKTOP2_DEV=1`, so the player's data is never touched. The **dev kit** panel (`app/page/devKit.js`, never in the product) has the **clock** (set, jump, speed up), the **shape of the stage** (3:2 to 21:9), a **pause**, and a **World** panel (season, weather, temperature, place, through `host.world.preview`). Scene options are set in the Settings window. Not in the kit yet: live data, the power state, a stage bigger than the window.
- **`npm run new-scene -- <id> ["Name"]`** copies `templates/scene/` (marked `"dev": true`): a working scene with the whole contract in comments, a record and a unit test.
- **`npm run shot -- <name> [WxH] [window|desktop] [seconds]`** (`SHOT_SCENE` picks the scene) takes a reproducible picture off screen. It is comparable on one machine only.
- **The golden state hash** gates a change that must not change behaviour: a scripted session with seed and manual clock, hashing `serialize()` and the scene graph.
- **The contract test** (`tests/e2e/contract.spec.js`) runs every folder in `scenes/`, in window and desktop mode: several sizes, 600 updates, pointer and click, menu, pause and resume, record round trip, `dispose()` leaving no objects or textures behind, repeated creates and resizes adding no textures, and the time of `update()`. Not built: "a paused hour equals a run hour" and garbage per frame (`npm run measure:alloc`).
- **The capability test** (design): a scene with nothing granted still starts and draws.
- **`npm run measure:switch`** measures memory and frame time and switches scenes 20 times (`05` section 3.1; use `--gc 1`).
- **CI** runs on Windows and macOS as far as a change needs (`scripts/ci-scope.mjs`; DEC-172). Mac-only behaviour (menu bar, Dock, memory) is checked on a Mac.

## 13. Open questions

**Decided [owner]:** covered desktop defaults to "Always pause"; the name 2ndDesktop; one scene on one display; English only; reduce motion is honoured; scene pictures in the store, not the tray; a public release before any store, and the store only when there are enough users and contributors; the app update check is separate from the store; the signing key in a protected environment; a separate catalog repository, bundled scenes in the platform repository while the contract is v0; stretch and session scenes not in 1.0; scene and app updates by a button or notice first.

**Still open**

1. Check the name (domain, trademark, GitHub organization, spelling; `03` section 8). Agreed, not done. The domain also decides the support address.
2. A second maintainer and the promised review speed, before the first outside scene (`02` section 8.1). The first is the owner, **Tuan Tran**.
3. Where the owner's scenes live at contract v1: the platform repository or `2nddesktop-scenes`, decided at 1.0. The owner leans to the latter for the desk and Stretch; until then keep them here, so a contract change is one commit.
4. **Gaps from moving the tank** are settled (DEC-51, DEC-132) except `budget.memoryMB`, one number in the bundled scenes although the systems differ (8.2).
5. **Session scenes** (for `../scenes/stretch.md`, deferred to 1.1): a scene the player starts and that ends itself. Proposal: manifest `kind: "session"`, window mode only, a list of sessions the tray can start without loading the scene, and a **visit** that switches back to the earlier scene afterwards (one visit at a time; quit or crash returns to the earlier scene). Waiting for the owner's yes.
6. **The status line of a scene that is not loaded** ("Done today at 14:10"). Proposal: `host.statusLine.set(text, { day })`, kept by the host and shown only while `day` is today. Waiting for the owner's yes.

## Appendix A: the scene design document (template)

Each scene has `DESIGN.md` next to its code, one or two pages. An idea with no folder yet is in `docs/scenes/<id>.md`.

1. Summary and vibe.
2. The player's experience (first minute, a normal day, after a week away).
3. Interaction: with no input, tray items, window clicks, Edit mode if any.
4. Rules and state: record fields, clock rules, numbers (in one config file).
5. Look and sound: layers back to front, art sources, sizes, style, sounds.
6. What it needs from the platform: capabilities, data kinds, services, options.
7. Budget and performance: memory over the empty host, frames, GPU.
8. Offline behaviour and privacy.
9. Tests: golden hash, contract test, hand checks.
10. Open questions and what is out of scope.
