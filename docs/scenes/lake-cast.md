# Lake: the cast sheet of the animals

The animals of the lake's step 4a (the shore) and, from the dragonflies on, of step 4b (the air: dragonflies, butterflies), with an id to name each one by ("make H1 smaller", "drop E2's antlers") and the place to change it. Each is a real 3D mesh, a skeleton of joints posed on every frame, so it can face and move in any direction. The picture was rendered on 2026-12-24 from the code (`scenes/lake/animal3d/`), on a plain background, with the sizes of a lake at 1920 x 1080.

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
| B1 | Monarch (butterfly) | 9 cm across with the wings open, body 2.5 cm | orange wings with black veins and a black edge dotted with white, a paler orange lower face, a black body dotted with white, long thin antennae with a club | `animal3d/butterfly.js` (`butterflyShape('monarch')`, `butterflyPose`): one mesh, thorax, head, two antennae, abdomen of two joints, six legs, a proboscis, four wings painted on their vertices | `butterfliesAt` (`game/animals.js`): one to three over a bank's flowers; flutters from place to place, glides, lands on an open flower to sip (wings half open, proboscis down) or on a tall grass to rest (wings shut) or bask (wings spread), then flutters off; sunny days from spring to the middle of summer, no rain or strong wind (`DESIGN.md`) |
| B2 | Sulphur (butterfly) | 5.5 cm across | lemon yellow wings with a thin black edge on the fore wings and an orange spot on the hind wings, a pale yellow-green lower face with a silver spot, a yellow-brown body | `butterflyShape('sulphur')` (the same mesh, 0.62 of the size and its own paint) | as B1 |

## Views, and what each can do

Every animal turns to any heading (the picture shows side, three quarters, front, back and from above) and the shader lights it from the sun's side, so a turn changes its shading as well as its outline.

| Id | Moves |
| --- | --- |
| H1 | stands (hunch low to high); wades with a high lifting step (legs of three bones, the feet planted); strikes (the S-neck shoots forward); flies with a wing beat in any direction, legs trailing straight back with the feet going on in the line of the leg, banking and pitching; lands with the wings spread and the legs reaching forward and down, the feet spread, then folds them |
| E1, E2 | walks in the lateral sequence (hind far, fore far, hind near, fore near), each foot planted on the ground while the body goes by (two-bone legs with a foot placed in the world); stops and lifts the head, ears turning, tail up; lowers the head to the water (the fore legs splay, one forward and one back, the neck bends in an arc and stretches a few centimetres, so the muzzle touches the water); the body sinks, rocks and nods as it walks |
| D1, D2 | swims, the feet working under the water; turns about with a bank; tips head under the water with the tail up; walks on land (a waddle); flies (wings beat, feet tucked back) |
| D3 | swims and dabbles like the adults, in a smaller body with a short neck |
| B1, B2 | beats the four wings about four times a second, drawn one by one (slow enough for 15 pictures a second): the wings go from about 30 degrees below the body to 65 degrees above it, the hind pair a little late, twisting and sweeping as they go; glides with the wings still in a V; banks and climbs; shuts the wings up over the back to rest (the lower face shows); opens and closes them slowly while it sips, the proboscis down to the flower; spreads them to bask; the abdomen sways and bobs with the beat, the head turns |
| F1, F2 | beats the four wings, the hind pair a little after the fore pair (a wing goes up and down about 40 degrees, twisting a little); hovers (nose up, the tail a little down); darts with the nose down; banks to either side; sways its tail; turns its head; perches with the wings flat out to the sides and a little forward, legs forward; hovers low with the tail curled down to dip it in the water |

## The dragonfly

![The dragonfly: views, a wing beat, flight, perched and over the water](lake-cast-dragonfly.jpg)

It is made of two meshes that are posed together (`dragonflyParts`): the body, solid, and the four wings, drawn with half of their opacity and without hiding what is behind (`glass` in `createAnimal3D`). The wings really beat about thirty times a second, which a picture of 15 a second cannot show (a wing would jump from one place to another), so each wing has three copies a little apart in the beat that show as a fan when the insect flies fast (`blur`: 0 draws each wing once, 1 draws the fan); a slow or resting insect shows one wing. `settle` lays the wings flat for perching, `curl` bends the tail down, `lift` is the height of the thorax above the ground, and `pitch`, `bank` and `heading` turn the whole insect about its middle. One insect costs about the same to pose as a duck (1,500 vertices of wings, 1,100 of body).

## The butterfly

![The butterflies: views, a wing beat, flight, resting and feeding on a flower](lake-cast-butterfly.jpg)

One mesh and one skin (`butterflyShape`, `butterflyPose`): the body and four wings, each wing a flat plate along its length whose outline is a table (a broad fore wing swept forward with a drawn-out tip, a rounder hind wing behind it) and whose colours are painted on its vertices, a pattern for the upper face and another for the lower (a butterfly at rest shows the lower). The wings are solid, not see-through like a dragonfly's, and thin light shines through them: `soft` in `createAnimal3D` wraps the light so that a face turned from the sun is dull and not dark. A butterfly beats about four times a second, slowly enough for 15 pictures a second to show each beat, so there is no fan of copies. `stroke` is how deep the beat is (0 holds the wings still in a V, a glide), `mean` how high the wings are held, `fold` shuts them up over the back, `feed` puts the proboscis out and the head down, `curl` bends the abdomen, `lift` is the height of the thorax above the ground. Each butterfly costs 4,200 vertices skinned on every frame (about as much as a heron); at most three are meant to be on the screen.

## Sizes

All of them are small in the picture of the lake, as they would be: a design unit of the lake's picture is about 0.44 cm of the animal (`CM` in `game/animals.js`), multiplied by `SIZE` (heron 1.08, deer 1, hen and drake 1.35, duckling 1.7: a little more for the ducks so they can be seen; dragonflies 4, so that a darner is about 15 units long, a skimmer 11, and a reed 30 to 50: a dragonfly is a little less than half as tall as a reed and a third as long as a duck; butterflies 4, so that a monarch is about 16 units across and a sulphur 10, a flower head 5) and by the distance of the place, so an animal is smaller the farther up the lake it stands.

## Where it is drawn

`animalView.js` keeps one body of each kind (a pool for the ducks) in `layers.litter`, lights it with the lake's time of day (`animal3d/light.js`) and gives it a reflection of its own (the lake's mirror does not carry that layer): the mesh turned upside down about the waterline, pale, and cut at it.
