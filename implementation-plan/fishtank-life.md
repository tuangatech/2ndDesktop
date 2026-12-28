# Fish tank: more life

Plan, 2026-12-24. Steps 1 and 2 are built (2026-12-26, in v0.4.1) and step 3 (2026-12-28, for v0.4.2, DEC-228); steps 4 and 5 are not. Working notes: `docs/` and the DEC log win where they differ.

## Why

The owner: the fish seem to stay in the middle, and the tank is boring now.

## Why the fish stay in the middle

From reading `view/Fish.js`, `view/steering.js`, `view/layout.js` and `view/visualConfig.js`. Not measured in the running app.

- The swim area already stops 6% of the tank height short of each edge, and above the sand.
- A soft push starts 38 units (12% of the height) inside that area. It is stronger than a fish's pull towards its target, so a fish stalls well short of an edge.
- A fish picks a new target every 4 to 10 seconds. At about 20 units a second it cannot cross a wide screen (about 570 units at 16:9) in that time.
- Targets are spread evenly, so the paths between them cross the centre more than anywhere else.

## Rules for every activity

- Calm stays: at most one special activity among the fish at a time, with plain swimming in between.
- Food comes first, then the pointer reaction, then the activity. Every activity can be cut off.
- Which activity and when comes from a seeded random number and the scene's own time. No clock.
- Nothing is saved, nothing is counted, nothing is added to the tray menu, no new sound.
- The choosing and the movement are pure functions with unit tests, like `rayWalk.js` and `crabWalk.js`.

## Steps

One pull request each, about 400 changed lines or fewer. Each stops for the owner to watch it.

| Step                             | What you see                                                                                                                           | Gate                                                                             |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 1. Roam the whole tank           | Narrower edge margin; some targets chosen near the edges, the surface and the sand; a target is kept until the fish arrives            | Time spent in the outer fifth of the width and height, measured before and after |
| 2. Feeding on the sand           | A fish tips head down, pecks once or twice, raises a small puff of sand, swims off                                                     | A fish going for a flake drops it at once; no fish enters the rock               |
| 3. Stingray                      | It roots along the sand with its nose, puffing sand; it buries itself until only the eyes show, then shakes off in a cloud             | It never stays buried after a click                                              |
| 4. Crabs                         | It picks at the sand and brings food to its mouth (claws stay low); digs in; ducks away when the stingray comes near                   | Two crabs never stand in each other                                              |
| 5. Fish together and at the rock | A short chase; two of a kind swim as a pair; a rest, then a dart; pecking at the rock and coral; the clownfish keep near one home spot | At most one special activity at a time; no fish through fish or stone            |

Later, only if wanted: a gulp at the surface; a fish that comes to the sand the stingray stirred up; a rare visitor, such as an eel looking out of the rock (new art).

## Notes for the build

- Step 2 needs a steeper head-down angle than the 25 degrees the body tilts now.
- Steps 2 and 3 share one pooled sand puff, so no garbage is made per frame.
- Memory and frame time: `npm run measure:switch` before step 2 and after step 5.
- The golden graph hash will move in every step, and the baseline pictures with it. Each re-pin needs the owner's yes, with the reason written in `tests/golden.spec.js`. The state hash must not move.
- `scenes/fishtank/DESIGN.md` says the crabs ignore fish and food and the stingray is scenery that only rests and swims. Steps 3 and 4 change that: a new DEC line and the text of DESIGN.md go with them.

## To decide

1. **Version of steps 3 to 5.** The lake is v0.4.1 and in development. Recommended: they come after it, as v0.4.2. (The owner put steps 1 and 2 into v0.4.1.)
2. **Which steps.** Recommended: 1 to 3 first, then watch for a few days before 4 and 5.
