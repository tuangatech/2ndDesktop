# Scene: Shop street (`shopstreet`)

**Not planned** (DEC-173, 2026-12-19): the lake took v0.4. This document is kept as it was.

Status: **design draft (W-93, second round 2026-11-29), nothing built.** The concept picture is PR 114, open when this was written (the appendix at the end: one October afternoon, five shops, drawn as lists of operations by pure modules). This document is what comes after it: the scene. **Version: v0.4** (the owner, 2026-11-28; DEC-90 and the v0.4 row of `platform/03` say so: open contributions are v0.5 and the signed release v0.6; v0.3 is the public preview, unsigned, with live weather, DEC-87). The row says the scene's **exit test is set by this document** (section 10.1). A feature is not built before its version starts.

Naming: this is **scene 3 of the app**, a bundled scene (after the tank and the farm house). It is not "the third scene" of `platform/03` P6 and `2nddesktop-specs.md`, the small scene that proves contract v1 through Developer mode. The two are different things and the contract stays v0 until that one exists.

**It depends on `host.world`** (DEC-93, `platform/01` section 10.2, decided 2026-11-29, built in v0.3): the season, the weather and the time of day come from the host as one snapshot, the same as for the farm house, and the dev kit previews them for every scene. The shop street does not start its `index.js` before the farm house is refitted to that module (section 11).

## 1. Summary and vibe

A one-way street of eight two-floor shops seen from the sidewalk, in front of low hills: boutiques, a cafe with outdoor tables, a bakery, a decor shop, a banh mi store, a restaurant and an ice cream shop. Lamps and trees stand along the kerb, cars pass slowly left to right on one lane, and people walk on the sidewalk **in both directions, as they like**. Eight of them are a **cast** who live in the street, each with favourite shops: they open a shop door, go in, buy something, come out with a coffee, a baguette or a bag and walk on. Five more are **passers-by** with no name. **The camera pans along the street**: about four shops are in view, the view rests for a few minutes, glides to the next shops, and later comes back the same way.

It shows the real day like the farm house: the season of today's date, the weather where the player lives, and the time of day. Trees and the cafe's outdoor things follow the season, the people dress for the weather, the windows and lamps light at dusk and the shops close at night.

**Tone:** warm, busy but quiet, like a good street seen from a bench. Nothing needs the player and nothing can go wrong.

**Not in the scene:** no shopping as a game, no money, no sound, no click targets in desktop mode. People have a short name for the document (H1 to H8) and none on screen.

## 2. The player's experience

- **First minute:** a street of four shops in the light of the real moment; a car goes by; people are already out (section 4.3).
- **A normal hour:** the camera rests on a view for about four minutes, then glides for 40 seconds to the next. In the view, the old woman and her dog stop at the bakery, the dog sits at the door, she goes in, the door closes, and comes out with a paper bag; a man leaves the banh mi store eating on the way; a boy rolls past on a skateboard.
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

  The preview is the host's (`host.world.preview`: season, weather, place; the time of day is the dev kit's clock), used by the dev kit and the tests. The scene adds no preview code of its own for these.
- **Window mode:** the same picture in a window, any shape. No clicks in v1.
- **Reduced motion** (`host.settings.reducedMotion`): the camera does not move; people and cars keep walking and driving at the host's lower frame cap.

## 4. Rules and state

There is **no record and no saved state**: everything is the clock (`host.clock`, UTC epoch, never `Date`), the seed (`host.rng`, or `makeRng` with a fixed seed), the world snapshot (`host.world`) and the options.

### 4.1 Rules of the scene

"Owner" means decided; "proposal" means the owner can still change it (section 12).

