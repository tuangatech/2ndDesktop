# Scene: Shop street (`shopstreet`)

Status: **design draft (W-93, second round 2026-11-29), nothing built.** The concept picture is PR 114, open when this was written (`README.md` in this folder: one October afternoon, five shops, drawn as lists of operations by pure modules). This document is what comes after it: the scene. **Version: v0.4** (the owner, 2026-11-28; the Windows session updates the roadmap, `platform/03`, and writes the DEC line; v0.3 is the public preview, unsigned, with live weather, DEC-87). A feature is not built before its version starts.

Naming: this is **scene 3 of the app**, a bundled scene (after the tank and the farm house). It is not "the third scene" of `platform/03` P6 and `00-2nddesktop-specs.md`, the small scene that proves contract v1 through Developer mode. The two are different things and the contract stays v0 until that one exists.

**It depends on `host.world`** (`platform/01` section 10.2, proposed 2026-11-29, built in v0.3): the season, the weather and the time of day come from the host as one snapshot, the same as for the farm house, and the Settings "Try it" and the dev kit preview them for every scene. The shop street does not start its `index.js` before the farm house is refitted to that module (section 11).

## 1. Summary and vibe

A one-way street of eight two-floor shops seen from the sidewalk, in front of low hills: boutiques, a cafe with outdoor tables, a bakery, a decor shop, a banh mi store, a restaurant and an ice cream shop. Lamps and trees stand along the kerb, cars pass slowly left to right on one lane, and people walk on the sidewalk **in both directions, as they like**. Eight of them are a **cast** who live in the street, each with favourite shops: they open a shop door, go in, buy something, come out with a coffee, a baguette or a bag and walk on. Five more are **passers-by** with no name. **The camera pans along the street**: about four shops are in view, the view rests for a few minutes, glides to the next shops, and later comes back the same way.

It shows the real day like the farm house: the season of today's date, the weather where the player lives, and the time of day. Trees and the cafe's outdoor things follow the season, the people dress for the weather, the windows and lamps light at dusk and the shops close at night.

**Tone:** warm, busy but quiet, like a good street seen from a bench. Nothing needs the player and nothing can go wrong.

**Not in the scene:** no shopping as a game, no money, no sound, no click targets in desktop mode. People have a short name for the document (H1 to H8) and none on screen.

## 2. The player's experience

- **First minute:** a street of four shops in the light of the real moment; a car goes by; people are already out (section 4.3).
- **A normal hour:** the camera rests on a view for about four minutes, then glides for 25 seconds to the next. In the view, the old woman and her dog stop at the bakery, the dog sits at the door, she goes in, the door closes, and comes out with a paper bag; a man leaves the banh mi store eating on the way; a boy rolls past on a skateboard.
- **Over the year:** the trees go from bare to green to red, the cafe puts out summer tables or fewer winter ones, people wear shorts or coats, umbrellas come out in rain, snow lies on the awnings.
- **Over the day:** morning bakery, lunchtime banh mi, schoolchildren after school, a quiet street at night with lit windows and lamps.
- **After a gap** (Win+D, the end of a meeting): everything is where the clock says (R1); nobody is half-way through a door.
- **A wide or a narrow screen:** the view is fixed by height, the width follows the screen (4.2).

## 3. Interaction

- **Desktop mode: none.** The tray has the scene's status line and the usual items; every preference is in the Settings window (DEC-89). The scene has no one-shot action in v1.
- **Settings, from `scene.json` `options`** (the structure of `platform/01` section 11.2; the host draws them under "This scene"):

  | Id | Type | Values | Default |
  | --- | --- | --- | --- |
  | `camera` | choice | Moves along the street, Stays on the middle view | moves |
  | `people` | choice | Few, Some, Many (how often the cast and the passers-by are out, R7) | Some |

  The **Try it** group is the host's (`host.world.preview`: season, weather, place; the time of day is the dev kit's clock). The scene adds no preview code of its own for these.
- **Window mode:** the same picture in a window, any shape. No clicks in v1.
- **Reduced motion** (`host.settings.reducedMotion`): the camera does not move; people and cars keep walking and driving at the host's lower frame cap.

## 4. Rules and state

