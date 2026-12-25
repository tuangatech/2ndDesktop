# Lake: the cast sheet of the animals of the shore

The animals of the lake's step 4a, with an id to name each one by ("make H1 smaller", "drop E2's antlers") and the place to change it. Each is a real 3D mesh, a skeleton of joints posed on every frame, so it can face and move in any direction. The picture was rendered on 2026-12-24 from the code (`scenes/lake/animal3d/`), on a plain background, with the sizes of a lake at 1920 x 1080.

![Heron, deer and ducks: five views each, and how they walk, fly and swim](lake-cast.jpg)

Paths below are under `scenes/lake/`. The kit does not import the farm house's (`scenes/farmhouse/animal3d/`); it uses only `shared/three-d/` (the tube builder), `shared/math.js` and `shared/colour.js`, and has its own transforms (`animal3d/math3.js`: 3 x 4 matrices, a two-bone leg) and a CPU skin of two joints to a vertex (`animal3d/skin3.js`).

## The animals

| Id | Who | Real size | Look | Shape and pose | Rules (where, when, how it moves) |
| --- | --- | --- | --- | --- | --- |
| H1 | Grey heron | 115 cm, wings 165 cm | grey-blue back, white neck with black streaks, black plume, yellow bill, yellow-olive legs | `animal3d/heron.js` (`heronShape`, `heronPose`): body, a neck of six joints that bends into a smooth S, head, two legs of three bones, two wings (folded and spread) | `game/animals.js` `heronAt`: flies in from far and high, flares and lands in the shallows, waits, wades, strikes twice, crouches and flies off |
| E1 | Doe | 95 cm at the shoulder | tawny in summer, grey-brown in winter, pale belly, white tail flag, black hooves | `animal3d/deer.js` (`deerShape(winter, false)`, `deerPose`): body, neck of three, head, ears, tail, four legs of two bones | `game/animals.js` `deerAt`: stands alert, walks down the bank in stages, drinks, walks back |
| E2 | Buck | as the doe | E1 with antlers | `deerShape(winter, true)` | as E1; in the colder part of the year, about one visit in three is a buck |
| D1 | Drake (mallard) | 55 cm | green head, white collar, chestnut breast, grey flanks, blue speculum, yellow bill, orange feet | `animal3d/duck.js` (`duckShape('drake')`, `duckPose`) | `game/animals.js` `ducksAt`: swims a lazy figure of eight, dabbles every half minute |
| D2 | Hen (mallard) | 50 cm | brown, speckled, orange bill | `duckShape('hen')` | as D1; leads the file |
| D3 | Duckling | 12 cm | yellow, brown cap | `duckShape('duckling')` | follows the adults in file, mid-May to the end of July |

## Views, and what each can do

Every animal turns to any heading (the picture shows side, three quarters, front, back and from above) and the shader lights it from the sun's side, so a turn changes its shading as well as its outline.

| Id | Moves |
| --- | --- |
| H1 | stands (hunch low to high); wades with a high lifting step (legs of three bones, the feet planted); strikes (the S-neck shoots forward); flies with a wing beat in any direction, legs trailing straight back with the feet going on in the line of the leg, banking and pitching; lands with the wings spread and the legs reaching forward and down, the feet spread, then folds them |
| E1, E2 | walks in the lateral sequence (hind far, fore far, hind near, fore near), each foot planted on the ground while the body goes by (two-bone legs with a foot placed in the world); stops and lifts the head, ears turning, tail up; lowers the head to the water (the fore legs splay, one forward and one back, the neck bends in an arc and stretches a few centimetres, so the muzzle touches the water); the body sinks, rocks and nods as it walks |
| D1, D2 | swims, the feet working under the water; turns about with a bank; tips head under the water with the tail up; walks on land (a waddle); flies (wings beat, feet tucked back) |
| D3 | swims and dabbles like the adults, in a smaller body with a short neck |

## Sizes

All of them are small in the picture of the lake, as they would be: a design unit of the lake's picture is about 0.44 cm of the animal (`CM` in `game/animals.js`), multiplied by `SIZE` (heron 1.08, deer 1, hen and drake 1.35, duckling 1.7: a little more for the ducks so they can be seen) and by the distance of the place, so an animal is smaller the farther up the lake it stands.

## Where it is drawn

`animalView.js` keeps one body of each kind (a pool for the ducks) in `layers.litter`, lights it with the lake's time of day (`animal3d/light.js`) and gives it a reflection of its own (the lake's mirror does not carry that layer): the mesh turned upside down about the waterline, pale, and cut at it.
