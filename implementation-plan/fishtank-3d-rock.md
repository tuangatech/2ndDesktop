# A 3D rock for the tank

Working notes; `docs/` and the DEC log win where they differ. Written on 2026-12-13, after the owner saw the prototype; approved by the owner the same day and written down as DEC-123.

## Goal

One big rock with depth, with corals and weeds on it, in place of the flat scenery. Fish swim in front of it, behind it and through its openings, and look nearer and farther. Gray rocks stand far behind, out of focus. The game does not change: food, meals, growth, eggs, the saved record (schema 1) and the tray stay as they are.

## The look, as the owner asked for it

- Two openings in all; the rest is solid rock with a rough, pitted surface.
- Few weeds, in dull colours, each fixed in the stone. Two of them are long and wave.
- Far rocks in gray, blurred.

Every piece has an id in `docs/scenes/fishtank-cast.md`; changes are asked for and made by id.

## What the prototype showed

Branch `tank-rock-prototype` (commit `3d9acf2`); `DESKTOP2_SCENE_OPTIONS='{"rock3d":true}'` switches it on. It is kept as a record and is not merged as it is.

- The rock is built by code at startup (a distance field of limbs, then a surface mesh): about 181,000 triangles, no picture files. The far rocks are one blurred picture painted once per layout.
- On this Windows PC, one run each, desktop mode, before the two waving weeds were added:

|                       | Today's tank | With the rock |
| --------------------- | ------------ | ------------- |
| Memory (limit 280 MB) | 246 MB       | 257 MB        |
| Frame rate (cap 30)   | 29.5         | 29.5          |
| Work per frame        | 0.9 ms       | 1.4 ms        |
| Graphics load         | 19%          | 23%           |

- Building the rock takes about 0.75 s of processor time (three runs in Node); two runs on a busier machine took 2 and 5 s. Not yet measured inside the app.

## Decided (DEC-123)

1. **Version:** a v0.3.x update of its own, after the 3D fish and not mixed with v0.4.
2. **The flat scenery goes away.** Every tank gets the same rock; today each tank's seed arranges its own rocks and corals.
3. **Crab:** it walks on the sand in front of the rock's foot, because behind it the crab is mostly hidden.
4. **Very wide screens** (21:9 and wider) get a third small pile, so the sides are not bare.
5. **Flakes** stay in front of the rock, so food is always seen. (Bubbles were here too; since DEC-149 they have depth.)

## How it fits the code

- New files in `scenes/fishtank/view/reef3d/`: `mesh.js`, `rockShape.js`, `coralShape.js`, `reefPlan.js` and `avoid.js` (pure), `Reef3D.js` and `farRocks.js` (Pixi).
- The rock writes depth. A fish's place in the depth buffer follows its real depth, so the graphics card hides what is behind the stone.
- A fish keeps the way it moves on screen and chooses a depth that is free of stone (`avoid.js`).
- A switch, off until the last step, so `main` stays releasable. Off, nothing in the tank changes.

## Steps

One pull request each, under about 400 changed lines where possible, with `npm run verify`, a review and green CI on both runners.

| #   | Step                                                                                                                                                                                                               | Gate                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | DEC line, this plan, the cast sheet, notes in `DESIGN.md` and `art-style.md`; the prototype branch pushed (done)                                                                                                   | Docs only                                                                                                                                                                                |
| 1   | The rock's shape and mesh (`mesh.js`, `rockShape.js`, the limbs)                                                                                                                                                   | Tests: two openings, no loose chip of stone. Nothing drawn                                                                                                                               |
| 2   | Corals, sponges and weeds (`coralShape.js`, `reefPlan.js`)                                                                                                                                                         | Test: everything that grows is rooted in stone, over several seeds                                                                                                                       |
| 3   | Draw it behind the switch, with the far rocks (done: switch `rock3d` in `host.options`; the fish are behind the rock until step 4)                                                                                 | Golden hashes unchanged (switch off). With the switch on it draws in the built app on both CI runners. Memory, frame time and **time to first frame** measured                           |
| 4   | Fish go round the rock and through the openings (done, the stone measured as the gate asks)                                                                                                                        | Unit tests: a fish is inside stone for under 2% of its time over many seeds; every flake is still eaten before the sand                                                                  |
| 5   | Crab in front (the crab is done, DEC-150), the third pile for very wide screens, clicks and eggs near the rock                                                                                                     | Pictures at 3:2, 16:9, 21:9 and 32:9                                                                                                                                                     |
| 6   | Switch on (done, DEC-150). Remove the switch, the flat rocks, corals and weeds, `gen-reef-art.mjs`, `art-gen/`, `decor.json` and the flat far reef (`art/far-*.svg`, `view/backdrop.js`, `tests/backdrop.test.js`) | **The owner has watched it and says yes.** Golden graph hash and baseline pictures re-recorded on purpose; `npm run measure:switch` within the limits; docs and a `W-n` item for the Mac |

## Risks

- **Startup time.** The rock is built before the first picture. If step 3 shows it is felt, build it with a coarser grid or in pieces after the first frame.
- **Feeding.** A fish that goes round stone can be late for a flake. "Every flake is eaten before the sand" is the gate of step 4.
- **The golden state hash may move** at step 6, as fish are in other places. Compare with `GOLDEN_DUMP` and explain it before re-recording.
- **Memory on the Mac** (limit 375 MB) is not measured.
- **Battery.** The graphics load rose by about a fifth on this PC; a weaker built-in graphics card is not measured.
- **Fish in the stone.** A fish can still clip a ridge. The first prototype showed about 1% of fish-time; its rock had another shape, so step 4 measures it again.
- **The planned water ripple** (`DESIGN.md` 5) is a filter over `water`; a filtered picture may have no depth buffer. The same risk as with the 3D fish, and bigger now.