| Id | Rule | Status |
| --- | --- | --- |
| R1 | **Everything is a function of the clock, the seed and the world snapshot**: the camera, every walker and car, every door, every item and outfit. No timers, no state that grows. After a gap the scene is right at once; a test can pin any moment. **An outing reads the world once, at the start of its window** (R7); only what is drawn over the street (R18) reads the world every frame. | Owner |
| R2 | **Camera:** three stops (the left end, the middle, the right end), visited 1, 2, 3, 2, 1, ... **Dwell 230 s, glide 40 s** (`smoothstep`, ease in and out; the owner chose it on 2026-11-29, see 4.2 for why not 25 s and `smootherstep`): a round trip is 4 x 270 = **1080 s**, which divides a day exactly (80 rounds). The phase is the UTC epoch time plus a seeded offset, not the time since local midnight (a change of daylight-saving time would move that by an hour and snap the camera). | Owner (the clock, the glide: `smoothstep`, 40 s), proposal (the dwell) |
| R3 | **Stops** are the fractions 0, 1/2 and 1 of the camera's travel (street width minus view width), so they are right on any screen; with a travel of zero the camera does not move. | Proposal |
| R4 | **View:** 1100 of the 1300 design units of height (units 200 to 1300, the bottom is the road); the width follows the screen; the scale is screen height / 1100. | Owner |
| R5 | **Parallax:** sky and hills move at 0.3 of the camera, the street at 1. | Owner |
| R6 | **Who:** the **cast** H1 to H8 (4.5) and the **passers-by** P1 to P5. Every one is an entry in one table, with a look, a pace, habits and (for the cast) favourite shops. Passers-by have no habits: any hour, any shop now and then. | Owner (the eight, the five), proposal (the details) |
| R7 | **Outings:** time is cut into windows of 150 s. For each person and window, `outingOf(person, window, seed, host.world.at(windowStartMs))` decides **the whole outing**: whether they are out (the chance depends on the option, **Few 0.4, Some 0.7, Many 1.0**, and on the hour, the weather and the day: fewer at night and in heavy rain or snow, more at the peaks of their habits), the **direction, left to right or right to left, at random for every outing**, the route, the shop, the item (R10), the clothes (R13) and the start inside the window. So an hour change or a live refresh in the middle of an outing changes nothing for it: nobody vanishes in the street, no hot cup turns iced, no umbrella goes up. An outing is a list of segments with fixed lengths (walk, approach a door, go in, inside, come out, walk on); **the route is chosen to fit 140 s** (10 s are left in the window): a part of the street, a shorter stop (20 to 60 s, never more than 140 s minus the walk minus 10 s for the doors), or **no stop** on a long route, never a route that is cut. A person's place at any moment is found from the window's hash alone: no state, no catching up. A jump of the dev kit's clock or a change of the preview may make people pop (the window changes under them); that is a test tool, not the product. | Owner (direction), proposal (the numbers) |
| R8 | **Lanes and pace:** people walking left to right use the near lane, right to left the far lane (a new rule, keeping to the right: the concept's walkers stand around one line, whichever way they walk); two walkers in one direction that differ in speed differ in lane offset by at least 12 units so one passes the other, not through it. Pace 60 to 100 units a second (**slow is 60**: the old woman; 65 for the stroller; the numbers of 4.5); the boy on the skateboard 150 to 220. | Proposal |
| R9 | **A shop stop (a visit):** the person walks to the door of a shop that is **open** (R12), the door opens, they step in (they fade into the doorway over the last 40 units), the door closes; inside they are not drawn for 20 to 60 s (a **takeaway** visit: no one stays to eat); the door opens, they step out with the item of R10, the door closes, they walk on in the direction they were going or the other. **A door is open when anyone is within about a second of going in or coming out**, a pure function of all outings near that shop. | Owner |
| R10 | **Items:** a person who leaves a shop carries what the shop sells until they leave the street: bakery, a paper bag with a baguette; cafe, a cup (hot with steam below 24 degrees, iced above); banh mi store, a wrapped baguette; boutique and decor shop, a carrier bag in the shop's colour; restaurant, a takeaway bag; ice cream shop, a cone (chosen only above 18 degrees). A bag hangs from the swinging hand; a cup, a baguette or a cone is held in a bent near arm. | Owner (the idea), proposal (the details) |
| R11 | **Companions wait outside:** a dog sits beside the door of the shop its owner goes into (the lead goes slack); of two people with a stroller or a baby, one waits with it; a couple goes in together at a boutique and one waits at a cafe. | Proposal |
| R12 | **Opening hours** (a table in 4.4, by weekday from the world's `local`): nobody goes into a closed shop. A closed shop has a **closed look, by day as well as by night**: a roller blind or shutter over the window, a "closed" sign, the awning rolled up (a small overlay on the tile, like the open doorway; the tile stays one texture), and it is dark at night (section 9). Hearth is closed all Sunday, the bakery from 15:00, the boutiques from 19:00 even on a bright July evening. | Proposal |
| R13 | **Clothes** are picked **when an outing starts, from the day's expected high** (`world.today.highC`), in five bands (hot 27 or more, warm 19 to 26, cool 9 to 18, cold 1 to 8, freezing 0 or less), so a person's clothes are fixed **for the outing**, like people who looked at the forecast before they left (with a simulated world the high is the same all day, so clothes change once a day; a live forecast revised at noon can give a second high, which the next outing uses); **rain and snow add** an umbrella (adults) or a hood (the boy), snow adds a hat and boots, all as separate small sprites and not new frames. The wardrobe is a table per person: sleeves, coat length (`person()` already has `short`, `long` and `dress`), scarf, hat, colours. | Owner (the idea), proposal (the rule) |
| R14 | **Street ends:** each end has a corner or a cross street (about 300 units wide), so the camera never shows a building cut off at the edge, and walkers and cars have somewhere to come from. | Owner |
| R15 | **Cars:** one lane, left to right (the arrows), seeded slots, 200 to 320 units a second, at most two in the street and never closer than 600 units. A car never stops and never meets a walker (no crossing on the straight street). | Proposal |
| R16 | **Depth:** shops, then the cafe tables and pots, the cars, the walking lanes, the planting line (lamps and tree pits), then crowns on top. People walk **behind** lamp poles and trunks (the concept's depth model). | Owner |
| R17 | **Shops:** eight, in the order of 4.4, each its own picture. Lamps and trees stand only in the **clear zones** of the fascia (no sign text behind them): five lamps and five trees along the street. | Owner (eight), proposal (order, counts) |
| R18 | **The world:** the scene reads `host.world.now()` once a frame **only for what is drawn over the street**: the grade, the lights, the rain, the wet shine, the snow, the fog and the season sets (section 9). People, doors, items and clothes use the world at the start of the outing (R1, R7). It maps the numbers to its colours and layers; it has no copy of the season curve, the weather simulation or the sun. | Owner |
| R19 | **Camera option "stays":** the middle view; nothing moves except people, cars, weather and falling leaves. | Proposal |
| R20 | **Pause** when the desktop is covered (the host's setting). Frame cap 15 fps to start (DEC-72), the host's 30 fps cap in desktop mode. | Owner |

### 4.2 The view and the camera: the arithmetic

The street is eight shops of 480 units (the five of the concept are 460 to 520 and are re-fitted to 480, a layout change that does not change their pictures) plus a corner of 300 at each end: **W = 8 x 480 + 2 x 300 = 4440 units.** The view is V = 1100 x width / height.

| Screen | Shape | V (units) | Shops in view (about) | Travel (W - V) | One glide (half of the travel) | Average speed over 40 s | Peak, px a frame at 15 fps, 1080p | Peak, 4K |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Laptop, monitor | 16:9 | 1956 | 4.1 | 2484 | 1242 | 31 units/s | 3.1 | 6.1 |
| Laptop | 16:10 | 1760 | 3.7 | 2680 | 1340 | 34 units/s | 3.3 | 6.6 |
| Ultrawide | 21:9 | 2567 | 5.3 | 1873 | 937 | 23 units/s | 2.3 | 4.6 |
| Super ultrawide | 32:9 | 3911 | 8.1 | 529 | 264 | 7 units/s | 0.7 | 1.3 |
| A window | 4:3 | 1467 | 3.1 | 2973 | 1487 | 37 units/s | 3.7 | 7.3 |

On a screen 1080 px high one unit is 0.98 px; a 4K screen is 1.96 times that. **The peak, not the average, is what the eye follows:** the peak speed of `smoothstep` is 1.5 times the average and that of `smootherstep` 1.875 times. With the first draft (25 s, `smootherstep`) the peak was 4.6 to 7.3 px a frame at 1080p and 9 to 15 at 4K, which is not smooth at 15 fps. So the owner chose (2026-11-29) **`smoothstep` and a glide of 40 s** (the dwell is 230 s, so the round trip is still 1080 s): the peak is **2.3 to 3.7 px a frame at 1080p and 4.6 to 7.3 at 4K**, at no cost in CPU. The other way is to keep 25 s and ask for 30 fps for the glide (the desktop cap), which costs CPU for 25 s in every 270 s; it is the fallback only if the 4K measure shows 7 px a frame is too jumpy at 15 fps.

**What the three stops show.** At 16:9 the left stop is the left corner, shops 1 to 3 and a half of shop 4 (3.45 shops); the middle stop is shops 3 to 6 (from the left edge of shop 3 to the right edge of shop 6); the right stop is half of shop 5, shops 6 to 8 and the right corner. "Views 1 to 4, 3 to 6, 5 to 8" (DEC-90) is the middle stop exactly and "about" for the two ends; on other shapes the numbers of the table are for the middle stop. A view of 1100 units drops 100 units of empty sky above the roofs; the bottom of the view is the road, so a taskbar or a Dock over the lowest tenth hides only road. Signs may scroll behind the desktop icons (`host.safeArea`).

**The camera function:** `cameraX(t, W, V, seed)`: `p = (t + offset(seed)) mod 1080`; the four phases give a stop 0, 1/2 or 1 and a glide fraction `s = smoothstep(u)`; `x = travel * lerp(from, to, s)`. Pure, in `scenes/shopstreet/game/camera.js`.

### 4.3 People and cars: simulated everywhere, drawn in view

`outingOf(person, windowIndex, seed, world)` returns the outing of R7 (or none); `placeAt(outing, t)` returns the walker's x, lane, direction, stride phase, whether they are inside, the item they carry and which door they use. Both are pure and cost almost nothing, so **all thirteen are computed every frame and only those whose box meets the view are drawn.** The same places when the camera comes back, after a gap, in a test. Nobody appears inside the view: an outing starts and ends beyond the corners or inside a door. Cars are the same idea (`carAt(slot, t)`), one of two or three prerendered bodies.

**How many are in view.** A crossing of the 4440-unit street takes about 55 s at 80 units a second, and a view holds about 45 % of the street. The worst case of R7 is the slowest walker on the longest route: 4440 / 60 = 74 s of walking, a stop of at most 56 s and 10 s for the doors make 140 s, so every route fits and the test checks that worst case, not only a sample. An outing is about 90 s on average, and one outing is possible in each 150 s window, so the number on the street is about 13 x p x 0.6: with Few, Some and Many (p = 0.4, 0.7, 1.0) that is about 3, 5.5 and 8 on the street and **about 1.4, 2.5 and 3.5 in view**. The numbers are for the order of magnitude: the dev kit sets the real ones by eye.

### 4.4 The shops: eight, parameterised, with hours

The five of the concept stay as they are. The three new ones are made from **shop-front templates** (wall, awning, fascia sign, window with an inside, door) with their own palettes and interiors. A shop is a pure function `shop(spec, x) -> operations` at its own origin and `streetLayout(order)` places them (today `shops.js` draws at absolute x: a refactor of the first step of section 11). Each shop also has an **open doorway** overlay (the leaf swinging and the room behind it) that is drawn over the tile while the door is open, and a **closed look** overlay (R12) drawn while the shop is shut; both are small, flat and kept at half resolution.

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
| H1 | an old woman with a Golden Retriever | mornings, 8 to 12 | bakery (0.6), cafe (0.2), decor shop (0.2) | a paper bag, a cup, a carrier bag | 60 |
| H2, H3 | a young couple, hand in hand | afternoons, evenings, weekends | both boutiques (0.35 each), cafe (0.2), restaurant (0.1) | a carrier bag, a cup, a takeaway bag | 70 |
| H4, H5 | young parents with a baby stroller | 9 to 17 | cafe (0.4), bakery (0.3), ice cream (0.3, warm days) | a cup, a bag, a cone; one waits with the stroller | 65 |
| H6 | a young woman with a little white dog | 7 to 10 and 15 to 17 | cafe (0.6), banh mi (0.2), ice cream (0.2) | a cup, a baguette | 80 |
| H7 | a middle-aged man | lunchtime 11 to 14 on weekdays | banh mi (0.6), cafe (0.2), restaurant (0.2) | a baguette, a cup, a takeaway bag | 95 |
| H8 | a boy with a skateboard | 15:30 to 18:30 on weekdays, all day at weekends | none in v1 (an ice cream stop in warm weather later) | nothing | on the board, 150 to 220 |
| P1 to P5 | **unnamed passers-by**: a woman in a long coat with a shoulder bag; a man with a backpack; a young person with headphones; an older man in a hat with a newspaper; a woman in sports shoes | any hour (rush hours more) | no favourites; one outing in five stops at a random open shop | what the shop sells | 70 to 100 |

The weights are the chance, in an outing that stops at all, that this shop is the one (the rest of the outings only walk through). **They are renormalised over the shops that are open and in season at the start of the outing** (a pure function of R12 and the world: H6 at 8:00 cannot choose the banh mi store, which opens at 10; ice cream is out of season below 18 degrees); an outing with no open favourite just walks, and so does a person with no habits in this hour. H1 to H8 never change looks inside the street except for the clothes of R13. The passers-by are separate frame sets with different bodies, hair and clothes, drawn by the same builder and wardrobe table, so they cost art time only once.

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
| Manifest | `id: shopstreet`, `fps: 15`, two `options` (3), `budget.memoryMB` from the measure (7). `capabilities: { data: ["weather@1"], place: "coarse", net: null }` **from the first `index.js`** (two manifest lines, no code; DEC-94), so that the street and the farm house show the same weather for a player who allowed live weather (a scene with no grant gets the simulated world) |
| `host.clock` and `host.rng` (or `makeRng` with the scene's own seed) | the only time source; the seeded outings, slots and camera offset |
| `host.safeArea` | the icon strip and the taskbar or Dock (4.2) |
| `host.settings.reducedMotion` and `onSettings` | R2. **Built in the host** (DEC-134): the system's setting, the lower frame cap and the change in `onSettings` |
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
| Closed looks (8): blind, sign, awning up (R12) | flat, half resolution, about 0.1 each | 0.8 |
| Trees (3 crowns, 1 trunk), lamps, cars, falling leaves | sprites | 3.5 |
| Sky, hills (tile) | strip and tile | 1.1 |
| **Total, daytime autumn street** | | **about 49** |
| Later, at v0.4: lights layer, snow overlay | about 3 and 2 | about 54 |

The farm house's target is 30 MB over the empty host, so the estimate is **over that**. The two people lines rest on 0.67 MB for eight frames of about 90 x 230 units; the dogs, the stroller with the baby and the board are wider, so **7.0 is a floor until the first walker is drawn** (the first slice of section 11 gives the real figure). The order of levers is: (1) shops streamed (only the tiles in view and the next one are alive: saves about 5 MB at 16:9, nothing on an ultrawide); (2) fewer frames (6 instead of 8) and shared bodies for the passers-by; (3) shops at 0.75 texel per unit if the loss cannot be seen at 1080p (a cap of one texel per unit on 4K, as the farm house's resolution cap). **Outfits are painted on demand** (R13): only the outfit of the day is alive, and a change repaints one person a frame; a swap makes two sets of a person alive for a short time, so the measure takes the worst case. If it still does not fit, the answer is less art, not a higher limit. The Windows session's lines about this are in `Re M-19` and in the README's "Before the scene step".

**Before the first draft of `index.js`:** `npm run measure:switch` on a stub scene that only allocates the textures of the table, on both systems: RSS and `phys_footprint`, the WebGL figure, the time to paint one shop tile and one person (one tile or one person a frame must fit the frame; if it takes longer than about 50 ms it is split), the 20-switch run, and the frame time **during a glide**, not only at rest. The numbers go to `platform/05` and the budget in `scene.json` comes from them.

- Frame rate: 15 to start; the glide is the place where more may be needed (4.2: 30 fps during the glide is the fallback); measured on an integrated GPU at 4K as well as at 1080p.
- The camera, outings and cars are arithmetic on a few dozen numbers a frame; the cost is the sprites in view.
- The covered scene is not drawn at all (the host's default).

## 8. Offline behaviour and privacy

With no network, no consent or no grant, the weather is the host's simulated weather (`host.world`), and the scene works as always. The scene declares `weather@1` and `place: "coarse"` from its first `index.js`, like the farm house (DEC-94), and the host's consent flow of DEC-88 applies; the scene itself never makes a request.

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
- **Outfits:** every person draws in every band, with and without rain and snow; a person's clothes are the same at every frame of an outing and change only at the start of an outing; with a simulated world they change at most once a day.
- **The world at the window's start (R1, R7):** an outing is the same at every frame of its window while the world changes under it (the hour, the weather, a live refresh); the cup stays hot or iced, the umbrella stays up or down, nobody vanishes. The worst case of R7 (the slowest walker, the longest route, the farthest shop) fits 140 s. The weights are renormalised over the open, in-season shops, and an outing with none just walks (H6 at 8:00 never goes to the banh mi store). A closed shop shows its closed look by day.
- **Depth:** walkers are drawn before the lamps and trunks; no lamp or trunk stands over a sign's text box (R17), checked from the shop specs.
- **Shops:** every template draws, every operation is inside its tile, no pure black or white, the order table has eight different ids.
- **World:** the scene run with fixed snapshots for each season, each weather kind and each daylight phase; the street never reads the clock or the weather itself (the lint rule for `scenes/`).
- **Golden:** the SVG hash of the whole street at a fixed clock for each camera stop, as the concept's hash and the farm house's golden hash, and one for the people (a fixed moment of the cast); a change on purpose changes the hash in the same commit. The tank's golden hash is untouched.
- **Contract:** the scene contract test, with `reducedMotion` on, after a gap of an hour, with each `people` value, and the capability test (the scene declares `weather@1` and `place: "coarse"`; with the grants removed in the test it draws the simulated world).
- **Dev kit:** `npm run dev:scene -- shopstreet` with the World panel, a time slider and a pin for the camera stop.
- **Hand checks on both systems:** the glide on a 4K screen, the icon strip next to the street, the Dock and the taskbar over the road, the first minute after a start, a door opening and closing, a rainy day, a night.

### 10.1 The exit test of v0.4 (proposal; the owner decides; `platform/03` says this document sets it)

1. The scene runs **24 hours on both systems** with no growth of memory (the test of 0.3 for the farm house), and **20 switches among the three scenes** (tank, farm house, shop street) add nothing.
2. The app with the scene stays **inside 320 MB (Windows) and 410 MB (macOS)** and inside the budget that the measure of step 2 and the first slice give.
3. **Frame time during a glide** at 1080p and at 4K is inside the budget at the chosen frame rate (4.2); the 95th percentile of `update()` is under a frame.
4. The golden hashes of 10 and the contract and capability tests pass; the tank's and the farm house's hashes are unchanged.
5. The hand checks of 10 are done on both systems.
6. **What is inside:** the street with the full cast and the passers-by, the shop stops with doors, items and closed looks, the clothes, the cars and the camera, **and the time of day** (the grade, the lights, the closed shops: a street that is bright at 2 in the morning looks broken). **After the exit test, still in v0.4 as DEC-90 allows:** the season sets and the weather layers; until then the street is autumn in every month and the clothes already follow the world (R13), so a cold day shows coats under red trees.

## 11. Steps (each one concern, under about 400 changed lines where possible)

0. **Before this scene (v0.3, `platform/01` 10.2):** `host.world` and its tests; the farm house refitted to it with its golden hash and pictures unchanged; the dev kit's World panel. Merge PR 114 (CI on both runners, then the owner's word). The roadmap row and DEC-90 for v0.4 are done.
1. **Move** the colour module, the builders and `raster.js` to one shared place (a move, no rename; the picture hashes of both scenes unchanged).
2. **Measure** the memory plan with a stub scene (section 7) on both systems; the numbers go to `platform/05`; the table is corrected from them.
3. **The street as data:** shops drawn at their own origin, `streetLayout(order)`, corners, clear zones, five lamps and five trees, the three new shops from templates, the seamless hills (art; split in two or three PRs).
4. **The first slice, running on both systems:** `scene.json` (with the two weather grants, DEC-94), `index.js`, the options, the camera, the cars and the **five passers-by who only walk** (autumn, day, one outfit, no shop stops), in the dev kit and in the real app, with the contract test. It gives the **real numbers** for the memory (the walkers' frames), the glide frame time at 1080p and 4K, and the people in view (question 4), before most of the art is written. The pure rules start here (`camera.js`, `placeAt`, `carAt`, the simplest `outingOf`) with their tests.
5. **One shop stop, end to end:** the bakery and H1: the door opening and closing (the open doorway), the closed look, the item, the companion (the dog sits), `outingOf` with stops, hours and renormalised weights, the tests of 10 for them.
6. **The rest of the cast and the shops:** H2 to H8, the other doors, closed looks and items, the wardrobe and the five bands, umbrellas, hoods and hats, the board (art and tables).
7. **The world in the street:** time of day (the grade, the lights, the closed shops at night), which is in the exit test; then the seasons and then the weather, after it (section 9).
8. Polish, the measure again with the real art, the hand checks, the exit test (10.1).

## 12. Open questions for the owner (not decided here)

1. **`host.world`: answered.** DEC-93 (the owner, 2026-11-29; with `platform/01` 10.2, branch `world-module`) records it. It has its place in the v0.3 plan (`docs/STATUS.md`: the module, then the farm house refit, then the dev kit panel), and this scene starts after the refit.
2. **The dwell, the glide and the order of the eight shops** (R2, 4.4): 230 s, 40 s and `smoothstep` (from the Windows review: the peak speed), and the order of the table. The names of the three new shops are placeholders.
3. **Memory:** the estimate is about 49 MB (54 with lights and snow) against the farm house's 30. May the measure decide the target? May all eight tiles stay in memory if it fits, or is streaming wanted anyway?
4. **The numbers of people:** Few, Some and Many (0.4, 0.7, 1.0) and about 2.5 in view for "Some": judged by eye in the dev kit.
5. **Takeaway only, the dog sits outside, one parent waits with the stroller:** agreed? And the boy stays out of the shops in v1. (The Windows session agrees.)
6. **Clothes from the day's expected high** (R13), fixed for the outing: agreed, or should clothes follow the weather at the moment (more memory at changes, a coat change in the middle of the street)? (The Windows session agrees.)
7. **The speed of cars and walkers** (R8, R15), judged by eye.
8. **The glide: answered (the owner, 2026-11-29): `smoothstep`, 40 s, 15 fps.** Kept here so the reason stays (4.2: the peak speed). It is looked at again only if the 4K measure shows the peak of 7 px a frame is too jumpy.
9. **The camera "stays" stop:** the middle one (R19), or the first. (The Windows session says the middle.)
10. **The passers-by:** five looks as listed in 4.5, or others.
11. **The order of the steps** (11): the first slice before the rest of the art, as the Windows session asks. And **the exit test** (10.1): is the time of day inside it and the seasons and the weather after it?

## Appendix: the first concept picture (art only)

Status: a concept picture, not a scene. There is no `scene.json` yet, so the host does not list it, the contract test does not run it and nothing is saved. The owner asked on 2026-11-28 for "a shopping retail street", and for the first step to draw the street the way the farm house is drawn.

The picture: `street-autumn.svg` and `street-autumn-preview.png` (1600 x 900) in `mockups/`. Remake them with `npm run street:preview` (`scripts/street-preview.mjs`).

### What is in it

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

### How it is drawn (the farm house's way)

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

### Before the scene step (from the Windows review of PR 114, 2026-11-29)

These are for the PR that makes a scene of this picture, not for the concept:

- **One colour module.** `art/colour.js` is a copy of `scenes/farmhouse/art/colour.js`, and `art/draw.js` has the farm house's operation format with its own builders. When the scene gets an `index.js`, move `mix`, `darker`, `lighter` and `n` (and the builders) to one shared module in a PR of its own (a move, no rename), and let both scenes import it (backlog B-2 and B-3).
- **Memory.** The picture is 14 layers over 2400 x 1300: painted full size each is about 12 MB of RGBA, so 14 of them are 110 to 170 MB, against 250 MB on Windows and 375 MB on the Mac, and the farm house is already near its limit. Most layers are small (measured by the box of their operations: `cars` 4 % of the design, `curbside` 6 %, `outside` 8 %, `road` 13 %, `hills` 14 %, `people` 14 %; only `shops` is the whole picture). So paint each layer to its own bounding box, `sky`, `hills` and `road` at half the resolution, and count the textures before the first draft of `index.js` (`npm run measure:switch`).
- **The shape of the screen.** 2400 x 1300 is 1.846. A 16:9 screen fitted to the width at 1920 px is 1040 px tall, so 40 px of the 1080 are missing at the bottom, and a 16:10 screen is 160 px short. The scene's design says what fills it: a longer road, or fit to height and crop the sides.
- **The owner's call, not the code:** a dated line in `docs/DECISIONS.md` saying that the shop street is a candidate for the third scene (the art concept is merged, the scene waits for its version, id and name are not decided), and a place for it in `docs/STATUS.md`.

Done after that review: `people.js` uses the shared builders and the colour module's `n` (no private `round`), `DOORS` is in `layout.js`, a test keeps every operation inside the design, and a test holds one hash of the SVG (a change of the picture on purpose changes it, so change it in the same commit).

### Not done, on purpose

- No scene: no `scene.json`, `index.js`, record, menu or options. The contract is v0 until a third scene exists (`docs/platform/01`, section 8), and a scene is not built before the owner decides its version.
- No movement. People are drawn in one pose. The walkers are built from a stride phase and a direction, the car faces right, and the layers are separate, so walking, driving, falling leaves and the time of day can come later.
- The banh mi store, the third outdoor table and the shop list beyond five are for the next steps.
- All art is original, drawn here; nothing is traced from the three reference photographs, which were used for composition only.
