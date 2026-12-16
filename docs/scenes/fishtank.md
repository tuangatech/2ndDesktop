# Scene: Fish tank (`fishtank`)

Status: the first scene and the default one; bundled. This is the short overview. **The full design is `scenes/fishtank/DESIGN.md`** (next to the code, as `platform/01` section 8.1 asks); when the two differ, `DESIGN.md` is right and this page is brought into line with it. Decisions DEC-71 (2026-11-28), DEC-124 and DEC-125 (2026-12-14) describe the rules below; **DEC-120 (2026-12-08) turns the tank into a reef** (new decor and fish, a crab, flakes instead of pellets), built in five pull requests, and this page follows each one when it merges.

## What it is

A small, calm aquarium on the desktop (behind the icons, or in a small window). Fish swim, bubbles rise, food sinks. The player can drop the fish a few flakes, from the tray menu or with a click. Nothing grows or gets hungry, nothing dies; there are no scores, streaks, names or notifications. The calm is the tank's own identity, not a rule of the platform.

## How it plays

| | |
| --- | --- |
| Start | the same 6 fish on every start, two of each species (DEC-122), at adult size and colour; the same scenery; nothing is saved (DEC-127) |
| Feeding | for fun, as often as the player likes: tray Feed fish (one flake for each fish), or a click on the water in window mode; the closest fish eats each flake; at most 5 flakes in the water (DEC-125) |
| Fish | the six a tank starts with; no eggs, no new fish (DEC-124), no growth (DEC-125) |
| Pointer | in both modes about 6 in 10 fish are curious and swim toward it, the others are shy and swim away |
| Species | clownfish, blue tang, angelfish (DEC-120), drawn as solid fish that turn in arcs (DEC-121) |
| Scenery that moves | a crab or two, and a small stingray (DEC-121); neither is a game thing |
| Names | none; a click on a fish in window mode is only a wiggle |

## What it asks of the platform

No capabilities (no network, no place, no data kinds), so it needs no consent dialog. It saves nothing (no record), and uses the sound engine, the pointer, the tray menu, and in window mode the host's HTML node. Memory over the empty host: about 33 MB on Windows and 70 MB on macOS; 30 fps in desktop mode. Fully offline; nothing leaves the computer.

## Where to read more

| Question | Where |
| --- | --- |
| Rules, look, sound, budget, tests, code map | `scenes/fishtank/DESIGN.md` |
| Why fullness and names are gone | `DECISIONS.md`, DEC-71 |
| Why eggs, growth and hunger are gone | `DECISIONS.md`, DEC-124 and DEC-125 |
| Why the tank is always the same and saves nothing | `DECISIONS.md`, DEC-127 |