There is **no record and no saved state**: everything is the clock (`host.clock`, UTC epoch, never `Date`), the seed (`host.seed`), the world snapshot (`host.world`) and the options.

### 4.1 Rules of the scene

"Owner" means decided; "proposal" means the owner can still change it (section 12).

| Id | Rule | Status |
| --- | --- | --- |
| R1 | **Everything is a function of the clock, the seed and the world snapshot**: the camera, every walker and car, every door, every item and outfit. No timers, no state that grows. After a gap the scene is right at once; a test can pin any moment. | Owner |
| R2 | **Camera:** three stops (the left end, the middle, the right end), visited 1, 2, 3, 2, 1, ... **Dwell 245 s, glide 25 s** (ease in and out): a round trip is 4 x 270 = **1080 s**, which divides a day exactly (80 rounds). The phase is the UTC epoch time plus a seeded offset, not the time since local midnight (a change of daylight-saving time would move that by an hour and snap the camera). | Owner (the clock), proposal (the numbers) |
| R3 | **Stops** are the fractions 0, 1/2 and 1 of the camera's travel (street width minus view width), so they are right on any screen; with a travel of zero the camera does not move. | Proposal |
| R4 | **View:** 1100 of the 1300 design units of height (units 200 to 1300, the bottom is the road); the width follows the screen; the scale is screen height / 1100. | Owner |
| R5 | **Parallax:** sky and hills move at 0.3 of the camera, the street at 1. | Owner |
| R6 | **Who:** the **cast** H1 to H8 (4.5) and the **passers-by** P1 to P5. Every one is an entry in one table, with a look, a pace, habits and (for the cast) favourite shops. Passers-by have no habits: any hour, any shop now and then. | Owner (the eight, the five), proposal (the details) |
| R7 | **Outings:** time is cut into windows of 150 s. For each person and window a seeded hash decides whether they are out (the chance depends on the option, **Few 0.4, Some 0.7, Many 1.0**, and on the hour: fewer at night, more at the peaks of their habits) and, if so, the outing: the **direction, left to right or right to left, at random for every outing**, the route, the start inside the window. An outing is a list of segments with fixed lengths (walk, approach a door, go in, inside, come out, walk on) and never longer than the window, so the person's place at any moment is found from the window's hash alone: no state, no catching up. | Owner (direction), proposal (the numbers) |
| R8 | **Lanes and pace:** people walking left to right use the near lane, right to left the far lane (the concept's lanes, keeping to the right); two walkers in one direction that differ in speed differ in lane offset by at least 12 units so one passes the other, not through it. Pace 60 to 100 units a second (the old woman and the stroller at the slow end); the boy on the skateboard 150 to 220. | Proposal |
| R9 | **A shop stop (a visit):** the person walks to the door of a shop that is **open** (R12), the door opens, they step in (they fade into the doorway over the last 40 units), the door closes; inside they are not drawn for 20 to 60 s (a **takeaway** visit: no one stays to eat); the door opens, they step out with the item of R10, the door closes, they walk on in the direction they were going or the other. **A door is open when anyone is within about a second of going in or coming out**, a pure function of all outings near that shop. | Owner |
| R10 | **Items:** a person who leaves a shop carries what the shop sells until they leave the street: bakery, a paper bag with a baguette; cafe, a cup (hot with steam below 24 degrees, iced above); banh mi store, a wrapped baguette; boutique and decor shop, a carrier bag in the shop's colour; restaurant, a takeaway bag; ice cream shop, a cone (chosen only above 18 degrees). A bag hangs from the swinging hand; a cup, a baguette or a cone is held in a bent near arm. | Owner (the idea), proposal (the details) |
| R11 | **Companions wait outside:** a dog sits beside the door of the shop its owner goes into (the lead goes slack); of two people with a stroller or a baby, one waits with it; a couple goes in together at a boutique and one waits at a cafe. | Proposal |
| R12 | **Opening hours** (a table in 4.4, by weekday from the world's `local`): nobody goes into a closed shop; a closed shop is dark at night (section 9). | Proposal |
| R13 | **Clothes** are picked **when an outing starts, from the day's expected high** (`world.today.highC`), in five bands (hot 27 or more, warm 19 to 26, cool 9 to 18, cold 1 to 8, freezing 0 or less), so people change clothes at most once a day, like people who looked at the forecast; **rain and snow add** an umbrella (adults) or a hood (the boy), snow adds a hat and boots, all as separate small sprites and not new frames. The wardrobe is a table per person: sleeves, coat length (`person()` already has `short`, `long` and `dress`), scarf, hat, colours. | Owner (the idea), proposal (the rule) |
| R14 | **Street ends:** each end has a corner or a cross street (about 300 units wide), so the camera never shows a building cut off at the edge, and walkers and cars have somewhere to come from. | Owner |
| R15 | **Cars:** one lane, left to right (the arrows), seeded slots, 200 to 320 units a second, at most two in the street and never closer than 600 units. A car never stops and never meets a walker (no crossing on the straight street). | Proposal |
| R16 | **Depth:** shops, then the cafe tables and pots, the cars, the walking lanes, the planting line (lamps and tree pits), then crowns on top. People walk **behind** lamp poles and trunks (the concept's depth model). | Owner |
| R17 | **Shops:** eight, in the order of 4.4, each its own picture. Lamps and trees stand only in the **clear zones** of the fascia (no sign text behind them): five lamps and five trees along the street. | Owner (eight), proposal (order, counts) |
| R18 | **The world:** the scene reads `host.world.now()` once a frame for the season, the weather, the daylight and the snow cover. It maps the numbers to its colours and layers (section 9); it has no copy of the season curve, the weather simulation or the sun. | Owner |
| R19 | **Camera option "stays":** the middle view; nothing moves except people, cars, weather and falling leaves. | Proposal |
| R20 | **Pause** when the desktop is covered (the host's setting). Frame cap 15 fps to start (DEC-72), the host's 30 fps cap in desktop mode. | Owner |

### 4.2 The view and the camera: the arithmetic

The street is eight shops of 480 units (the five of the concept are 460 to 520 and are re-fitted to 480, a layout change that does not change their pictures) plus a corner of 300 at each end: **W = 8 x 480 + 2 x 300 = 4440 units.** The view is V = 1100 x width / height.

| Screen | Shape | V (units) | Shops in view | Travel (W - V) | One glide (half of the travel) | Speed over 25 s |
| --- | --- | --- | --- | --- | --- | --- |
| Laptop, monitor | 16:9 | 1956 | 4.1 | 2484 | 1242 | 50 units/s |
| Laptop | 16:10 | 1760 | 3.7 | 2680 | 1340 | 54 units/s |
| Ultrawide | 21:9 | 2567 | 5.3 | 1873 | 937 | 37 units/s |
| Super ultrawide | 32:9 | 3911 | 8.1 | 529 | 264 | 11 units/s |
| A window | 4:3 | 1467 | 3.1 | 2973 | 1487 | 59 units/s |

On a screen 1080 px high one unit is 0.98 px, so a glide is 36 to 58 px a second, **2.4 to 3.9 px a frame at 15 fps**: smooth. On a 4K screen the same glide is 1.96 times faster in pixels: to be looked at on a 4K screen, and the frame rate is measured with the glide. A view of 1100 units drops 100 units of empty sky above the roofs; the bottom of the view is the road, so a taskbar or a Dock over the lowest tenth hides only road. Signs may scroll behind the desktop icons (`host.safeArea`).

**The camera function:** `cameraX(t, W, V, seed)`: `p = (t + offset(seed)) mod 1080`; the four phases give a stop 0, 1/2 or 1 and a glide fraction `s = smootherstep(u)`; `x = travel * lerp(from, to, s)`. Pure, in `scenes/shopstreet/game/camera.js`.

### 4.3 People and cars: simulated everywhere, drawn in view

`outingOf(person, windowIndex, seed, world)` returns the outing of R7 (or none); `placeAt(outing, t)` returns the walker's x, lane, direction, stride phase, whether they are inside, the item they carry and which door they use. Both are pure and cost almost nothing, so **all thirteen are computed every frame and only those whose box meets the view are drawn.** The same places when the camera comes back, after a gap, in a test. Nobody appears inside the view: an outing starts and ends beyond the corners or inside a door. Cars are the same idea (`carAt(slot, t)`), one of two or three prerendered bodies.

**How many are in view.** A crossing of the 4440-unit street takes about 55 s at 80 units a second, and a view holds about 45 % of the street. An outing is about 90 s on average, and one outing is possible in each 150 s window, so the number on the street is about 13 x p x 0.6: with Few, Some and Many (p = 0.4, 0.7, 1.0) that is about 3, 5.5 and 8 on the street and **about 1.4, 2.5 and 3.5 in view**. The numbers are for the order of magnitude: the dev kit sets the real ones by eye.

### 4.4 The shops: eight, parameterised, with hours

The five of the concept stay as they are. The three new ones are made from **shop-front templates** (wall, awning, fascia sign, window with an inside, door) with their own palettes and interiors. A shop is a pure function `shop(spec, x) -> operations` at its own origin and `streetLayout(order)` places them (today `shops.js` draws at absolute x: a refactor of the first step of section 11). Each shop also has an **open doorway** overlay (the leaf swinging and the room behind it) that is drawn over the tile while the door is open.

| # | Shop | Kind | Opens (weekday / Sunday) | Item |
| --- | --- | --- | --- | --- |
| 1 | Maison Rose | boutique | 10-19 / 12-17 | carrier bag, rose |
| 2 | Golden Crust (name proposed) | bakery | 06-15 / 07-13 | paper bag with a baguette |
| 3 | Luma Cafe | cafe | 07-19 / 08-17 | cup |
| 4 | Oak & Ivy | boutique | 10-19 / 12-17 | carrier bag, oak |
| 5 | Hearth | decor | 10-18 / closed | carrier bag, kraft |
| 6 | Banh Mi Lan (name proposed) | banh mi store | 10-20 / 10-18 | wrapped baguette |
| 7 | Bistro Nora | restaurant | 11-22 / 11-21 | takeaway bag |
| 8 | Little Scoop (name proposed) | ice cream shop | 11-21 / 11-21 | cone |

The order puts a fashion or decor shop and something to eat in every view of four. The views at 16:9 are shops 1 to 4, 3 to 6 and 5 to 8, and the same way back.

### 4.5 The cast and the passers-by

| Id | Who | Goes out | Likes | Takes | Pace |
| --- | --- | --- | --- | --- | --- |
| H1 | an old woman with a Golden Retriever | mornings, 8 to 12 | bakery (0.6), cafe (0.2), decor shop (0.2) | a paper bag, a cup, a carrier bag | slow |
| H2, H3 | a young couple, hand in hand | afternoons, evenings, weekends | both boutiques (0.35 each), cafe (0.2), restaurant (0.1) | a carrier bag, a cup, a takeaway bag | 70 |
| H4, H5 | young parents with a baby stroller | 9 to 17 | cafe (0.4), bakery (0.3), ice cream (0.3, warm days) | a cup, a bag, a cone; one waits with the stroller | slow |
| H6 | a young woman with a little white dog | 7 to 10 and 15 to 17 | cafe (0.6), banh mi (0.2), ice cream (0.2) | a cup, a baguette | 80 |
| H7 | a middle-aged man | lunchtime 11 to 14 on weekdays | banh mi (0.6), cafe (0.2), restaurant (0.2) | a baguette, a cup, a takeaway bag | brisk, 95 |
| H8 | a boy with a skateboard | 15:30 to 18:30 on weekdays, all day at weekends | none in v1 (an ice cream stop in warm weather later) | nothing | on the board, 150 to 220 |
| P1 to P5 | **unnamed passers-by**: a woman in a long coat with a shoulder bag; a man with a backpack; a young person with headphones; an older man in a hat with a newspaper; a woman in sports shoes | any hour (rush hours more) | no favourites; one outing in five stops at a random open shop | what the shop sells | 70 to 100 |

The weights are the chance, in an outing that stops at all, that this shop is the one (the rest of the outings only walk through). A person with no habits in this hour only walks. H1 to H8 never change looks inside the street except for the clothes of R13. The passers-by are separate frame sets with different bodies, hair and clothes, drawn by the same builder and wardrobe table, so they cost art time only once.

## 5. Look and sound

**Layers, back to front** (every state a function of the clock and the world; the **grade** over everything is a full-screen tint with no texture):

1. Sky: a gradient (a tiny strip stretched) and a few soft clouds; the colours come from the daylight and the weather; parallax 0.3.
2. Hills: two rows as a **seamless tile** repeated horizontally (parallax 0.3), recoloured by the season. The concept's hills are not seamless: making them so is an art step with a new hash.
3. Shops and corners: **one texture per shop** (480 x 1300) and per corner (300 x 1300). They do not depend on the season, so they are painted once.
4. **Lights** (time of day): window and lamp glows, additive, over the shop tiles; the open and closed look of a shop; the open doorways while a door is open.
5. Sidewalk and road strips (half resolution for the road), with wet shine, puddles and snow as tints and overlays; ground leaves (autumn), petals (spring) or nothing.
6. `outside`: cafe tables and chairs (parasols in summer, fewer tables in winter, pumpkins and mums in autumn, pots with flowers in spring), menu boards, the banh mi stand; seasonal items are redrawn when the season moves a step.
7. People (sprites from the stride frames, with the item and the umbrella attached), dogs and strollers, then `curbside` (bench, bin, bike rack), the lamps, the trunks, cars, crowns (bare, in blossom, green, red; R16), falling leaves, rain, snow flakes and fog.
8. The grade.

**Art:** all drawn here as lists of operations by pure modules (`draw.js`, `raster.js`, as the farm house), painted once to textures; original, no downloaded assets, the style of the concept. New art, each in its own PR with its own hash: the new shops, the corners, the seamless hills, the open doorways, the walkers (eight stride frames each, the sit pose of the two dogs, the board kick of H8), the items, the umbrellas, the seasonal sets, the lights.

**Sound:** none.

## 6. What it needs from the platform

| Need | Why |
| --- | --- |
| `host.world` (`platform/01` 10.2) | season, weather, daylight, snow cover and the day's expected high; previews; the same world as the farm house. **Built in v0.3, before this scene** |
| Manifest | `id: shopstreet`, `fps: 15`, two `options` (3), `budget.memoryMB` from the measure (7). `capabilities` is empty until the weather step, then `data: ["weather@1"]`, `place: "coarse"`, `net: null` (a scene with no grant gets the simulated world) |
| `host.clock` and `host.seed` | the only time source; the seeded outings, slots and camera offset |
| `host.safeArea` | the icon strip and the taskbar or Dock (4.2) |
| `host.settings.reducedMotion` and `onSettings` | R2 |
| `resume(gapMs)` | repaint what was freed; no catching up |
| Shared art code | one colour module and one set of builders for both scenes (backlog B-2, B-3): a move in a PR of its own, no rename, before `index.js` |
| Shared dev kit | the World panel and the options panel of the host (`platform/01` 12): the street adds no panel; it adds the pinned camera stop and the cast's day plan to the tests |

## 7. Budget and performance

**Memory is the first rule.** One layer of the whole street is 4440 x 1300 x 4 = **23 MB**, and the concept has 14 layers: painted full size they would be 110 to 170 MB against 280 MB (Windows, DEC-73) and 375 MB (macOS, DEC-63) for the whole app, with the farm house already near its limit. So each layer is painted to its bounding box, sky, hills and road at lower resolution, the shops one texture each. An estimate at one texel per design unit (to be replaced by the measure):

| Texture | Size (box, resolution) | MB |
| --- | --- | --- |
| Shops, 8 tiles of 480 x 1300 | 2.5 each (drawn ahead during the dwell, one tile a frame) | 20.0 |
| Corners, 2 of 300 x 1300 | 1.6 each | 3.1 |
| Sidewalk strip | 4440 x 230 | 4.1 |
| Ground leaves | the sidewalk strip at half resolution | 1.0 |
| Road strip | 4440 x 210 at half resolution | 0.9 |
| `outside`, `curbside` | the concept's 8 % and 6 % of a layer, scaled to the street | 3.4 |
| **Cast:** 8 people, 2 dogs (with the sit pose), stroller, board | 8 frames each, about 0.67 MB a person | 7.0 |
| **Passers-by:** 5 people | 8 frames each | 3.4 |
| Items, umbrellas, open doorways (8) | small sprites | 0.8 |
| Trees (3 crowns, 1 trunk), lamps, cars, falling leaves | sprites | 3.5 |
| Sky, hills (tile) | strip and tile | 1.1 |
| **Total, daytime autumn street** | | **about 48** |
| Later, at v0.4: lights layer, snow overlay | about 3 and 2 | about 53 |

The farm house's target is 30 MB over the empty host, so the estimate is **over that** and the order of levers is: (1) shops streamed (only the tiles in view and the next one are alive: saves about 5 MB at 16:9, nothing on an ultrawide); (2) fewer frames (6 instead of 8) and shared bodies for the passers-by; (3) shops at 0.75 texel per unit if the loss cannot be seen at 1080p (a cap of one texel per unit on 4K, as the farm house's resolution cap). **Outfits are painted on demand** (R13): only the outfit of the day is alive, and a change repaints one person a frame; a swap makes two sets of a person alive for a short time, so the measure takes the worst case. If it still does not fit, the answer is less art, not a higher limit. The Windows session's lines about this are in `Re M-19` and in the README's "Before the scene step".

**Before the first draft of `index.js`:** `npm run measure:switch` on a stub scene that only allocates the textures of the table, on both systems: RSS and `phys_footprint`, the WebGL figure, the time to paint one shop tile and one person (one tile or one person a frame must fit the frame; if it takes longer than about 50 ms it is split), the 20-switch run, and the frame time **during a glide**, not only at rest. The numbers go to `platform/05` and the budget in `scene.json` comes from them.

- Frame rate: 15 to start; the glide is the place to look at 20; measured on an integrated GPU at 4K as well as at 1080p.
- The camera, outings and cars are arithmetic on a few dozen numbers a frame; the cost is the sprites in view.
- The covered scene is not drawn at all (the host's default).

## 8. Offline behaviour and privacy

With no network, no consent or no grant, the weather is the host's simulated weather (`host.world`), and the scene works as always. When the weather step lands, the scene declares `weather@1` and `place: "coarse"` like the farm house, and the host's consent flow of DEC-88 applies; the scene itself never makes a request.

## 9. Seasons, weather, time of day: what each changes (all in v0.4, after the first street step)

Each item is a function of `host.world.now()`; the structure above is what makes each one a layer and not a rewrite.

| From the world | What changes in the street |
| --- | --- |
| **Season** (`season.position`, `name`) | colours of crowns, hills and ground leaves; bare trunks in winter, blossom in spring; the cafe's tables and parasols; pumpkins and mums in autumn, flowers in spring; seasonal sets are redrawn when the position moves a step, one layer a frame |
| **Weather** (`weather.kind`, `precipMmH`, `tempC`, `snowCover`) | wet shine, puddles and a darker grade in rain; fog fades the far shops and hills; snow on awnings, roofs, trees and the sidewalk (an overlay layer); umbrellas and hoods (R13); fewer people in heavy rain and snow; cup with steam or iced (R10); cone only when warm |
| **Time of day** (`daylight.phase`, `nightness`, `local.hour`, `local.weekday`) | the grade; lit windows and lamps from dusk; closed shops are dark; fewer people at night; the habits of 4.5 and the opening hours of 4.4 |
| **Small things** (later, one sprite slot each) | birds, a bus now and then, a cat on a step; nothing assumes the slots are only people and cars |

**Order inside v0.4** (section 11, step 7): time of day first (the grade and the lights are the cheapest and change most), then the season sets, then the weather.

## 10. Tests

- **Camera, with the manual clock:** the three stops; the glide is monotone and smooth over a whole day at 1 s steps, across midnight and the two daylight-saving changes; the round trip is 1080 s and divides the day; no movement when the view is as wide as the street; "stays" pins the middle stop; the table of 4.2 for five screen shapes.
- **Outings:** the same place for the same time (pure functions); every outing fits its window; an outing starts and ends outside every possible view or inside a door frame; directions come out about half and half over a day; no walker on a road lane and no car on the sidewalk; same-direction walkers that differ in speed differ in offset by at least 12 units; nobody goes into a closed shop; a person carries an item only after a stop and the item is the shop's; ice cream only above 18 degrees; the dog sits at the door its owner uses; a door is open exactly when the rule of R9 says; nobody is drawn while inside.
- **Density:** over a day at the three `people` values the number on the street and in view for the three screen shapes is inside the ranges of 4.3.
- **Outfits:** every person draws in every band, with and without rain and snow; the outfit changes at most once a day for one person and only at the start of an outing.
- **Depth:** walkers are drawn before the lamps and trunks; no lamp or trunk stands over a sign's text box (R17), checked from the shop specs.
- **Shops:** every template draws, every operation is inside its tile, no pure black or white, the order table has eight different ids.
- **World:** the scene run with fixed snapshots for each season, each weather kind and each daylight phase; the street never reads the clock or the weather itself (the lint rule for `scenes/`).
- **Golden:** the SVG hash of the whole street at a fixed clock for each camera stop, as the concept's hash and the farm house's golden hash, and one for the people (a fixed moment of the cast); a change on purpose changes the hash in the same commit. The tank's golden hash is untouched.
- **Contract:** the scene contract test, with `reducedMotion` on, after a gap of an hour, with each `people` value, and the capability test (a scene with no grants draws the simulated world).
- **Dev kit:** `npm run dev:scene -- shopstreet` with the World panel, a time slider and a pin for the camera stop.
- **Hand checks on both systems:** the glide on a 4K screen, the icon strip next to the street, the Dock and the taskbar over the road, the first minute after a start, a door opening and closing, a rainy day, a night.

## 11. Steps (each one concern, under about 400 changed lines where possible)

0. **Before this scene (v0.3, `platform/01` 10.2):** `host.world` and its tests; the farm house refitted to it with its golden hash and pictures unchanged; the dev kit's World panel and the Settings "Try it". Merge PR 114 (CI on both runners, then the owner's word). The roadmap row and the DEC line for v0.4 are the Windows session's.
1. **Move** the colour module, the builders and `raster.js` to one shared place (a move, no rename; the picture hashes of both scenes unchanged).
2. **Measure** the memory plan with a stub scene (section 7) on both systems; the numbers go to `platform/05`; the table is corrected from them.
3. **The street as data:** shops drawn at their own origin, `streetLayout(order)`, corners, clear zones, five lamps and five trees, the three new shops from templates, the open doorways, the seamless hills (art; split in two or three PRs).
4. **The pure rules, no Pixi:** `camera.js`, the person table (cast and passers-by, habits, wardrobe), `outingOf` and `placeAt`, the door and item rules, `carAt`, with the tests of section 10.
5. **The walkers:** the stride frames, the arm and items, the sit pose, the board, the umbrellas and hoods, the outfits (art).
6. **The scene:** `scene.json`, `index.js`, options, the contract test; bundled behind the scene list; run on both systems.
7. **The world in the street:** time of day (grade, lights, closed shops), then the seasons, then the weather (section 9).
8. Polish and the measure again with the real art; the hand checks.

## 12. Open questions for the owner (not decided here)

1. **The roadmap:** the Windows session updates `platform/03` (shop street at v0.4) and writes the DEC line; `host.world` (section 6, `platform/01` 10.2) needs a DEC line too and a place in the v0.3 plan before this scene can start.
2. **The dwell, the glide and the order of the eight shops** (R2, 4.4): 245 s, 25 s, and the order of the table. The names of the three new shops are placeholders.
3. **Memory:** the estimate is about 48 MB (53 with lights and snow) against the farm house's 30. May the measure decide the target? May all eight tiles stay in memory if it fits, or is streaming wanted anyway?
4. **The numbers of people:** Few, Some and Many (0.4, 0.7, 1.0) and about 2.5 in view for "Some": judged by eye in the dev kit.
5. **Takeaway only, the dog sits outside, one parent waits with the stroller:** agreed? And the boy stays out of the shops in v1.
6. **Clothes from the day's expected high** (R13), once a day: agreed, or should clothes follow the weather at the moment (more memory at changes, a coat change in the middle of the street)?
7. **The speed of cars and walkers** (R8, R15), judged by eye.
8. **The glide at 4K:** 15 fps or 20 for the glide only, decided after the measure.
9. **The camera "stays" stop:** the middle one (R19), or the first.
10. **The passers-by:** five looks as listed in 4.5, or others.
