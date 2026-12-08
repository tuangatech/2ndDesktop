# The reef tank (DEC-120)

Working notes; `docs/` and the DEC log win where they differ. Owner decision 2026-12-08: build it now, before the tag `v0.3.0`.

## Steps (one concern each; each needs `npm run verify`, a review and green CI on both runners)

| #   | Step                                                                                                                                                                                                                             | Gate                                                                                                       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 1   | This plan, DEC-120 and the notes in `scenes/fishtank/DESIGN.md`                                                                                                                                                                  | docs only                                                                                                  |
| 2   | Decor and far background: `scenes/fishtank/gen-reef-art.mjs` (pieces in `art-gen/`) draws staghorn, sea fan, two rocks, two weeds and four grey far pieces; `data/decor.json` and `backdrop.js` use them; the old generator goes | layout and backdrop tests; golden graph hash and baseline pictures re-recorded on purpose; memory measured |
| 3   | Species: clownfish, blue tang, angelfish (art in a generator module of its own); sizes; 4 fish at the start; stage tints; the old species are retired                                                                            | species, palette and repository tests; golden hashes re-recorded on purpose                                |
| 4   | The crab: art in its own generator module, scenery on the sand, pure movement rules, a click scuttles it                                                                                                                         | unit tests of its rules; no saved state                                                                    |
| 5   | Feeding without pellets: rules, record, tray, HUD, hint, tests, docs (two pull requests if over about 400 lines: rules, then view)                                                                                               | pacing test still holds the 2 meals a day; golden hashes re-recorded on purpose                            |

## Decisions of DEC-120 that the steps follow

Muted colours; fish sizes 30% smaller, the blue tang 40%; one or two crabs; a fish eats at most twice in 24 hours; growth and eggs per meal as before; the record stays schema 1.

## Risks

Memory: the atlas was 2048 x 1228 before step 2; measured after step 2 (Windows, 20 switches: total 222 to 252 MB, tab 50 to 72 MB; about as before) and to measure after step 3 (`npm run measure:switch`; limits 280 MB Windows, 375 MB macOS). Legibility over desktop icons: the top two thirds stay open water. A Mac look at the new art and the crab is one `W-n` item when step 3 is merged.
