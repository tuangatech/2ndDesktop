# Fish tank: the cast sheet

Everything that is seen in the tank, with an id to name it by ("make C6 smaller", "drop W3") and the place to change it. The picture is of the tank with the 3D rock (the default) on 2026-12-19, at 1600 x 900. The shape of the rocks and what grows on them are in `view/reef3d/`.

![The tank with an id on everything](pictures/fishtank-cast.jpg)

Paths below are under `scenes/fishtank/`.

## Creatures

| Id  | Who               | Look                                  | Shape                                 | Colours                                            | Size and behaviour              |
| --- | ----------------- | ------------------------------------- | ------------------------------------- | -------------------------------------------------- | ------------------------------- |
| F1  | Clownfish         | orange, three white bands edged black | `view/fish3d/profiles.js` `clownfish` | `view/fish3d/skins.js` `clownfish`                 | `data/species.json` `clownfish` |
| F2  | Blue tang         | blue, black marking, yellow tail      | `profiles.js` `bluetang`              | `skins.js` `bluetang`                              | `species.json` `bluetang`       |
| F3  | Angelfish         | tall fins, two streamers; gold        | `profiles.js` `angelfish`             | `skins.js` `angelfish`, palettes in `species.json` | `species.json` `angelfish`      |
| A1  | Stingray          | sandy, blue spots                     | `view/fish3d/rayShape.js`             | `view/Stingray.js`                                 | `view/visualConfig.js` `ray`    |
| A2  | Crab (one or two) | red-orange shell, eight legs          | `view/fish3d/crabShape.js`            | `view/fish3d/crabShader.js`                        | `visualConfig.js` `crab`        |

How fish swim: `view/Fish.js` and `view/fish3d/heading.js`; numbers in `visualConfig.js` `fish` and, for each species, `species.json`.

## Rocks, sand and water

| Id      | What                   | Look                                                     | Where                                                                                       |
| ------- | ---------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| R1      | Big rock               | two openings: an arch at the sand, a window in the tower | `view/reef3d/reefPlan.js` `MAIN_LIMBS`                                                      |
| R2      | Small rock             | a solid pile; wide screens only (16:10 and wider)        | `reefPlan.js` `SIDE_LIMBS`                                                                  |
| (stone) | Surface of R1 and R2   | ridges, pits, pores; tan with olive and rust patches     | shape and colours in `view/reef3d/rockShape.js`, grain and pores in `view/reef3d/Reef3D.js` |
| R3      | Far rocks              | gray, out of focus, two distances                        | `view/reef3d/farRocks.js` `LAYERS`                                                          |
| R4      | Sand                   | pale, with a net of light on it                          | `view/TankScene.js` (colours), `view/textures.js` (grain), `visualConfig.js` `sand`         |
| (water) | Water and light shafts | light at the top, deep blue below                        | `TankScene.js` `gradients`, `view/Light.js`, `visualConfig.js` `light`                      |

## Corals, sponges and weeds

One line each in `MAIN_GROWTH` (R1) and `SIDE_GROWTH` (R2) of `view/reef3d/reefPlan.js`, marked with the id. A line says: the kind, the colour, where along the rock, how high, how big (and, from step 4, whether fish swim round it). Colours are in `COLOURS` in the same file; the shape of each kind is a function in `view/reef3d/coralShape.js`.

| Id             | Kind (`coralShape.js`)                                                              | Colour name and look         | Rock                                    |
| -------------- | ----------------------------------------------------------------------------------- | ---------------------------- | --------------------------------------- |
| C1             | branching coral (`branching`)                                                       | `cream`: pale green-white    | R1                                      |
| C2             | cup coral (`ruffle`)                                                                | `sky`: blue with a pink rim  | R1                                      |
| C3             | brain coral (`brain`)                                                               | `brain`: tan                 | R1                                      |
| C4             | branching coral                                                                     | `green`: dull dark green     | R1                                      |
| C5             | branching coral                                                                     | `violet`: lilac              | R1                                      |
| C6             | branching coral, the largest                                                        | `blue`: deep blue, pale tips | R1                                      |
| C7             | brain coral                                                                         | `brain`: tan                 | R1                                      |
| C8             | cup coral                                                                           | `pink`: red-pink, white rim  | R1                                      |
| C9             | cup coral                                                                           | `pink`                       | R2                                      |
| C10            | branching coral                                                                     | `blue`                       | R2                                      |
| C11            | brain coral                                                                         | `brain`                      | R2                                      |
| S1, S2, S3, S4 | sponge, a cluster of open tubes (`tubes`)                                           | `orange`                     | S4 on R2, the rest on R1                |
| W1             | leafy weed (`plant`)                                                                | `rose`: dusty pink           | R1                                      |
| W2             | leafy weed                                                                          | `amber`: brown               | R1                                      |
| W3             | leafy weed                                                                          | `frost`: gray-white          | R1                                      |
| W4             | leafy weed                                                                          | `grass`: olive               | R1                                      |
| W5             | leafy weed; not drawn: there is no stone where its line puts it, so it has no label | `red`: dull brown-red        | R1                                      |
| W8             | leafy weed                                                                          | `grass`: olive               | R2                                      |
| W9, W10        | kelp on the sand (`kelpStand`): a holdfast, two stalks, blades with floats          | `giant`: dull olive          | left and right foot of R1 (`MAIN_SAND`) |

Rules the owner set (2026-12-13): few weeds, dull colours, every weed fixed in the stone, except the two kelps on the sand (W9 and W10, owner, 2026-12-19; the two long waving weeds W6 and W7 were taken out the same day); two openings in all. Tests hold all of these (`tests/reef3d.test.js`).

## Small things

| Id     | What                                 | Where                                                                        |
| ------ | ------------------------------------ | ---------------------------------------------------------------------------- |
| B1     | Bubble chains, from two places on R1 | `visualConfig.js` `bubbles`; the places in `Reef3D.js` `setLayout` (`vents`) |
| (food) | Flakes                               | `view/Food.js`, `visualConfig.js` `food`, `art/flake.svg`                    |

## The flat scenery

With the 3D rock switched off (`{"rock3d":false}`, for tests and comparison) the rocks, corals and weeds are flat pictures: `art/*.svg`, made by `art/gen-reef-art.mjs`, listed in `data/decor.json`, with the far reef in `art/far-*.svg`. The last step of `implementation-plan/fishtank-3d-rock.md` removes them, and this section with them.
