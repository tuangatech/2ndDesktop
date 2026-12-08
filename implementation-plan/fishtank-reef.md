# The reef tank (DEC-120)

Working notes; `docs/` and the DEC log win where they differ. Owner decision 2026-12-08: build it now, before the tag `v0.3.0`.

## Steps (one concern each; each needs `npm run verify`, a review and green CI on both runners)

| #   | Step                                                                                                                                                                                                     | Gate                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 1   | This plan, DEC-120 and the notes in `scenes/fishtank/DESIGN.md`                                                                                                                                          | docs only                                                                       |
| 2   | `scenes/fishtank/art/gen-reef-art.mjs` and its SVG output: staghorn, sea fan, two rocks, two weeds, grey background silhouettes, clownfish, blue tang, crab; atlas rebuilt, nothing uses the new art yet | `npm run assets` runs; atlas size recorded; nothing else moves                  |
| 3   | Decor and far background use the new art (`data/decor.json`, `layout.js`, `backdrop.js`)                                                                                                                 | layout and backdrop tests; baseline pictures re-recorded on purpose             |
| 4   | Species: clownfish, blue tang, angelfish; sizes; 4 fish at the start; stage tints; the old species are retired                                                                                           | species, palette and repository tests; golden hashes re-recorded on purpose     |
| 5   | The crab: scenery on the sand, pure movement rules, a click scuttles it                                                                                                                                  | unit tests of its rules; no saved state                                         |
| 6   | Feeding without pellets: rules, record, tray, HUD, hint, tests, docs (two pull requests if over about 400 lines: rules, then view)                                                                       | pacing test still holds the 2 meals a day; golden hashes re-recorded on purpose |

## Decisions of DEC-120 that the steps follow

Muted colours; fish sizes 30% smaller, the blue tang 40%; one or two crabs; a fish eats at most twice in 24 hours; growth and eggs per meal as before; the record stays schema 1.

## Risks

Memory: the atlas was 2048 x 1228 before step 2; measure after step 2 and after step 4 (`npm run measure:switch`; limits 280 MB Windows, 375 MB macOS). Legibility over desktop icons: the top two thirds stay open water. A Mac look at the new art and the crab is one `W-n` item when step 4 is merged.
