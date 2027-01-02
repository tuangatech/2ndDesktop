# 2ndDesktop: product specification (short)

Status: Draft, revised 2027-01-02 (first written 2026-11-24). Written for the owner and for new contributors as the one-page entry to the design set. It summarises; the detail and the reasons are in `platform/01` to `07`, `scenes/` and the decision log `DECISIONS.md` (the log wins if they differ). Ids such as DEC-19 point to that log. Versions are written with a `v`: v0.3, v0.4.

## 1. Overview

**2ndDesktop** is a small app for Windows and macOS that puts one living scene on the desktop: behind the icons like a living wallpaper, or in a small window. A scene is a picture with its own rules and its own saved progress, and it follows the real clock, the season and, where it makes sense, the real weather or the stock market.

The app is a **platform**: it does everything that is the same for every scene (attach to the desktop, tray menu, pausing, power, saving, settings, updates) and offers a few **shared modules** that scenes use instead of each writing their own (time, place, season and weather, sound, options; section 6), so that a scene author writes only the scene. Scenes are folders and are open source.

**The first bundled scenes:**

- **Fish tank:** drop the fish a few flakes when you like; nothing dies, no scores. The project grew out of it.
- **Farm house:** a stone house under a forested mountain that shows today's season, time of day and weather.
- **Lake** (v0.4.1): a still lake under mountains, with a wooded bank, that shows today's season, time of day and weather. A click on the water skips a pebble across it (DEC-226).
- **Market board** (v0.5, not released yet): one portfolio of US stocks and ETFs against two index funds, today and over 30 days, in numbers and charts only, with the player's own free Alpaca key (DEC-249).

**One sentence for a player:** "Your desktop, alive, and quiet about it."

## 2. Goals and non-goals

**Goals**

1. A desktop that is pleasant to look at and costs almost nothing: light on CPU, GPU, memory and battery; no fan noise; never in the way.
2. A small, solid platform. A contributor can write a scene without touching platform code.
3. Safe by construction. A scene cannot harm the computer, read files or leak the player's data. The sandbox is the protection; review is the second layer.
4. Works offline. The network is a service of the host that a scene may ask for, with the player's consent.
5. Honest and private: no accounts, no ads. All player data stays on the computer; the one thing the project is told is a daily count (`platform/07`). The market board, once a key is saved, sends the symbols held (never the share counts) to Alpaca.

**Non-goals (for now)**: accounts and social features, paid scenes or ads, running unreviewed code from strangers, Linux and mobile, two scenes at once, more than English, one scene per display.

**Tone belongs to the scene.** The tank is calm and quiet by design. The platform does not promise calm for every scene, but it promises politeness for all of them (section 5.4).

## 3. Who it is for

