# Shop street: first concept (art only)

Status: a concept picture, not a scene. There is no `scene.json` yet, so the host does not list it, the contract test does not run it and nothing is saved. The owner asked on 2026-11-28 for "a shopping retail street", and for the first step to draw the street the way the farm house is drawn.

The picture: `street-autumn.svg` and `street-autumn-preview.png` (1600 x 900) in this folder. Remake them with `npm run street:preview` (`scripts/street-preview.mjs`).

## What is in it

One afternoon in October, a low warm sun from the upper left, seen straight on (a flat elevation, like the farm house). The design space is 2400 x 1300; a later scene fits it to the screen width. Revised on 2026-11-28 after the owner's first looks: one lane of road, a deeper sidewalk, three trees, the people kept clear of trees and lamps, a modern floor above each shop, and then a lower, closer view: taller buildings, a narrower road, a bigger car and bigger things at the curb, and only three lamps.

- **Five shops, two floors each, left to right.** The shop fronts have glass to the floor, signs and awnings; the floor above (250 to 262 units tall) is modern in every shop: a flat roof with a thin cap, clean cladding, a slim fascia over the shop front, and big windows in thin dark frames with a lit room behind the glass.
  1. Fashion boutique "MAISON ROSE": a warm grey panel wall with a three-pane ribbon window and a copper fascia; below, a window with dress forms and a clothes rail, and a dark brown awning over the door.
  2. Cafe "LUMA CAFE": vertical timber slats with two square windows; below, a green and cream striped awning, a warm inside with a counter and pendant lamps, **two bistro tables** with two chairs each on the sidewalk, and a menu board.
  3. Fashion boutique "OAK & IVY": smooth white render with a sun screen of navy louvres over a wide window; below, a navy shop front with two big panes either side of the door, two goose-neck lamps over a gold sign, wicker pots of purple mums.
  4. Decor store "HEARTH": sage panels with a big two-pane window and a glass balustrade; below, a teal shop front with an ochre awning, a window with shelves, pictures and an armchair, and pumpkins at the door.
  5. Restaurant "BISTRO NORA": dark charcoal panels with a warm lit ribbon window behind a glass balustrade; below, a burgundy awning, a dark warm inside with candles and diners, and a menu board.
- **Depth of the sidewalk.** It is 230 units deep. From the shops to the curb: the cafe tables, pots and menu boards by the walls (feet at y 884 to 920); the two walking lanes (y 944 and 986); then the planting line (y 1056 to 1064) where the lamps and the tree pits stand, with a bench, a litter bin and a bicycle rack beside them. Things further down the picture are nearer the viewer and are drawn over what is above: **people are drawn before the lamps and the trunks, so they walk behind them and never into one** (`tests/art.test.js` keeps both lanes clear of the planting line).
- **Street:** a curb and a **narrow one-way road of a single lane** (190 units), arrows pointing right, with a big dark blue car driving right (it is nearest the viewer). **Three** street lamps carry autumn banners (one has the one-way sign), and **three** street trees in gold, red and orange, with fallen leaves.
- **People on the sidewalk:** walking left to right, a young couple holding hands, and an old woman with a Golden Retriever on a leash; walking right to left, young parents, the father pushing a stroller with a baby. The people, the lamps, the bench, the bin and the bike rack are drawn bigger than the shop fronts (a factor of 1.2), and the car much bigger (1.7), because they are nearer the viewer in a low, close view.

The shop names are made up and drawn with a small stroke alphabet (`art/lettering.js`), so no font is loaded.

## How it is drawn (the farm house's way)

Pure modules in `scenes/shopstreet/art/` return lists of plain drawing operations (`rect`, `ellipse`, `path`, `glow`, `clip`; the same format as `scenes/farmhouse/art/draw.js`). A seed (and no clock) goes in, so the picture is the same every time (`tests/art.test.js`). `streetLayers()` gives the layers back to front: sky, hills, shops, sidewalk, road, fallen leaves, the cafe tables and pots, people, the bench, bin and bike rack, lamps, tree trunks, the car, tree crowns, falling leaves.

| File | What it draws |
| --- | --- |
| `layout.js` | the design size, the horizontal lines, the five shops, where lamps and trees stand, the walking lanes and the planting line |
| `art/shops.js` | the five facades (modern floor above, shop front below), what is behind their glass, signs and awnings |
| `art/furniture.js` | trees, lamps, bistro tables and chairs, pots, pumpkins, bench, bin, bike rack, the car, leaves |
| `art/people.js` | a walker, a dog, a stroller, and the three groups; a walker is built from a stride phase |
| `art/street.js` | sky, hills, sidewalk, road, and the layers in order |
| `art/lettering.js` | the sign letters |
| `art/toSvg.js` | operations to SVG, for the preview only |

The scene will paint each layer once to a texture, as the farm house does; the painter (`scenes/farmhouse/art/draw.js` and `raster.js`) is not copied yet because there is no scene to use it.

## Not done, on purpose

- No scene: no `scene.json`, `index.js`, record, menu or options. The contract is v0 until a third scene exists (`docs/platform/01`, section 8), and a scene is not built before the owner decides its version.
- No movement. People are drawn in one pose. The walkers are built from a stride phase and a direction, the car faces right, and the layers are separate, so walking, driving, falling leaves and the time of day can come later.
- The banh mi store, the third outdoor table and the shop list beyond five are for the next steps.
- All art is original, drawn here; nothing is traced from the three reference photographs, which were used for composition only.
