# Scene: Shop street (`shopstreet`)

Status: **design draft (W-93), nothing built.** The concept picture is PR 114, open when this was written (`README.md` in this folder: one October afternoon, five shops, drawn as lists of operations by pure modules). This document is what comes after it: the scene. **Version: v0.4** (the owner, 2026-11-28; v0.3 is the public preview, unsigned, with live weather, DEC-87). The roadmap (`platform/03`) still lists 0.4 as "open contributions", so the roadmap row and a dated DEC line are still to be written (section 12, question 1); until then this document is a plan, and a feature is not built before its version starts.

Naming: this is **scene 3 of the app**, a bundled scene (after the tank and the farm house). It is not "the third scene" of `platform/03` P6 and `00-2nddesktop-specs.md`, the small scene that proves contract v1 through Developer mode. The two are different things and the contract stays v0 until that one exists.

## 1. Summary and vibe

A one-way street of eight two-floor shops seen from the sidewalk, in front of low hills: boutiques, a cafe with outdoor tables, a bakery, a decor shop, a banh mi store, a restaurant and an ice cream shop. Lamps and trees stand along the kerb, cars pass slowly left to right on one lane, and people walk on the sidewalk in both directions: a young couple, an old woman with her Golden Retriever, young parents with a stroller, shoppers, and some who step out of a shop door or into one. **The camera pans along the street**: about four shops are in view, the view rests for a few minutes, glides to the next shops, and later comes back the same way, so the desktop slowly changes shops while life goes on.

**Tone:** warm, busy but quiet, like a good street seen from a bench. Nothing needs the player and nothing can go wrong. The first version is one October afternoon (the concept); seasons, time of day and weather come later (section 9).

**Not in the scene:** no shopping, no money, no names for people, no sound, no click targets in desktop mode.

## 2. The player's experience

- **First minute:** a lit autumn street with four shops in view, a car going by, people on the sidewalk. Nothing starts from zero: the people are already out in the street (section 4.3).
- **A normal hour:** the camera rests on a view for about four minutes, then glides for 25 seconds to the next, while the sky and the hills move slower than the street (parallax). Walkers pass each other, a mother steps out of the bakery, a car goes by now and then.
- **After a gap** (Win+D, the end of a meeting): the camera is where the clock says, the people are in new places, nobody is half-way through a door. Everything is a function of the clock, so nothing has to be caught up (R1, `resume(gapMs)` has nothing to do but repaint what was freed).
- **A wide or a narrow screen:** the view is fixed by height, the width follows the screen (section 4.2): more shops on a wide monitor, fewer in a window.

## 3. Interaction

- **Desktop mode: none.** Every setting lives in the Settings window (DEC-89); the tray has the scene's status line and the usual items. The scene has no one-shot action in v1.
- **Settings, from `scene.json` `options`** (the structure of `platform/01` section 11.2; the host draws them under "This scene"):

  | Id | Type | Values | Default |
  | --- | --- | --- | --- |
  | `camera` | choice | Moves along the street, Stays on the middle view | moves |
  | `people` | number | Few (4), Some (8), Many (12) | Some |

  A "Try it" preview (a `session` option) for the camera stop is a later nicety, not v1.
- **Window mode:** the same picture in a window, any shape. No clicks in v1.
- **Reduced motion** (`host.settings.reducedMotion`): the camera does not move (it stays as with `camera = stays`); people and cars keep walking and driving, since the host already lowers the frame cap to two thirds of the scene's `fps`.

## 4. Rules and state

There is **no record and no saved state**: everything is the clock (`host.clock`, UTC epoch, never `Date`), the seed (`host.seed`) and the options. `serialize()` has nothing to return.

### 4.1 Rules of the scene

"Owner" means decided on 2026-11-28; "proposal" means the owner can still change it (section 12).