| Who | What they want | What they never do |
| --- | --- | --- |
| **Player** | A scene on the desktop that they leave running; a minute a day at most; a way to switch scenes from the tray | Read documentation, edit files, create an account (the market board alone needs the player's own Alpaca key) |
| **Scene author (contributor)** | Write a scene with web skills (JavaScript, PixiJS), test it with a dev kit, share it as a folder or later through the catalog | Touch the host code, handle signing, packaging or security |
| **Maintainer** | Keep the platform small, review scenes, ship releases | Run a server, moderate an open upload box |

The first maintainer is the owner, Tuan Tran; a second is still to be named (risk: section 8).

## 4. Core concepts

| Concept | Meaning |
| --- | --- |
| **Host** | The app itself: desktop window, tray, pausing, power policy, saving, settings, network, logging, scene loading, the shared modules. Trusted. |
| **Scene** | One living picture: a folder with a manifest (`scene.json`), code, art and sound. Runs in a sandbox. |
| **Record** | A scene's saved progress, one file per scene. Switching scenes never loses it. |
| **Contract** | The rules between host and scene (what a scene may ask, what it gets). **v0** until a third scene is written against it from outside; then published as a `.d.ts` file. |
| **Platform module** | A service the host gives every scene through `host`: for example `host.clock`, `host.time`, `host.place`, `host.world`, `host.sound`, `host.record`. The list of what is built is `app/page/host.js` (DEC-132). Scenes use them and never call services themselves. |
| **Capability** | Something a scene must declare to use: network hosts, a data kind, the player's place. Denied by default. |
| **Data kind and connector** | A named shape of data (`weather@1`, `quotes@1`) and the host-side code that fills it from a service. |
| **Pack and catalog** | A scene as one signed file; the signed list of packs a player can install. Later (v1.2). |
| **Desktop mode / window mode** | On the desktop behind the icons (takes no clicks: on Windows a double click on the bare desktop reaches the scene, on a Mac the scene's actions are in the tray) / in a small window (clickable, may stay on top). |

## 5. How people use it

### 5.1 A player

1. **Install.** Download from the GitHub release page (Windows x64 installer; macOS Apple silicon image) and open it. First launch shows the fish tank in a window, with a short hint about the tray icon. No sign-in, no questions. The app is not signed, so each system warns once before it opens (DEC-257).
2. **Live with it.** Move the scene onto the desktop from the tray ("Show on desktop"). The scene follows the clock: the farm house changes with the season and the light. After Win+D or a meeting the scene has caught up. The player does nothing else, or spends about a minute a day.
3. **Switch scenes.** Tray, "Scenes", pick one. Each keeps its own progress. The host keeps a fallback to the bundled copy if a scene fails to load.
4. **Adjust.** "Settings" (one host window): display mode, always on top, launch at login, sound, "When the desktop is covered", reduce motion, real or simulated time and weather, live weather, place, "Tell me about updates", the options of the active scene; for the market board its holdings and key.
5. **Get help.** Tray, Settings: check for updates (Updates), "Send error report" (a short sanitized text the player reads first; Open GitHub issue, Copy report, and a visible support address) and what About says (About).

### 5.2 A scene author

1. Copy the template (`npm run new-scene <id>`), write `scene.json` and the factory `create(host)`.
2. Develop with `npm run dev:scene <id>`: a fake host with controls for the clock, season, weather, place, window shape and power state.
3. Pass the contract and capability tests (create, resize, many updates, serialize, dispose, no leaks, same state after a pause; it runs again with reduced motion).
4. Share the folder; a player loads it by hand in **Developer mode** (not built; planned after v0.5). Later (v1.2) the author registers it in the catalog, and CI builds a signed pack from a pinned commit.

### 5.3 The maintainer

Reviews a scene at depth A, B or C by what it asks for, merges, cuts a release (tag, CI builds installers and attestations) and can revoke a scene after publishing.

### 5.4 What every scene gets, and cannot opt out of (politeness)

Never takes focus or moves above other windows by itself, never takes a click meant for an icon, never flashes the tray, never shows a notification, sound only as a reaction to the player's own action (the main process enforces mute), reduce motion honoured, frame rate asked per scene (tank 30, farm house 15, DEC-72) and capped by the host.

## 6. Main features

### 6.1 Platform modules that scenes can use

A scene gets these through `host` and nothing else (no Node, no files, no `fetch`). A module is built when the first scene needs it, not before.

| Module | What a scene gets |
| --- | --- |
| `host.clock`, `host.rng` | The only source of time (a scene never reads the clock itself, so tests and screenshots can set it) and a seeded random generator |
| `host.time` | Date and time on the computer's own wall, sunrise, noon and sunset, how dark it is |
| `host.place` | A coarse place (the default, a typed city, or the time zone) for sun and weather |
| `host.world` | **Built in v0.3.** The season, the weather and the time of day as one module: the same rules for every scene, simulated offline and replaced by the real weather when live weather is on; a preview in the dev kit and in Settings. The farm house is refitted to it, and the lake will be written against it |
| `host.data` | **Built in v0.5** for `quotes@1`, given to the bundled market board only; other data kinds are planned, marked live or simulated. The weather (`weather@1`) comes inside `host.world` |
| `host.record`, `host.settings`, scene options | Saved progress, read-only host settings, and options declared in `scene.json` and drawn by the host |
| `host.sound`, `host.ui`, `host.safeArea`, `host.log` | Short synthesized sounds, a node for window-mode HTML, the room left by the taskbar and the icons, and a log line |
| `host.net` | A named request to a host the scene declared (none used yet) |

### 6.2 What the host does

| Area | What | Version |
| --- | --- | --- |
| **Desktop** | Desktop mode behind the icons and window mode, recovery after Win+D, Explorer restart and display changes; tray / menu bar; single instance; launch at login | v0.1 |
| **Scenes** | Manifest and registry; "Scenes" in the tray; switch with a save handshake; fallback scene; PixiJS provided by the host, page served from `scene://<id>/` | v0.2 |
| **Power and pause** | Stops drawing when the screen is locked or asleep, a full-screen app is in front, or the desktop is covered (setting "When the desktop is covered": Always pause by default). Pause means stop drawing only; the scene catches up from the clock. Hard budgets, measured on real machines: 0.5% of a core when stopped, 30 fps and 3% of a core in desktop mode, and after an hour 320 MB on Windows (DEC-144) and 410 MB on macOS (DEC-165) | v0.1 and v0.2 |
| **Saving and settings** | A record per scene (atomic write and backup); host settings; scene options; the market board's holdings and encrypted key in files of their own | v0.2, v0.5 |
| **Bundled scenes** | Fish tank, then farm house (simulated weather) | v0.1, v0.2 |
| **Public preview** | Unsigned Windows installer and Mac build (a pre-release), download page, first-open README with the SmartScreen and Open Anyway steps, an app update check separate from the store (a notice only), the error report, the Settings window | v0.3 |
| **Live weather and place** | The host asks the free Open-Meteo service (no key, no account) for the hourly values of the next 24 hours (and, once, the last 72 hours for the snow on the ground), about once an hour while the computer is awake and a weather scene is active; the place comes from the time zone, a typed city, or later an IP lookup only with consent; the player can say never; the scene falls back to simulated weather | v0.3 |
| **Lake** | The third bundled scene (DEC-173), written against `host.world` (`../scenes/lake/DESIGN.md`) | v0.4.1 |
| **Market board** | The fourth bundled scene (DEC-249): the host asks Alpaca with the player's key, every 30 seconds in market hours and every 3 minutes while the desktop is covered; holdings are typed in Settings (`../scenes/market/DESIGN.md`) | v0.5 |
| **Open contributions** | `CONTRIBUTING.md`, template, dev kit, DCO sign-off, Developer mode ("Load a scene folder", off by default, with a warning) | later (was v0.5) |
| **Signing** | Not planned: every release is unsigned and an update is a new download (DEC-257, which drops the signed release of v0.6) | none |
| **Contract v1** | A third scene from outside the project (loaded by Developer mode) is written against the contract; `.d.ts` published | v1.0 |
| **Scene store** | The catalog (signed, in a separate repository), the store window, install, update, revoke; more first-party scenes and the data kinds and connectors they need | v1.2 |
| **Not scheduled** | Declarative scenes, isolated script scenes, Edit mode, one scene per display | after real requests |

Versions up to v0.4 are released and v0.5, the market board, is the one being finished. Everything after is design notes, not backlog, until its version starts and the event that unlocks it has happened. The plan of each version is kept in `implementation-plan/`.

## 7. Quality and safety requirements (the ones that shape the product)

- **Security.** The main process is the security boundary; scene pages have no power it does not hand out call by call. Scene sandbox on, no Node, strict CSP, a bridge that is harmless when abused (validated, size-capped, rate-limited, scoped to the active scene). A scene is never an executable. Contributors never upload binaries; the project's CI builds what players install.
- **Network.** Only the host fetches (connectors in the main process): a fixed host list, size and time limits, no redirects off the list. Live weather has its own switch, the market board sends nothing until a key is saved, and the update check has "Tell me about updates". The weather provider sees the player's IP address and the coarse place; Alpaca sees the IP address and the symbols, and knows whose key it is; the privacy page says so.
- **Privacy.** No accounts. A daily count of the scene in use goes to the project's server (`platform/07`, DEC-185, DEC-192); success is also judged from downloads, stars, issues and an optional survey link. Error reports leave the computer only when the player presses a button, after reading them.
- **Resource budgets** are hard and measured on real machines, because CI runners have no real GPU.
- **Accessibility.** The system "reduce motion" is honoured; nothing flashes; the tray and settings are reachable by keyboard.
- **Licensing.** Code MIT; art and sound CC BY 4.0 or CC0; fonts OFL; DCO sign-off; each scene declares its license and CI checks it. Weather data is credited to Open-Meteo, with a link (its free service is for non-commercial use).

## 8. Success measures and main risks

**How we will know it works**: the daily count (active installs, by scene), release downloads, stars, issues, requests from people who want to write a scene, and the optional survey link. These numbers exist from v0.3 and decide whether the store (v1.2) is built. The bar is set when v0.3 is out (DEC-36).

| Risk | Answer so far |
| --- | --- |
| **Bus factor**: one person and AI sessions hold the keys and accounts | Written down as a risk; an offline rotation key and a recovery note; name a second maintainer |
| A malicious or compromised scene | Sandbox first; pinned commit built by CI; automatic gate; human checklist by depth; revoke after publishing; no third-party runtime packages in the first catalog |
| The desktop is mostly covered, so the scene is rarely seen | Window mode is a first-class mode; a first-run hint for the Windows 11 tray overflow |
| Memory (an empty WebGL page already costs about 245 MB on macOS) | 320 MB on Windows and 410 MB on macOS after an hour, settled (DEC-144, DEC-165; a scene switch may read more for 6 s, DEC-180); the scene is sized by the budget |
| The app is unsigned: the warnings put people off, and Windows Smart App Control may block it | The README and download page give the steps; every file has a checksum and a GitHub attestation (DEC-257) |
| Alpaca changes its free plan or terms (the terms have not been read) | One connector behind a data kind; without a key the board shows sample data |
| The weather service changes its terms or limits | One connector behind a data kind, so another provider can replace it; simulated weather as the fallback |
| Building a store nobody needs | Public preview (v0.3) first; the store waits for the bar (DEC-17, DEC-19, DEC-35) |
| Electron security updates | Upgrade within the three-major support window and at once for a security release, with the golden hash and the attach checks after each (DEC-33) |

## 9. Open questions

1. **The name.** Check of the domain, trademark, GitHub organization and spelling is agreed and not done. The domain also decides the support e-mail address.
2. **The second maintainer** and the promised review speed: to be chosen before the first outside scene.
3. **The bar for the store.** Which numbers of downloads, stars, issues and author requests mean "enough"; set after v0.3.
4. **Where later first-party scenes live** (the platform repository or a separate `2nddesktop-scenes`): decided at v1.0; the owner leans to the separate repository for later scenes.
5. **Weather provider**: is a second provider needed as a fallback to Open-Meteo?
6. **Error report endpoint**: how long a pre-filled GitHub issue may be; the one-click Send endpoint comes after the first public release.
7. **DCO or CLA**: decide before the first outside contribution; it cannot be added afterwards without asking everyone.
8. **Measurements still open**: the cost of the host settings window on Windows; Windows battery saver and macOS Low Power Mode have no known Electron API.

## 10. Where to read more

| Question | Document |
| --- | --- |
| Where are we, and what is next? | `STATUS.md`; the plan of each version in `../implementation-plan/` |
| How is it built, what is the scene contract, the host's modules, power rules, tray menu? | `platform/01-platform-architecture.md` |
| What can a scene do, sandbox, data, network, secrets, review, error report? | `platform/02-security-data-and-network.md` |
| Releases, updates, the catalog, licensing, versions and phases? | `platform/03-distribution-and-roadmap.md` |
| What was measured and checked on the two systems? | `platform/05-measurements-and-checks.md` |
| Each scene | `../scenes/fishtank/DESIGN.md`, `../scenes/farmhouse/DESIGN.md`, `../scenes/lake/DESIGN.md`, `../scenes/market/DESIGN.md`; `../scenes/shopstreet/DESIGN.md` (not planned) and `scenes/desk.md` are proposals |
| Why a thing is the way it is | `DECISIONS.md` |
