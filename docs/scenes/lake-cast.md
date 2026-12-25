# Lake: the cast sheet of the animals

The animals of the lake's step 4a (the shore) and, from the dragonflies on, of step 4b (the air), with an id to name each one by ("make H1 smaller", "drop E2's antlers") and the place to change it. Each is a real 3D mesh, a skeleton of joints posed on every frame, so it can face and move in any direction. The picture was rendered on 2026-12-24 from the code (`scenes/lake/animal3d/`), on a plain background, with the sizes of a lake at 1920 x 1080.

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
| F1 | Blue darner (dragonfly) | 8.6 cm long, wings 10 cm | green thorax with dark stripes, big blue-green eyes that meet, blue tail with dark bands, four clear wings with a dark edge and a dark mark near each tip | `animal3d/dragonfly.js` (`dragonflyShape('blue')` the body, `dragonflyWingShape('blue')` the wings, `dragonflyParts`): thorax, head with two eyes, a tail of three joints, six legs held forward; four wings, each in three copies | `dragonfliesAt` (`game/animals.js`): one to three over a bank's reeds; hovers, darts from spot to spot, dips its tail in the water, perches on a reed top with the wings flat, then flies off; summer days without rain or strong wind (`DESIGN.md`) |
| F2 | Red skimmer (dragonfly) | 6.5 cm long, wings 7.5 cm | red-brown thorax, brown eyes, red tail with dark bands, amber at the root of the wings | `dragonflyShape('red')`, `dragonflyWingShape('red')` | as F1 |

## Views, and what each can do

Every animal turns to any heading (the picture shows side, three quarters, front, back and from above) and the shader lights it from the sun's side, so a turn changes its shading as well as its outline.

| Id | Moves |
| --- | --- |
| H1 | stands (hunch low to high); wades with a high lifting step (legs of three bones, the feet planted); strikes (the S-neck shoots forward); flies with a wing beat in any direction, legs trailing straight back with the feet going on in the line of the leg, banking and pitching; lands with the wings spread and the legs reaching forward and down, the feet spread, then folds them |
| E1, E2 | walks in the lateral sequence (hind far, fore far, hind near, fore near), each foot planted on the ground while the body goes by (two-bone legs with a foot placed in the world); stops and lifts the head, ears turning, tail up; lowers the head to the water (the fore legs splay, one forward and one back, the neck bends in an arc and stretches a few centimetres, so the muzzle touches the water); the body sinks, rocks and nods as it walks |
| D1, D2 | swims, the feet working under the water; turns about with a bank; tips head under the water with the tail up; walks on land (a waddle); flies (wings beat, feet tucked back) |
| D3 | swims and dabbles like the adults, in a smaller body with a short neck |
| F1, F2 | beats the four wings, the hind pair a little after the fore pair (a wing goes up and down about 40 degrees, twisting a little); hovers (nose up, the tail a little down); darts with the nose down; banks to either side; sways its tail; turns its head; perches with the wings flat out to the sides and a little forward, legs forward; hovers low with the tail curled down to dip it in the water |

## The dragonfly

![The dragonfly: views, a wing beat, flight, perched and over the water](lake-cast-dragonfly.jpg)

It is made of two meshes that are posed together (`dragonflyParts`): the body, solid, and the four wings, drawn with half of their opacity and without hiding what is behind (`glass` in `createAnimal3D`). The wings really beat about thirty times a second, which a picture of 15 a second cannot show (a wing would jump from one place to another), so each wing has three copies a little apart in the beat that show as a fan when the insect flies fast (`blur`: 0 draws each wing once, 1 draws the fan); a slow or resting insect shows one wing. `settle` lays the wings flat for perching, `curl` bends the tail down, `lift` is the height of the thorax above the ground, and `pitch`, `bank` and `heading` turn the whole insect about its middle. One insect costs about the same to pose as a duck (1,500 vertices of wings, 1,100 of body).

## Sizes

All of them are small in the picture of the lake, as they would be: a design unit of the lake's picture is about 0.44 cm of the animal (`CM` in `game/animals.js`), multiplied by `SIZE` (heron 1.08, deer 1, hen and drake 1.35, duckling 1.7: a little more for the ducks so they can be seen; dragonflies 4, so that a darner is about 15 units long, a skimmer 11, and a reed 30 to 50: a dragonfly is a little less than half as tall as a reed and a third as long as a duck) and by the distance of the place, so an animal is smaller the farther up the lake it stands.

## Where it is drawn

`animalView.js` keeps one body of each kind (a pool for the ducks) in `layers.litter`, lights it with the lake's time of day (`animal3d/light.js`) and gives it a reflection of its own (the lake's mirror does not carry that layer): the mesh turned upside down about the waterline, pale, and cut at it.