| Id | Rule | Status |
| --- | --- | --- |
| R1 | **Everything is a function of the clock and the seed**: the camera, every walker and every car (position, stride, shop door). No timers, no state that grows. After a gap the scene is right at once; a test can pin any moment. | Owner |
| R2 | **Camera:** three stops along the street (the left end, the middle, the right end), visited in the order 1, 2, 3, 2, 1, ... **Dwell 245 s, glide 25 s** (ease in and out), so one round trip is 4 x 270 = **1080 s, 18 minutes**, which divides a day exactly (80 rounds): no jump at midnight. The phase is the UTC epoch time plus a seeded offset, **not the time since local midnight** (a change of daylight-saving time would move it by an hour and snap the camera, and a restart must not snap it back to shop 1). | Owner (the clock), proposal (the numbers; the epoch instead of local midnight is the Mac's change, for the reason given) |
| R3 | **Stops** are the fractions 0, 1/2 and 1 of the camera's travel (street width minus the view width), so they are right on any screen. If the view is as wide as the street the travel is zero and the camera does not move. | Proposal |
| R4 | **View:** 1100 of the 1300 design units of height are shown (units 200 to 1300, the bottom is the road), and the width follows the shape of the screen. The scale is screen height / 1100. | Owner (height, not shop count) |
| R5 | **Parallax:** sky and hills move at 0.3 of the camera, the street at 1. | Owner |
| R6 | **People:** a fixed number of seeded slots (the option, 4 / 8 / 12). Each slot walks a path that is a function of the clock (4.3). A walker is drawn only when its box meets the view. People keep to the sidewalk: **left to right in the near lane, right to left in the far lane** (keeping to the right, the lanes of the concept: near 986, far 944). Same-direction walkers that differ in speed have different offsets in their lane (at least 12 units) so that one passes the other, not through it. | Owner (simulated everywhere, drawn in view), proposal (lanes) |
| R7 | **Walking pace is a stroll:** 60 to 100 units a second (the group with the dog and the stroller at the slow end). A walker is **prerendered to 8 stride frames per kind** and flipped for the direction, never redrawn per frame. | Proposal |
| R8 | **Doors:** some slots start or end at a shop door (`DOORS` in `layout.js`): they step out of the door to their lane, or turn from the lane to the door and are covered by it. The rest enter and leave at the two street ends. Nobody appears or disappears inside the view. | Owner |
| R9 | **Street ends:** each end has a corner or a cross street (about 300 units wide, drawn as part of the street, section 5), so the camera never shows a building cut off at the edge and walkers and cars have somewhere to come from. | Owner |
| R10 | **Cars:** one lane, left to right only (the arrows on the road), seeded slots, 200 to 320 units a second (crossing the street in 15 to 22 s), at most two in the street at any time and never closer than 600 units. A car never stops and never interacts with a walker (they are never on the same plane: no crossing on the straight street). | Proposal |
| R11 | **Depth:** shops, then the cafe tables and pots, the cars, the walking lanes, then the planting line (lamps and tree pits), then crowns on top. People and the dog walk **behind** lamp poles and trunks, never in front (the concept's depth model, `street.js`). | Owner |
| R12 | **Shops:** eight, in the order of 4.4, each its own picture. Lamps and trees stand only in the **clear zones** of the fascia (no sign text behind them), five lamps and five trees along the street (the concept has 3 and 3 over five shops). | Owner (eight), proposal (order, counts) |
| R13 | **Camera option "stays":** the middle view, nothing moves except people, cars and falling leaves. | Proposal |
| R14 | **Pause** when the desktop is covered (the host's setting, default "Always pause"). Frame cap 15 fps to start, as the farm house (DEC-72), and the host's 30 fps cap in desktop mode. | Owner |
| R15 | **Autumn only in v1**, in the colours of the concept. The date-driven season and the rest of section 9 are later. | Owner |

### 4.2 The view and the camera: the arithmetic

The street is eight shops of 480 units (the five of the concept are 460 to 520 and are re-fitted to 480 where they differ by a few units, a layout change that the concept's picture does not need) plus a corner of 300 at each end: **W = 8 x 480 + 2 x 300 = 4440 units.** The view is V = 1100 x width / height.

| Screen | Shape | V (units) | Shops in view | Travel (W - V) | One glide (half of the travel) | Speed over 25 s |
| --- | --- | --- | --- | --- | --- | --- |
| Laptop, monitor | 16:9 | 1956 | 4.1 | 2484 | 1242 | 50 units/s |
| Laptop | 16:10 | 1760 | 3.7 | 2680 | 1340 | 54 units/s |
| Ultrawide | 21:9 | 2567 | 5.3 | 1873 | 937 | 37 units/s |
| Super ultrawide | 32:9 | 3911 | 8.1 | 529 | 264 | 11 units/s |
| A window | 4:3 | 1467 | 3.1 | 2973 | 1487 | 59 units/s |

On a screen 1080 px high one unit is 0.98 px (the screen height divided by 1100), so a glide is 36 to 58 px a second, **2.4 to 3.9 px a frame at 15 fps**: smooth. On a 4K screen the same glide is 1.96 times faster in pixels (4.8 to 7.7 px a frame at 15 fps): to be looked at on a 4K screen, and the frame rate is measured with the glide, not only at rest (section 7). The Windows session's first figures (4.8, 4.3 and 6 shops) are the ones for a view of 1300 units; with 1100 units they are 4.1, 3.7 and 5.3 as in the table. 1100 shows the roofs and drops 100 units of empty sky above them, so nothing is lost. The bottom of the view is the road, the least important thing in the picture, so a taskbar or a Dock that covers the lowest tenth of the screen hides only road (`host.safeArea` for the icon strip: signs may scroll behind the icons, which is normal).

**The camera function:** `cameraX(t, W, V, seed)`: `p = (t + offset(seed)) mod 1080`; the four phases (dwell at a stop, glide, dwell, glide back) give a stop index 0, 1/2 or 1 and a glide fraction `s = smootherstep(u)`; `x = travel * lerp(from, to, s)`. It is a pure function in `scenes/shopstreet/game/camera.js`, no Pixi, no clock reading.

### 4.3 People and cars: simulated everywhere, drawn in view

Every slot is a pure function `walkerAt(slot, t)`: the slot has a kind (couple, woman with the dog, parents with the stroller, a shopper with bags, two friends, a student, and so on; the first three are in the concept), a direction, a speed, a lane offset, a start (a street end or a door) and an end (the other end or a door), and a **period** (the walk, then a seeded pause out of the street). `x(t) = start + dir * speed * ((t + phase) mod period)` while walking, nothing while paused. So:

- the same places when the camera comes back, after a gap, in a test;
- nobody pops in inside the view: entries and exits are outside the street (beyond the corners) or inside a door;
- the cost is the slots in view, not the slots in the street.

A door walker's last 30 units of x are a fade into the doorway while the lane offset moves toward the shop line, drawn behind the door frame. Same pattern for cars (`carAt(slot, t)`): left to right only, entering at the left corner and leaving at the right corner; the car is one of two or three prerendered bodies.

### 4.4 The shops: eight, parameterised

The five of the concept stay as they are (their pictures; their x positions come from the order below). The three new ones are made from **shop-front templates** (wall, awning, fascia sign, window with an inside, door) with their own palettes and interiors, not three hand-written files, and the five become entries in the same table over time (never in the same PR as anything else). A shop is a pure function `shop(spec, x) -> operations` at its own origin, and `streetLayout(order)` places them: today `shops.js` draws at absolute x, a refactor that comes with the first step of section 11.

Proposed order along the street, left to right (the driving direction), so that every view of four has a fashion or decor shop and something to eat:

| # | Shop | Kind | Note |
| --- | --- | --- | --- |
| 1 | Maison Rose | boutique | concept |
| 2 | Golden Crust (name proposed) | bakery | new: bread in the window, a striped awning in warm tones |
| 3 | Luma Cafe | cafe | concept; the three outdoor tables of the first request are the concept's two plus one (small thing, step 3) |
| 4 | Oak & Ivy | boutique | concept |
| 5 | Hearth | decor | concept |
| 6 | Banh Mi Lan (name proposed) | banh mi store | new: a narrow front, a baguette sign, a stand outside |
| 7 | Bistro Nora | restaurant | concept |
| 8 | Little Scoop (name proposed) | ice cream shop | new: pastel colours, a cone on the sign |

The views at 16:9 are then shops 1 to 4, 3 to 6, 5 to 8 (the Windows session's plan: views 1 to 4, then 3 to 6, then 5 to 8, and the same way back), with the corner at the end stops. Names are not final; the lettering module draws capital letters, digits and `&` today.

## 5. Look and sound

**Layers, back to front** (the concept's 14 plus the corners; every state a function of the clock; the **grade** over everything is for later, section 9):

1. Sky: a gradient (a tiny strip stretched) and a few soft clouds; parallax 0.3.
2. Hills: two rows, as a **seamless tile** repeated horizontally (parallax 0.3), so that any screen width is covered with no wide texture. The concept's hills are not seamless: making them so is an art step with a new hash.
3. Shops and corners: **one texture per shop** (480 x 1300) and per corner (300 x 1300).
4. Sidewalk strip, road strip (half resolution; one lane, the arrows) and the ground leaves (half resolution, a soft carpet).
5. `outside`: cafe tables and chairs, pots, pumpkins, menu boards, the stand of the banh mi store.
6. People (sprites from the stride frames), dogs and strollers with them, then `curbside` (bench, bin, bike rack, lamp bases), the lamps, the trunks, cars, crowns (the depth of R11), falling leaves.

**Art:** all drawn here as lists of operations by pure modules (`draw.js`, `raster.js`, as the farm house), painted once to textures; original, no downloaded assets, the style of the concept (soft flat colours, no outlines). Use the pictures of the concept as they are; the new shops, the corners, the seamless hills and the eight-frame walkers are the new art, each in its own PR with its own hash.

**Sound:** none.

## 6. What it needs from the platform

| Need | Why |
| --- | --- |
| Manifest | `id: shopstreet`, `fps: 15`, `capabilities: { data: [], place: null, net: null }` (nothing in v1), `budget.memoryMB` from the measure (section 7), two `options` (3) |
| `host.clock` | the only time source: the camera, the people, the cars (R1); a manual clock for tests |
| `host.seed` | the seeded slots and the camera offset |
| `host.safeArea` | the icon strip and the taskbar or Dock (4.2) |
| `host.settings.reducedMotion` and `onSettings` | R2 |
| `resume(gapMs)` | repaint what was freed; no catching up |
| Shared art code | one colour module and one set of builders for both scenes (backlog B-2, B-3): `scenes/shopstreet/art/colour.js` is a copy of the farm house's. **A move in a PR of its own, no rename**, before `index.js` |
| Nothing new in the host | scene 3 is the first scene with no data, no record and no place, and it tests the contract in that shape (the contract test with `reducedMotion`, with and without a gap) |

## 7. Budget and performance

**Memory is the first rule.** One layer of the whole street is 4440 x 1300 x 4 = **23 MB**, and the concept has 14 layers: painted full size, they would be 110 to 170 MB against 280 MB (Windows, DEC-73) and 375 MB (macOS, DEC-63) for the whole app, with the farm house already near its limit. So each layer is painted to its bounding box, sky, hills and road at lower resolution, and the shops one texture each. An estimate at one texel per design unit (to be replaced by the measure):

| Texture | Size (box, resolution) | MB |
| --- | --- | --- |
| Shops, 8 tiles of 480 x 1300 | 2.5 each (drawn ahead during the dwell, one tile a frame) | 20.0 |
| Corners, 2 of 300 x 1300 | 1.6 each | 3.1 |
| Sidewalk strip | 4440 x 230 | 4.1 |
| Ground leaves | the sidewalk strip at half resolution | 1.0 |
| Road strip | 4440 x 210 at half resolution | 0.9 |
| `outside`, `curbside` | the concept's 8 % and 6 % of a layer, scaled to the street | 3.4 |
| People | 8 kinds x 8 frames, about 1 MB a kind | 8.0 |
| Trees (3 crowns, 1 trunk), lamps, cars, falling leaves | sprites | 3.5 |
| Sky, hills (tile) | strip and tile | 1.1 |
| **Total** | | **about 45** |

The farm house's target is 30 MB over the empty host. The estimate is **over that**, so the order of levers, each measured before the next: (1) shops streamed (only the tiles in view and the next one are alive, freed after the glide: saves about 5 MB at 16:9 and nothing on an ultrawide); (2) fewer walker kinds or 6 frames; (3) shops at 0.75 texel per unit if the loss cannot be seen at 1080p (it is flat art; at 4K every texel is already shown at about two pixels, a cap of one texel per unit, as the farm house's resolution cap). If it still does not fit, the answer is less art, not a higher limit. The Windows session's lines about this are in `Re M-19` and in the README's "Before the scene step".

**Before the first draft of `index.js`:** `npm run measure:switch` on a stub scene that only allocates the textures of the table (the farm house's section 7 did the same), on both systems: RSS and `phys_footprint`, the WebGL figure, the time to paint one shop tile (one tile a frame must fit the frame; if a tile takes longer than about 50 ms it is split), the 20-switch run, and the frame time **during a glide**, not only at rest. The numbers go to `platform/05`, and the budget in `scene.json` comes from them.

- Frame rate: 15 to start; the glide is the place to look at 20 (a faster glide costs memory nothing, only CPU and battery); measured on an integrated GPU at 4K as well as at 1080p.
- The camera, the people and the cars are arithmetic on a few dozen numbers a frame; the cost is the sprites in view (the shops are moved as textures, not redrawn).
- The covered scene is not drawn at all (the host's default).

## 8. Offline behaviour and privacy

None needed in v1: no network, no place, no data. Nothing leaves the machine, and the scene declares no capability. When weather arrives (section 9) it uses `weather@1` and the host's consent flow of DEC-88, the way the farm house does, and says "Simulated weather" when it has none.

## 9. Later: what the structure must allow now

Not the first scene step (a feature is not built before its version starts), but the design leaves room, the farm house's way. Each item below is a **function of the clock and the seed**, not a timer; the structure now is what makes it cheap later:

| Later | What it needs from the structure now |
| --- | --- |
| **Seasons and months** (the concept is one October afternoon) | colours of the trees, ground leaves, hills, pumpkins and mums come from a palette function of the date (`season(date, latitude)` as in the farm house), so the **seasonal pieces are separate layers** (crowns, trunk pits, ground leaves, falling leaves, `outside` items) that are repainted when the palette moves a step, one layer a frame; the shop tiles do not depend on the season, so they are painted once |
| **Weather** (simulated, and live through `weather@1` from v0.3) | a wet-ground tint over the sidewalk and road, rain as a capped number of particles, fewer walkers and umbrellas as an extra set of stride frames, awnings keep their colours; the weather is read from `host.data` in the farm house's way and never changes the shop tiles |
| **Time of day** (day, evening, night: lit windows, open and closed shops, lamps at dusk, fewer people at night) | a **lights** layer of window and lamp glows (additive, drawn over the shop tiles, estimated at about 3 MB with a box per window), the **grade over everything** as one full-screen tint with no texture of its own, the density of walkers as a function of the hour (the `people` option is the maximum), shops with a seeded "open" window per hour |
| **Small things that follow the clock** (birds chasing across the sky as in the farm house R23, a bus now and then, a dog that stops at a lamp) | each is one more sprite slot with a path that is a function of the clock; nothing in the camera or the lanes assumes the slots are only people and cars |

What these need from the platform is what the farm house already uses: `host.time` for the date, the sun and the hour, and `weather@1` (v0.3). The camera, the people and the cars need only `host.clock` and `host.seed`.

## 10. Tests

- **Camera, with the manual clock at fixed moments:** the three stops, the glide is monotone and smooth (the largest step between two frames is below a threshold, over a whole day at 1 s steps, across midnight and across the two daylight-saving changes), the round trip is 1080 s and divides the day, the camera does not move when the view is as wide as the street, and "stays" pins the middle stop. The table of 4.2 as a test for five screen shapes (V, shops in view, travel).
- **People:** the same place for the same time (a pure function); no pop at the edge: every entry and exit of a slot lies beyond the corners of the street or inside a door frame, so it is outside every possible view; no walker on a road lane and no car on the sidewalk; the opposite directions use their lanes, same-direction walkers that differ in speed differ in offset by at least 12 units; no car within 600 units of another; at most two cars.
- **Depth:** walkers are drawn before the lamps and trunks (the layer order test of the concept stays); no lamp or trunk stands over a sign's text box (the clear zones, R12), checked from the shop specs.
- **Shops:** every template draws, every operation is inside its tile, no pure black or white (the concept's tests, per tile), the order table has eight different ids.
- **Golden:** the SVG hash of the whole street at a fixed clock for each of the three camera stops, as the concept's one hash and the farm house's golden hash; a change of the picture on purpose changes the hash in the same commit. The golden hash of the fish tank is untouched.
- **Contract:** the scene contract test, with `reducedMotion` on, after a gap of an hour, with both `people` values at the ends, and the capability test (the manifest asks for nothing).
- **Dev kit:** a time slider for the camera (`npm run dev:scene -- shopstreet`), and a way to pin a stop.
- **Hand checks on both systems:** the glide on a 4K screen, the icon strip next to the street (Windows left, Mac right), the Dock and the taskbar over the road, the first minute after a start.

## 11. Steps (each one concern, under about 400 changed lines where possible)

0. Merge PR 114 (CI on both runners, then the owner's word). The owner names the version (done: v0.4) and a DEC line and the roadmap row are written (question 1).
1. **Move** the colour module, the builders and `raster.js` to one shared place for both scenes (a move, no rename; the farm house's tests and its picture hash unchanged).
2. **Measure** the memory plan with a stub scene (section 7) on both systems; the numbers go to `platform/05`; this document's table is corrected from them.
3. **The street as data:** shops drawn at their own origin, `streetLayout(order)`, the corners, the clear zones for lamps and trees, five lamps and five trees, the three new shops from templates, the seamless hills; the new hashes (art; split in two or three PRs by what changes).
4. **The pure rules, no Pixi:** `camera.js`, the walker and car slots, the door paths, with the tests of section 10.
5. **The scene:** `scene.json`, `index.js`, the stride frames, the options, the contract test; bundled behind the scene list of the tray; run on both systems.
6. Polish and the measure again with the real art; the hand checks.

After 6: seasons, time of day, weather and the small things (section 9), each when the owner says.

## 12. Open questions for the owner (not decided here)

1. **The version.** The owner said v0.4 (v0.3 = the public preview, unsigned, with live weather). In `platform/03` and DEC-87 **0.4 is "open contributions without a store"**. Does the shop street join that version, or does it come first and open contributions move to 0.5 (and the signed release to 0.6)? Either way a dated DEC line is needed, and `platform/03`, `docs/STATUS.md` and the 0.4 row follow; the next free number is checked on origin first (DEC-89 was the last when this was written). The Mac does not write it before the owner answers.
2. **The dwell, the glide and the order of the eight shops** (R2, 4.4): 245 s and 25 s, and the order of the table. The names of the three new shops (Golden Crust, Banh Mi Lan, Little Scoop) are placeholders.
3. **Memory:** may all eight tiles stay in memory if the measure says the street fits, or is streaming wanted anyway (it saves little on an ultrawide screen)? And the target: 30 MB over the empty host as the farm house, or a number the measure justifies?
4. **Weather and the other later things:** does the first street step (v0.4) stay autumn and dry, with weather, seasons and time of day only after it, or is simulated weather part of v0.4 since the host has `weather@1` from v0.3?
5. **The speed of cars** (200 to 320 units a second is a slow street, chosen to stay calm) and **the pace of walkers** (60 to 100): to be judged by eye in the dev kit. A faster street is busier; the simpler and quieter option is the default.
6. **The glide at 4K:** 15 fps or 20 for the glide only, decided after the measure.
7. **The camera "stays" stop:** the middle one (R13), or the first.
