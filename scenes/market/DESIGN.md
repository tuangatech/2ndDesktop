# Market board (scene `market`, v0.5): design

2026-12-30 (DEC-249). Built so far: the board, the connector, the key and holdings in Settings, and live data on the board; the scene is marked `dev`, so only a run from source lists it until it has been checked on a real desktop (step 6). Mock-up with invented numbers: [`mockups/board.svg`](mockups/board.svg).

A quiet, professional board of the owner's holdings and the US market on the desktop. Numbers and charts only: no weather, no objects, no sound, no notifications, no highlight for a big move.

## Owner's answers

- One portfolio, up to 30 US stocks and ETFs, entered as symbol and number of shares, decimals allowed (15.05). No purchase price.
- One big chart compares today: the portfolio and two references, VOO (S&P 500) and ONEQ (Nasdaq Composite) unless changed. Below it, the portfolio over the last 30 days and up to 12 favourites. No Dow.
- Favourites are in alphabetical order, the same places every day.
- Money amounts are hidden until switched on, in Settings only (no tray item).
- The tray menu has no status line for the board: the board itself says when its prices are from.
- Data every 30 seconds, every 3 minutes while the desktop is covered, however long, and none while the computer is locked or asleep (the board then gives the new answer 15 seconds before it calls the old one stale). Outside market hours, the last close.
- For the owner's own use, with the owner's own free API key. Others may download or fork the repository.

## The board

| Area | Shows |
| --- | --- |
| Top, full width | Today: one chart with three lines (portfolio, reference 1, reference 2), each with its % change |
| Bottom left | My portfolio over the last 30 days: a smaller chart |
| Bottom right | 12 favourites, 4 across and 3 down: symbol, % change, a small chart |

- **Today's chart** runs from 9:30 to 16:00 New York time and fills as the day goes. All three lines are % change from the previous close, on one scale; the dashed line is 0%. Each line is named at its end.
- **Line colours:** portfolio blue (thicker, also on the 30-day chart), references yellow and magenta, checked to stay distinct for colour-blind readers.
- **Colour:** green up, red down, always with ▲ or ▼ and a sign, so colour is not the only cue.
- **Favourites:** ticked in Settings, at most 12. With none ticked, the first 12 from A to Z. Fewer than 12 leave empty places at the end.
- **The portfolio figures count every holding**, not only the favourites.
- **Amounts on:** the change in money stands by its percent (2026-12-31, the owner). The portfolio: its worth follows its name (`My portfolio $73,312 16 holdings`) and the change in money stands to the right of the big percent, in the same colour (`+0.51% +$372`). The 30-day chart and each tile: the change in money is right-aligned under its percent; a tile's worth stays under its symbol at the left.
- **Fit:** it stays above the taskbar or Dock. On the desktop it keeps about two columns of icons free at the left and at the right (up to 170 px each); the board is narrower than the screen is wide, so the text stays about as large.
- Desktop mode takes no clicks, so the board is made to be read at a glance. Window mode shows the same board.

Today's change of the portfolio is `sum(shares × (price − previous close)) / sum(shares × previous close)`.

**The 30-day chart uses today's share counts.** It shows what the present holdings would have done, not the account's history: a purchase or sale in those days is not seen. Splits are adjusted; dividends are not counted.

| State | What the board shows |
| --- | --- |
| No key yet | A sample board marked "Sample data", and where to add the key |
| No holdings | The two reference lines, and one line: add holdings in Settings |
| Key saved, no prices yet | Empty places and "Waiting for prices" |
| Saved key cannot be read | The sample day, and the line says that the saved key cannot be read |
| Alpaca refuses the saved key | The last figures stay (or empty places), and the line says so in amber, with where to put it right |
| No holdings and both reference boxes empty | "No symbols to show" and where to add them |
| Market closed | "Closed" and the day of the close; the last close stays |
| No answer for 10 minutes | The values dim; in amber, "No answer from Alpaca since 14:00 ET, Dec 30". The market is not said to be open, and the charts name the day, not "Today" |
| Unknown symbol | A dash on its tile; Settings says it was not found, and the totals leave it out |

## Settings

The scene is in the tray's list like the others. Choose it, then open **Settings → This scene**:

