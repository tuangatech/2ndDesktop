# 3D fish for the tank

Working notes; `docs/` and the DEC log win where they differ. Approved by the owner on 2026-12-13 and written down as DEC-121, with one addition of theirs: a small stingray.

## Goal

The three fish of the tank look solid and swim like fish: the tail beats side to side, a turn is an arc through the depth of the tank, and the light changes as they turn. A small stingray glides over the sand. The game does not change: food, meals, growth, eggs, the saved record (schema 1) and the tray stay as they are.

## What the prototype showed

Branch `fish3d-prototype`, folder `prototypes/fish3d/` (run `npx vite --config prototypes/fish3d/vite.config.js`). The branch is not merged. One clownfish beside today's, on this Windows PC, one run each:

| Electron, 1600 x 900, 30 fps cap | Memory       |
| -------------------------------- | ------------ |
| No fish                          | 204 MB       |
| 3 / 12 fish of today             | 219 / 220 MB |
| 3 / 12 3D fish                   | 211 / 206 MB |
| 12 3D fish with smoothed edges   | 255 MB       |

CPU was about the same in every case. It works in PixiJS 8.23: the screen already has a depth buffer, the fish is one mesh of 1,985 points, and it needs no picture files.

## Decided (DEC-121)

1. A v0.3.x update of its own.
2. All three species are switched on together.
3. No edge smoothing (about 49 MB); looked at again when the owner watches the fish.
4. The fish are brighter than the reef, less glossy than the prototype.
5. Light on the sand and haze come after the switch, as a step of their own.

## How it fits the code

- **One fish, two drawings.** `view/Fish.js` keeps what a fish wants (wander, chase food, follow or flee the pointer, drowsy, growth). The drawing moves behind it: today's rope layers, or a 3D body.
- **The same wishes, a new way of moving.** A 3D fish turns towards the wanted velocity (heading, turning weight) and turns through the depth of the tank; it may still rise and sink with its fins, so that a flake straight below is not missed. `pos`, `vel` and `pitch` stay as seen on screen, so the scene and its tests keep working.
- **A switch, off until step 6** (`visual.fish.threeD`; `DESKTOP2_SCENE_OPTIONS='{"threeD":true}'` turns it on for a run), so `main` stays releasable.
- New files in `scenes/fishtank/view/fish3d/`: the shapes (pure), the shaders, the bodies, the movement (pure).

## Steps

One pull request each, under about 400 changed lines where possible, with `npm run verify`, a review and green CI on both runners.

| #   | Step                                                                        | Gate                                                                                                                                                                                  |
| --- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | DEC-121, this plan, notes in `DESIGN.md` and `art-style.md`                 | Docs only                                                                                                                                                                             |
| 1   | Split `Fish.js` into behaviour and drawing, no visible change               | Golden hashes and baseline pictures unchanged                                                                                                                                         |
| 2a  | The fish shape from a profile, clownfish first, with unit tests             | Sound mesh: finite numbers, normals point outward                                                                                                                                     |
| 2b  | Shader and 3D body behind the switch: fade-in, stage colours, swell, wiggle | Hashes unchanged (switch off). With the switch on it draws in the built app, with its Content-Security-Policy, on both CI runners                                                     |
| 3   | Movement by heading; the mouth and the click area follow it                 | Unit tests over many seeds; every flake is eaten before the sand with the switch on                                                                                                   |
| 4   | Blue tang shape and skin                                                    | Sound mesh; draws with the switch on                                                                                                                                                  |
| 5   | Angelfish shape and skin, tinted by stage as today                          | The three stages differ; draws with the switch on                                                                                                                                     |
| 5b  | The stingray: shape, skin, its walk over the sand, a click                  | Pure movement tests; never leaves the tank; hashes unchanged (switch off)                                                                                                             |
| 6   | Switch on. Remove the switch, the fish SVGs and `art-gen/fish.mjs`          | **The owner has watched the fish and says yes.** Golden graph hash and pictures re-recorded on purpose; `npm run measure:switch` within the limits; docs and a `W-n` item for the Mac |
| 7   | Light on the sand and haze                                                  | Memory and frame time measured again                                                                                                                                                  |

The owner was away while this was built, so steps 1 to 5b merge with the switch off and nothing a player sees changes; the owner's look, planned at steps 3 to 5, happens before step 6 is merged.

## Risks

- **Feeding.** A fish that turns in an arc can miss a flake that a sliding fish reaches. The rule "every flake is eaten before the sand" (DEC-120) is the gate of step 3; while chasing, a fish turns more sharply.
- **The golden state hash may move** at step 6: a dropped flake goes to the nearest fish, and fish will be in other places. Compare with `GOLDEN_DUMP` and explain it before re-recording.
- **The planned water ripple** (`DESIGN.md` 5, not built) is a filter over everything in `water`. A filtered picture may not have a depth buffer, which 3D fish need. Check this before building the ripple.
- **The Mac** is covered by the CI runner for the shader; a look on a real Mac is asked before step 6.
- **Battery.** Memory is fine; the work per pixel on a graphics card built into the processor is not measured.
- **The angelfish** has long thin fins and tinted stages; it is the hardest shape. If it does not look right, the switch stays off.
- **PixiJS upgrades:** the shaders use the names PixiJS gives its matrices. The mesh tests do not catch that; the end-to-end test with the switch on does.
