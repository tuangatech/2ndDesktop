# 2ndDesktop

Your desktop, alive, and quiet about it.

2ndDesktop puts one living scene on the desktop of a Windows or macOS computer: behind the icons like a living wallpaper, or in a small window. A scene is a picture with its own rules and its own saved progress. The app does everything that is the same for every scene (attaching to the desktop, the tray menu, pausing, saving, settings), so that a scene is just a folder anyone can write.

https://github.com/user-attachments/assets/1c177c66-b04f-4b47-953d-244affa33648

<sub>The 40-second video: the lake through the seasons, the farm house at dusk and the fish tank.</sub>

| <picture><img alt="The lake on a summer evening, with a heron, ducklings and a deer" src="docs/media/lake-summer-evening.jpg"></picture> | <picture><img alt="The farm house on a snowy winter day" src="docs/media/farmhouse-winter-day.jpg"></picture> |
| :-----------------------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------: |
|                                         The lake, a summer evening                                          |                          The farm house, a winter day                         |

> **An early preview.** **[Download it here](https://tuangatech.github.io/2ndDesktop/)**; every version is on the [Releases page](https://github.com/tuangatech/2ndDesktop/releases). The app is not signed, so each system warns once ([Install](#install)). What changed is in [`CHANGELOG.md`](CHANGELOG.md).

The installers carry everything the app needs: there is nothing else to install.

## Scenes

| Scene | State |
| --- | --- |
| Farm house (`scenes/farmhouse/`) | A house under a forested mountain, with its animals, that shows the real day, season and weather, or a simulated world. |
| Fish tank (`scenes/fishtank/`) | A small reef whose fish come to eat the flakes you drop. Calm and quiet by design. |
| Lake (`scenes/lake/`) | A still lake with mountains behind and a wooded bank, that shows the real day, season and weather, with animals that visit now and then. Click the water to skip a pebble (on the Windows desktop, double-click it). Nothing to save. |
| Market board (`scenes/market/`) | Your stocks and funds against the US market, in numbers and charts, with your own free data key ([below](#market-board)). New in version 0.5, which is not released yet. |

More scenes are ideas for later; see [`docs/scenes/`](docs/scenes/) and the roadmap in [`docs/platform/03-distribution-and-roadmap.md`](docs/platform/03-distribution-and-roadmap.md).

## Market board

A quiet board of one portfolio: no weather, no sound, no notifications. Today's chart puts the portfolio beside two funds, VOO (S&P 500) and ONEQ (Nasdaq Composite) unless you change them, all as % change. Below it are the portfolio's last 30 days and up to 12 favourites. Money amounts are hidden until you switch them on.

**Until version 0.5 is released, only a run from source lists it.** Choose it in the tray, then open Settings, **This scene**:

1. Make a free account at [Alpaca](https://alpaca.markets) and copy the key ID and secret of its **paper** (practice) account, so that a leaked key cannot place a real order.
2. Enter them under **Connect Alpaca**. The key is saved encrypted on your computer.
3. Add your holdings: up to 30 US stocks and ETFs, each as a symbol and a number of shares.

Without a key the board shows sample data. Prices are asked every 30 seconds while the market is open (every 3 minutes while the desktop is covered). Live prices come from one exchange (IEX), so they can differ a little from your broker's, and the 30-day chart applies today's share counts to the past days. It is a glance at your holdings, not an account statement or advice. The design is in [`scenes/market/DESIGN.md`](scenes/market/DESIGN.md).

## What it does

- **Desktop mode** shows the scene behind your icons and takes no clicks. **Window mode** is a small window you can move and resize. The tray menu changes the scene and the mode. To play, click the window or, on Windows, double-click the desktop; on a Mac the menu has the scene's actions. Preferences (sound too), updates and error reports are in Settings, which the menu opens.
- **Polite by default:** it pauses when the desktop is covered or hidden, runs at no more than 30 frames per second on the desktop, and stays within a memory budget.
- **Private:** no account with this project, no ads. A daily count of the scene in use, with a random number that changes each month. Your saved progress stays on your computer. The market board, once you add a key, sends your symbols (never the share counts) to Alpaca. A bug report is shown to you first and only you send it.
- **Works offline**, except the market board's prices. The network is used for live weather (off until you turn it on), the city box and its guess of your city, the market board (only with your key), a daily check for a newer version (you can turn it off) and the daily count. [`PRIVACY.md`](PRIVACY.md) lists each request.

## Install

The app is not signed, and there is no plan to sign it, so each system warns once, the first time it is opened. The warning is expected; it does not mean the file is damaged. Get the file from the [download page](https://tuangatech.github.io/2ndDesktop/): the `.exe` for Windows, the `.dmg` for a Mac.

**Windows 10 or 11.** Run the installer. If it says "Windows protected your PC", click **More info**, then **Run anyway**. The app installs for the current user (no administrator password), adds a Start menu entry and shows an icon in the tray. A computer with Windows 11 "Smart App Control" turned on may block an unsigned app with no way to allow it.

**macOS 13 or later, Apple silicon.** Open the disk image and drag 2ndDesktop to Applications, then open it from Applications.

1. macOS says "2ndDesktop" Not Opened (Apple could not verify that it is free of malware). Click **Done**.
2. Open **System Settings**, then **Privacy & Security**, and scroll down to the **Security** section.
3. Under the line saying "2ndDesktop" was blocked, click **Open Anyway**.
4. A second question appears with its own **Open Anyway** button. Click it, then enter your password or use Touch ID. The app opens by itself.

This is needed once for each version. Right-clicking the app and choosing Open no longer works on recent versions of macOS. An Intel Mac is not supported. After an update the steps come again, because each unsigned build is a new app to macOS.

**Updating.** The app tells you when a newer version is out; you download and install it the same way. Your settings, saved progress and holdings stay.

**Checking a download.** An unsigned file cannot prove who made it, so the release carries two checks. `SHA256SUMS.txt` lists the SHA-256 of every file: `shasum -a 256 -c SHA256SUMS.txt` on a Mac, `Get-FileHash <file>` in PowerShell. And GitHub attests that each file was built by this repository's release workflow from the tagged commit: `gh attestation verify <file> --repo tuangatech/2ndDesktop`. That says where the file was built, not that the code was audited. What leaves your computer is on one page: [`PRIVACY.md`](PRIVACY.md).

**Where the saved progress is, and how to remove everything.** The settings, and the farm house's saved progress, are in `%APPDATA%\2ndDesktop` on Windows and `~/Library/Application Support/2ndDesktop` on a Mac; the market board keeps your holdings (`market.json`) and your encrypted key (`market-key.json`) there too. To remove the app, uninstall it from Apps (Windows) or drag it to the Bin (Mac); the folder stays until you delete it yourself. The saved progress is not sent anywhere. [`PRIVACY.md`](PRIVACY.md) says what the daily count holds.

## Run it from source

You need Node 24 (`.nvmrc`; the repository pins it in `engines`, so on a machine whose default Node is newer, run `fnm use` or `nvm use` first) and npm. On a Mac the app runs on Apple silicon, macOS 13 or later.

```
npm ci
npm run dev
```

`npm run dev` opens the app with live reload, in the saved display mode (window mode on a first run; if the saved mode is desktop, it opens on your desktop). To run a build instead: `npm run build && npm start`.

If `npm ci` finishes but the app says Electron is missing, run `node node_modules/electron/install.js` once.

Other commands:

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Builds, then runs the end-to-end tests (Playwright for Electron; real windows open for a minute or two) |
| `npm run lint`, `npm run format:check` | ESLint and Prettier |
| `npm run shot -- <name> <WxH> <window or desktop> <seconds>` | A reproducible picture of the scene, written to `shots/` |
| `npm run dist` | Builds an installer (Windows) or a dmg (macOS, Apple silicon) into `release/`; needs the network (it downloads Electron and, on a Mac, a second native package). The Mac build is unsigned: the first open needs Privacy & Security, Open Anyway |

Development runs use their own data folder (`2ndDesktop (dev)`), so they never touch a real save.

## How it is built

Electron and PixiJS 8, plain JavaScript (ES modules), no framework.

```
app/main/    Electron main process: desktop attach, tray, power, saving, settings, data connectors, diagnostics
app/page/    the page the app shows: the PixiJS app, the loop, art and sound loading
scenes/      one folder per scene (scene.json + index.js), with its own tests
shared/      the shared kit: pure helpers every scene may import (math, colour, seeded random, 3D tools); read `docs/platform/01`, section 10.3 before writing a helper of your own
scripts/     build, picture, icon and measurement scripts
tests/       host unit tests (tests/host) and end-to-end tests (tests/e2e)
docs/        the design documents
```

The main process is the security boundary, and a scene is never trusted. A scene never reads the clock or uses unseeded random numbers itself, so that tests and pictures run the same simulation every time. (On a Mac the window picture can still come out as one of two nearly identical hashes; see `docs/STATUS.md`.)

## Documents

- [`docs/2nddesktop-specs.md`](docs/2nddesktop-specs.md): the product on one page.
- [`docs/README.md`](docs/README.md): the index of the design set; [`docs/STATUS.md`](docs/STATUS.md): where the work is now; [`docs/DECISIONS.md`](docs/DECISIONS.md): why things are as they are.
- [`docs/platform/`](docs/platform/): architecture and the scene contract, security, data and network, releases and roadmap.
- [`SECURITY.md`](SECURITY.md): how to report a vulnerability (privately).

## Contributing

Contributions of code are not open yet: the platform and the contract are still changing. Bug reports and scene ideas are welcome as issues.

## License

MIT, see [`LICENSE`](LICENSE). The art is original: it was drawn by an AI tool (SVG and, for the fish and the stingray, drawing code written by Claude Code), the sounds are synthesized in code, and the font is OFL. The code started in the Fish Tank project by the same author; see [`NOTICE`](NOTICE).