- **Board:** **Hide money amounts** (on) and **Room for desktop icons** (on).
- **Holdings:** first the row to add (symbol, shares, **Add**; Enter after the symbol goes to the shares), then the list from A to Z: a star for a favourite, the symbol, its shares and a button to remove. At most 30. A new row is tinted for a moment; each removed one is offered back (**Undo**) in its place until the section is left. A symbol with no prices is marked **no prices found**. There is one way to enter holdings, this form (DEC-251).
- **Compare with** `VOO` and `ONEQ`: any US stock or ETF. An empty box hides that line.
- **Alpaca key:** with no key that works, this comes first (**Connect Alpaca**: key ID, secret, **Save and test**). A key that Alpaca refuses is not saved; one that cannot be tested (no network) is. Once saved they are not shown again, and the group is one line at the end with **Remove key**. The line says **Connected** with the time of the prices (or the day of the close) while they arrive. A saved key that Alpaca refuses later, or that cannot be read, is said there, and the group comes first again.

A change applies at once; there is no Save button. After a change of the symbols the board keeps its last figures until the new ones come (a new holding shows a dash for that moment).

No file is edited by hand. The scene is not hidden: anyone who installs the app can choose it and use their own key, and without a key sees the sample board. (The key and holdings rows are a new part of the Settings window: a scene's ordinary options are saved in `settings.json` and handed to the scene, so neither may be an option.)

## Where the key is saved

Encrypted by the main process with Electron's `safeStorage` (Windows: DPAPI, tied to the Windows account; macOS: the Keychain), in a file of its own, `market-key.json`, in the app's data folder. It is read the first time it is needed (not at start while another scene is shown):

- installed app: `%APPDATA%\2ndDesktop` (macOS: `~/Library/Application Support/2ndDesktop`);
- run from source: `2ndDesktop (dev)` beside it, so the key is entered once for each.

It is kept decrypted in memory while the board is the active scene, and let go of when the player chooses another scene (`forgetKey`); the next time the board is active it is read again. (Letting go does not wipe the string: JavaScript cannot; the memory goes back when the collector runs. Locking or sleeping the computer keeps it, so a Mac is not asked for the Keychain at each unlock.) It is never in `settings.json`, the repository, a log, the error report or the page. Encryption protects a copied file; a program that already runs as the same user could still read it. **Use the key of a paper (practice) account**, so that a leaked key cannot place a real order.

## Data: Alpaca, free plan

Checked on 2026-12-30 on Alpaca's pages ([plans](https://docs.alpaca.markets/docs/about-market-data-api), [snapshots](https://docs.alpaca.markets/reference/stocksnapshots-1), [bars](https://docs.alpaca.markets/reference/stockbars), [FAQ](https://docs.alpaca.markets/docs/market-data-faq)):

- Free, 200 requests a minute. One request covers all 32 symbols (30 holdings, 2 references), so every 30 seconds is 2 a minute.
- Prices come from `data.alpaca.markets`, with the same key as the trading address `paper-api.alpaca.markets`, which the app uses only to read the market's hours.
- Live prices come from one exchange only (IEX), so a price can differ a little from a broker's, and a thinly traded symbol may not move for a while.
- Full-market history is free once it is 15 minutes old. So the daily closes and the earlier part of today's charts use it, the last 16 minutes come from IEX's bars (step 5b), and the newest point uses the live price.
- Requests: the prices every 30 seconds; today's 5-minute bars at the start; the daily bars of the last 30 days once a day (they hold the previous close).

**Step 0, run by the owner on 2026-12-30 after the close (6 of 6 checks passed, 32 sample symbols):**

- A paper account's key works. All 32 prices came in one request (85 ms, 19 KB); the run made 9 requests.
- Full-market 5-minute bars: 77 to 78 a symbol, the whole session. Live (IEX) bars: 20 to 78, with gaps for ONEQ, BND, COST, JPM, SCHD, TSM and VXUS. So the charts are drawn from the full-market bars, and the newest point of a thinly traded symbol can lag by minutes. A step with no bar keeps the price before it.
- 30 days are 22 trading days.
- IEX's own previous close differs from the full-market one by up to 12 cents (AMD, of 12 symbols shown); the board uses the full-market one.
- The bars came in 3 pages, though far fewer than 10,000 points: the connector follows the page token.

**Not checked yet:** whether prices change every 30 seconds while the market is open, and the terms of use (not read).

No requests while the computer is asleep or locked, or while another scene is active. (The platform's rule also names battery saver; the app has no way to see it yet.) After the close the day is asked for once more, 16 minutes later, then nothing until the next session but the market's days, once a day.

**When what is asked** (`app/main/market/connector.js`): the market's days once a day; the daily closes once for each session and again after its close; the session's 5-minute bars at the start and then every 15 minutes, so the gap behind the live price closes. Those of the whole market end 16 minutes ago, so the steps since then are asked from IEX in the same round (a price seen at the time stays; if IEX does not give them, the round goes on without); the last trades every 30 seconds (3 minutes while covered) while the market is open. An error waits 30 seconds, then twice as long each time, at most 10 minutes; a refused key waits an hour. A change of the holdings or the references waits 3 seconds for the next one (typing a list is many changes), keeps the market's days and what it has fetched, and asks only for the symbols it has not got (the prices are asked for all); a new key starts over at once, but for the market's days.

## How it fits the app

- The scene never touches the network or the key. A connector in the main process fetches, as for the weather, and hands the page a `quotes@1` table. The manifest declares it.
- Holdings are a local file in the data folder, `market.json` (`{"holdings": [{"symbol", "shares", "favourite"}], "references": ["VOO", "ONEQ"]}`); Settings writes it, and it is read at the start (a change made by hand while the app runs is lost). They stay out of logs, the error report and diagnostics. Alpaca learns the symbols, not the share counts.
- The board gets `{keySaved, keyUnreadable, keyRefused, quotes, holdings, references}` from `host.data.get('quotes@1')` and `onData`. Only the bundled board is given `quotes@1`: a scene must declare it and also be in the list of `app/main/market/grant.js`. `quotes` is null until prices have come. In `quotes` every symbol has the same number of days and of steps; an unknown symbol is not in it (`app/main/market/table.js`).
- The usage ping already sends an unknown scene as `other` (`docs/platform/07`), so nothing changes there.
- `PRIVACY.md` says that the market board, once a key is added, sends the symbols to Alpaca.
- Tests use a stub server (`DESKTOP2_MARKET_URL`, `tests/e2e/market-stub.js`; such a run has a made-up key); no test needs a key or the network.

## Steps (one pull request each)

0. **Prove the data with a real key.** A throwaway script, not committed, that the owner runs; it asks for the key without showing it.
1. This design and the decision (DEC-249).
2. The board with sample data.
3. The connector, against the stub server.
4. Settings: key and holdings; `PRIVACY.md`. A run with `DESKTOP2_MARKET_URL` never sends the stored key to the stub.
5. Live data on the board, in two pull requests (the list is from the review of PR 426, and M-134).
   - 5a: the board draws the owner's figures, with its states. `updatedAt` is also renewed by a round that asked nothing (after the close), so "no answer for 10 minutes" counts only while the market is open. The hour labels come from the session's open and close, so a half day is labelled right. The charts say "Today" only in a session of today, from a table that is not stale; else the day's date. The holdings go only to the bundled board.
   - 5b: a change of symbols keeps the last board until the new answer. A saved key that Alpaca refuses later says so in Settings, and the time of the prices is there when all is well. After a start in mid-session, the last 16 minutes are drawn from IEX's bars instead of flat and then jumped; a bar still being made does not override a price seen.
6. A check on the real desktop, memory (with live updates on a Retina and a 4K screen), and a Mac test (the Keychain may ask for a password on an unsigned build).

**Step 6, memory on Windows (2026-12-31).** `npm run measure:switch -- --switches 0 --scene market --mode desktop --settle 100` (and `--settle 600` for ten minutes) reads the board with live updates: a stub server, 30 holdings, a market open now, so the board is painted again every 30 seconds. On one screen of 1707x1067 it read 271.6 MB after 100 s and 293.0 MB after 10 minutes (21 updates); the limit is 320. 1,200 repaints forced within minutes (10 hours of updates; a throwaway script, not in the repository, handed the board a changed `quotes@1` table every 60 ms) stayed between 290 and 295 MB, and 281.6 MB after a garbage collection, so the growth stops. Not measured: a 4K screen. The Mac read 347.3 MB after 10 minutes (limit 410) and showed no Keychain dialog (`Re W-157`). Still open: a whole trading day on the owner's desktop.

## Done when

- The board has followed one whole trading day on the owner's desktop, and its closing figures match the broker's to within a few cents a share.
- Money amounts are hidden until switched on.
- The key is in no file but the encrypted one, and in no log or report.
- Memory is within the limits, `npm run verify` is green, and the golden hash is unchanged.
