# Scene: Fish tank (`fishtank`)

Status: the first scene and the default one. Decision DEC-71 (2026-11-28): fish have no names and no fullness, and a fish can eat at any hour up to a daily limit. This document is the master design of the scene; the short overview in `docs/scenes/fishtank.md` points here. Platform documents: `docs/platform/01` to `03`. The contract gaps are in `docs/platform/01` section 13, point 4.

> **Reef update (DEC-120, 2026-12-08), built in five pull requests.** Where this page differs from DEC-120, DEC-120 wins until the page is edited by the pull request that builds the part: **art and decor** (staghorn, sea fan, two rocks, two weeds, a grey far background; no brain or table coral), **fish** (clownfish, blue tang, angelfish; 4 at the start), **crab** (scenery on the sand, claws never raised), **feeding** (no floating pellets, no stash; flakes; still 2 meals per fish in 24 hours). The plan is `implementation-plan/fishtank-reef.md`.

> **3D fish and a stingray (DEC-121, 2026-12-13).** The three species are shapes with depth that turn in arcs, and a small stingray joins the crab as scenery. Sections 3, 5, 9 and 10 say so; where an older line differs from DEC-121, DEC-121 wins. The plan is `implementation-plan/fishtank-3d.md`.

## 1. Summary and vibe

A small, calm aquarium on the desktop. Fish swim, bubbles rise, food sinks, and the player looks after the fish from the tray menu about once a day. Nothing dies, there are no scores, no streaks, no names, no notifications. When a choice is unclear, the calmer, simpler, quieter option wins. **This calm is the tank's own identity, not a rule of the platform.**

- Ambient first: good to look at even if the player never clicks.
- No pressure: missing a day only means the fish grow a little later.
- Quiet: no sound on its own; nothing takes focus or asks for attention.
- Little effort: about a minute a day.
- Gentle with the computer: low CPU and memory.

## 2. The player's experience

- **First minute:** the scene opens in a window with four small fry (the first of a random species, the others not of the first), and a short hint in the window that the tank can be moved onto the desktop from the tray icon. The hint stays until the first successful feed.
- **A normal day:** open the tray menu, choose Feed everyone, and watch each fish take a flake of food. A fish takes two meals a day, so choosing Feed everyone again later (or at once) gives each fish its second; after that the rest of the day is just watching. Nothing waits for the player and nothing has to be collected (DEC-120).
- **After a week away:** nothing has piled up; the fish are drowsy (slower, low in the water) but fine, and recover at the first meal. Nothing is lost.
- **Growth:** a fry becomes a juvenile at 100 points (5 meals) and an adult at 400 points (20 meals); the size grows smoothly between them, the colours change at the stage thresholds, and a short burst of bubbles marks a new stage. Every 12 meals fed to the tank give an egg, and a hatched egg is a new fry, up to 8 fish.
- **What the player never sees:** a fish's name, a hunger bar or a "hungry" count. The fish are told apart by species, size and colour.

## 3. Interaction

**Desktop mode** takes no clicks and shows no HTML; everything is in the tray menu (`menu.js`, built from `getSummary()`):

| Item | What it does |
| --- | --- |
| Status line | "The fish can eat · An egg is waiting"; "Nothing to do right now" when neither is true |
| Feed fish | drops one flake just under the surface above the fish that has waited longest since its last meal |
| Feed everyone | one flake for each fish that may still eat, the one that has waited longest first, one flake about every 2 seconds; it ends when every such fish has had one (a second choice gives each fish its second meal); while it runs the item is Stop feeding |
| Hatch egg | only while an egg is waiting |

An item that cannot be used is a grey line that says why: "The fish have eaten enough for today", "An egg is waiting (the tank is full)". When the tank is not visible, an action changes the numbers at once without animation.

**Fish react to the pointer in both modes.** In desktop mode the host reads the pointer position from the system about 10 times a second while drawing (`pointer(x, y)`); in window mode it comes from the window. About 6 in 10 fish are curious (they swim slowly toward the pointer and hover about 40 units away; they give up after 8 seconds, or when the pointer has been still for 3), the others are shy (they swim away, faster when the pointer is fast). A fish notices the pointer within 120 units if it moved in the last 2 seconds, and after reacting it ignores the pointer for 20 seconds. A fish going to eat ignores the pointer. Whether a fish is curious or shy comes from its seed. Reactions change no game numbers.

**Window mode only (clicks).** A click goes, in this fixed order, to an egg (it hatches), a fish, the stingray, a crab, then the water.
- A fish wiggles for half a second. Nothing else happens: no label, no name.
- A crab scuttles away from the click to the nearest wall (DEC-120); it changes no game number.
- The stingray takes off from the sand, away from the click (DEC-121); it changes no game number.
- The water drops a flake for the nearest fish that may still eat (the way it has to swim for flakes it already has queued counts); nothing happens on the sand.
- The window's HTML (`ui/hud.js`, mounted in `host.ui`) holds a toast line that fades after 2 seconds and the first-launch hint. Messages: "The tank is full", "The fish have eaten enough for today. Come back later!".

**Edit mode** (moving decorations) is a later platform feature and not part of the tank.

## 4. Rules and state

All game numbers are in `game/config.js`; the visual numbers (bubbles, sway, decor, swimming, pointer) are in `view/visualConfig.js`. The rules in `game/rules.js` are pure functions of a state and a time; every action returns `{ ok, state }` or `{ ok: false, reason }` and never changes a state in place. The economy is committed when a flake is **dropped**: animations show it but never decide it. The clock rule holds: nothing reads `Date.now()`; time comes in as an argument from `host.clock`.

| Rule | Value |
| --- | --- |
| Growth per meal | 20 points |
| Stages | fry 0 to 99, juvenile 100 to 399, adult 400 and up (growth stops); the stage is derived from the points and never stored |
| Size | 50% of the adult size at 0 points to 100% at 400, smooth |
| Meals | **a fish may take at most 2 flakes in any 24 hours** (`meals.perFishPerDay`, `meals.windowMs`), at any hour; there is no fullness level and no hunger; food is never limited, never collected and never stored (DEC-120) |
| Drowsy | no food for more than 36 hours (a never-fed fish counts from its creation); recovers at the first meal; fish never die |
| Egg | one for every 12 meals fed in total; waits while 8 fish are in the tank |
| Start | 6 fry, the species in turn: two clownfish, two blue tangs, two angelfish (DEC-122) |
| Species | clownfish, blue tang, angelfish (DEC-120; the tetra and the guppy are retired, their fish are given a new species and keep their growth) (`data/species.json`): length, swim speed, depth band, a colour set per stage |

**A meal.** `feed(fishId)` fails with `unknown_fish` or `enough_today` (the fish already has 2 meals in its last 24 hours). Otherwise the fish gets 20 points, its time of this meal is added to `mealsAt`, `lastFedAt` is set and `totalFed` goes up. A meal leaves `mealsAt` 24 hours after it was taken; a fish therefore never has to wait for a particular hour, only for its oldest meal to age out. The flake then sinks for about 6 seconds from the top to the sand, swaying a little, and the fish it was given to heads for where the flake will be, turns, opens its mouth and eats it before it reaches the sand; no other fish takes it. The points are shown when the flake is eaten, and flakes eaten out of drop order never move a fish's growth backwards. If no fish may eat, no flake is dropped.

**Who gets a flake.** Click on the water and Feed fish differ: a click gives it to the nearest fish that may eat; the tray gives it to the fish that has waited longest since its last meal (or since it hatched), because the player cannot aim from the tray.

**Time.** Everything that changes over time is computed from `host.clock`, never from the sum of frame times: the meals that have aged out, drowsiness, and the catch-up at the next start. A once-a-second tick settles the numbers. A clock that goes backwards re-anchors to now.

**Edge cases.** The app closes while a flake is still sinking: the meal already counts (the economy is committed at the drop), so nothing is lost or repeated. The window is resized while food sinks: the flake and the fish keep their relative positions and the fish still eats it. A very small window gets fewer bubbles (the number scales with the window's area). The computer sleeps and wakes: drawing resumes and the next tick settles the meals and drowsiness that changed meanwhile. A tray action while the tank is covered or paused changes the numbers at once, without animation. In desktop mode the desktop icons are drawn over the fish, which is expected; if the player hides the icons the whole tank shows, and the tank stays on top of the system wallpaper if that changes.

**Pacing.** Food is never short, so the daily limit (2 meals per fish in 24 hours) sets the pace. It is held by `tests/pacing.test.js` and checked with `npm run sim` (30 days, several visit patterns): a visit gives every fish the meals it may take now (two presses of Feed everyone); a player who visits daily at the same hour sees juvenile fish at visit 3 and adults at visit 10; with 6 fish at the start the tank reaches 8 fish by about day 2 (the egg rule is unchanged, DEC-122); one who visits at a different hour each day needs 15 or 16 visits for adults (the test allows 17); one who visits every 12 hours still feeds each fish 2 meals a day at most; one who presses Feed everyone only once a day gives each fish one meal and takes about twice as long; a player who never visits gets no growth and no eggs; visiting every 3 days still makes progress, only slower.

**Record** (`records/fishtank.json`, `schemaVersion` 1, written through `host.record`; the id and the version never change, so the owner's saved tank always loads):

| Part | Fields |
| --- | --- |
| `localPlayerId` | a random id (a leftover of the old online plan; only the rules and the repository touch it) |
| `tank` | `totalFed`, `eggsClaimed`, `decorSeed`, `hintShown` (the old fields `floatingPellets`, `pelletsUpdatedAt` and `stash` are dropped silently when an older record loads) |
| `fish[]` | `id`, `species`, `seed`, `growthPoints`, `mealsAt` (up to 2 epoch times), `lastFedAt`, `createdAt` |

Loading repairs a damaged record field by field (clamps counts, gives an unknown species a known one, drops a fish with a duplicate id, adds the first fry if none is left), keeps a copy of the original before a repair is saved, and refuses to overwrite a record written by a newer version (the tank then shows a fresh, unsaved tank and says so in window mode). A record from before DEC-71 loads: the fields `name`, `fullness` and `fullnessUpdatedAt` are dropped without a message, and a fish with no `mealsAt` has no meals counted. A test build can change a few numbers through `tuning.json`; each has a range (`applyTuning` in `config.js`).

**Dropped from the old plan:** accounts, saving on a server, friends, visiting other tanks, hearts, Explore, names, fullness. The tank is one player on one computer.

## 5. Look and sound

**Layers, back to front (the order does not change between versions):** `background` (the water gradient: lighter at the top, `#9be8e4` to `#14507c`; the far reef: grey rocks and corals, DEC-120), `water` (surface, light shafts, back decor, haze, sand, floor light, shadows, bubbles, fish, flakes, crabs and eggs, front decor), `sandLip`, `depthShading`, `ui`. Light from the surface (`view/Light.js`, DEC-121) is in two of them: a few faint slanting shafts that drift (`shafts`) and a slow net of light on the sand (`floorLight`), both drawn by shaders from the scene's own time, so they stand still while the tank is paused. The surface, shadows and depth shading are empty until Phase 2 fills them. Everything in `water` is one container so that one ripple filter can cover it later.

**Decor.** Weeds and corals sway (tops move more than bases); rocks and sand stay still. The layout comes from the tank's seed: slots are made for the widest tank and a narrower one uses the first of them, so nothing moves when the window changes shape, and a wider tank only adds slots (about 6 at 3:2, up to 14 at 32:9). The first slots are fixed in kind (a rock, a coral, a weed), so every tank has all three; each item is in the back row (paler and bluer, under one veil of water colour) or the front row. Bubble chains rise from two to four spots on rocks and corals (5 to 12 bubbles, then a pause of 4 to 15 seconds), wobble, grow by 20% and pop at the surface.

**A 3D rock (DEC-123, planned, not built into the tank yet).** One rock with depth takes the place of the flat decor: two openings, corals, sponges and a few dull weeds fixed in the stone, gray rocks far behind. Fish go round it and through it, and the nearer of fish and stone hides the farther. The plan is `implementation-plan/fishtank-3d-rock.md`; what each piece is and where to change it is `docs/scenes/fishtank-cast.md`.

**Fish** (`view/Fish.js` says what a fish does, `view/fish3d/` draws it, DEC-121) are solid shapes made in code: one mesh per species, bent and turned by a vertex shader and coloured per pixel (pattern, scales, fin rays, eyes; no textures), tinted from a palette per species and stage. The tail beats from side to side, more at the tail, faster when the fish swims faster, bigger after a meal. A fish does not flip: it turns in an arc through the depth of the tank (`fish3d/heading.js`, pure), looks a little smaller and hazier farther back (at most 15%), and the nearer of two fish hides the farther. The body tilts up and down by up to 25 degrees. A wandering fish picks a new spot in its species' depth band every 4 to 10 seconds, keeps a little apart from the others and away from the walls. A fish that has a flake queued turns more sharply and swims to where the flake will be at 1.4 times its normal speed, and faster, up to 3.2 times, to catch one that is about to land; it eats when its mouth is within reach, with a small wiggle, a swell, and two or three bubbles. A drowsy fish swims at 55% speed and stays in the lower third. A hatched fish fades in where its egg lay. Fish are drawn in front of or behind decorations by the layers, not by their depth.

**Stingray** (`view/Stingray.js`, `view/rayWalk.js`, DEC-121). One small blue-spotted stingray lies on the sand in front of the crab's ground, rests for 4 to 12 seconds, then swims to another place with a wave along its wings, climbing and diving through the lower and middle water with its nose up or down (DEC-122), and comes down to rest again. It is scenery: not saved, fed or counted, and it changes no game numbers.

**Food and eggs.** Flakes are small and pale; they sink slowly, swaying, and a fish eats each before it reaches the sand. Up to four eggs are drawn on the sand; the rest wait. A hatch makes a few bubbles.

**Art:** the fish, the stingray and the crab are drawn by code at run time (`view/fish3d/`); the rest is original SVG drawn in this project (14 files in `art/`), rendered by `npm run assets` into one atlas; rocks, corals and weeds come from a generator script whose output is committed; the sand texture is made in code. The style guide is `docs/art-style.md`. Stage colours are easy to tell apart, and depth shading never exceeds 15% on fish.

**Sound** (`sounds.js`): three short, quiet sounds in one key (D major pentatonic, 500 Hz to 1.5 kHz, since laptop speakers do not reproduce much below that), synthesized in code from recipes for the host's sound engine: a splash (food lands), a pop (kept in the recipes, not played since DEC-120) and a chime (a new fish). They play only as an answer to a click or a menu action; the feed loop and the tick make no sound, and a test checks that.

**Phase 2 effects (planned; of these only the shafts and the light on the sand are built).** From the old specification, kept here because the numbers are the design:

- **Water and light:** a ripple and shimmer over the `water` container (the only full-area filter); soft light shafts slanting from the surface, brightest at the top, whose width and brightness change over a cycle of 10 to 30 seconds; slow moving light patterns on the sand and on the upper faces of rocks and corals; a bright, softly waving surface line seen from underneath; a faint shadow under each fish, smaller and lighter the higher the fish is. Depth shading exists already (never above 15% on fish).
- **Fish life:** every 10 to 30 seconds (random) each fish lets out 1 to 3 small bubbles from its mouth, bigger from bigger fish.
- **Day and night** from `host.time` (the computer's local time): day about 07:00 to 18:00 is bright with warm shafts, 18:00 to 20:00 and 05:00 to 07:00 blend, night 20:00 to 05:00 is darker and bluer with dim cool shafts and softer floor light. Changes are gradual and updated about once a minute, fish colours stay clear at night (the same 15% limit), and no game timer, growth or drowsiness ever reads it. A menu item "Day/night lighting" (on by default) keeps the tank in daylight.
- **Crabs (DEC-120):** one crab, or two (decided from the decor seed, so a tank has the same ones on every launch). It is drawn as a shape with depth, like the fish (DEC-122): a shell, eyes on stalks, two claws held low that open now and then, and eight jointed legs that step in turn as it walks, a foot that is down staying where it is on the sand (`view/fish3d/crabShape.js`). A crab is scenery: not saved, named, fed or counted, it ignores food, fish and the pointer and changes no game numbers. It walks sideways far back on the sand, in front of the back-row decor and behind the stingray and the fish, in bursts of 0.8 to 1.6 seconds with rests of 2 to 8 seconds, and turns round at the sides (`view/crabWalk.js`, pure; `view/Crabs.js`). Its claws are never raised (a walking crab does not raise them). A click on it (window mode) makes it scuttle three quick steps away from the click; it has no tray item, because it is not a game action. A click goes to an egg first, then a fish, then a crab, then the water. Snails (planned before DEC-120) are not built.
- **Reduced effects** (a host setting): turns off the ripple, the moving light and the surface wave, and cuts bubbles to a third; fish, shadows, food, day and night, pointer reactions and everything the player does stay the same, and the budgets of section 7 still hold. If time gets tight, cut fish shadows first, then the surface wave.

## 6. What it needs from the platform

| Need | Why |
| --- | --- |
| Capabilities | **None.** No network, no data kinds, no place; it needs no consent dialog |
| `host.clock` | every time-based rule |
| `host.rng` (to become `host.seed`) | the species, seeds and ids of new fish; `Math.random` only for effects |
| `host.record` | the saved tank |
| `host.art` | the atlas, loaded and uploaded by the host (`docs/platform/01` section 13, point 4a) |
| `host.sound` | `define` and `play` for the three sounds |
| `host.ui` | window mode only: the HTML over the canvas |
| `host.settings.options`, `onOption` | the player's preferences from "This scene" in Settings: `bubbles` (Normal, Fewer, Off) and `followPointer` (on by default). A look only, saved by the host in `settings.json` (not in the tank's record), applied at once to the running tank |
| `host.options`, `host.tuning` | measurement and test switches (`DESKTOP2_SCENE_OPTIONS`, for example `{"fish":8}` gives a mixed tank that is never saved; `dev` shows the development panel) |
| `pointer(x, y)`, `click(x, y)` | pointer reactions in both modes; clicks in window mode only |
| `status()`, `menuItems()`, `onMenu(id)` | the tray menu |
| Not built yet | `resume(gapMs)`, `host.safeArea` (the layout already takes a `usable` area), `host.time`, `onSettings` (reduced motion), `migrate` exported from `index.js` (it exists inside the repository), the manifest fields of contract v0 (see below) |

The manifest today is `{ id, name: "Fish Tank" (was "Tank" until DEC-83), version, author: "Fish Tank", license, schema: 1, atlas: "fishtank", options: [bubbles, followPointer] }`. **Options:** two, both only a look. `followPointer` (default on): Off makes `setPointer` do nothing and forgets the pointer at once, so the curious and shy fish wander as if no pointer were near (the pointer is still read by the host in desktop mode; clicks are not affected). `bubbles` (Normal, Fewer, Off; default Normal). Fewer makes each bubble chain a third as long (at least one bubble), Off stops the rock and coral chains and the bubbles of an eating fish or a hatching egg, and clears the ones on screen; nothing in `game/` reads it. Game numbers (pellets, growth, meals, eggs, the number of fish) are never options. The farm house's has more (`summary`, `fps`, `capabilities`, `budget.memoryMB`). Still to add for the tank: a `summary` ("A calm aquarium. Feed the fish once a day and watch them grow."), `fps` 30, empty `capabilities` (no consent dialog: the point of keeping it the default scene), `budget.memoryMB` (the tank adds about 29 MB over the empty host on Windows and 36 to 43 MB on the Mac, `platform/05` section 3.1; the field takes one number, so which one is open), a real `author` (`Fish Tank` is not a person) and a `thumbnail` (640 x 360, at most 150 KB, made with `npm run shot`; it needs a WebP encoder, which is not a dependency).

## 7. Budget and performance

Measured in the old project, 8 fish, one hour (`docs/platform/05`):

| | Windows | macOS |
| --- | --- | --- |
| Desktop mode, memory (whole app) | 229 MB (empty host 196; the tank costs about 33) | 328 to 339 MB (empty host 258 to 264; the tank about 70) |
| Window mode, memory | about 220 MB (empty host 172) | 294 to 303 MB |
| Desktop mode, CPU and frames | about 0.6% of a core, 30 fps | about 1.2%, 30 fps |
| Start (first frame) | not recorded | 290 to 370 ms |

The platform limits are 250 MB on Windows and 375 MB on macOS (DEC-63), 30 fps in desktop mode, and drawing stops when the desktop is covered (by default). Memory work that mattered: no multisampling in desktop mode (about 70 MB less), a drawing cap of 1600 x 900, the decoded atlas closed once it is on the graphics card, gradient textures made once and not on every resize, no garbage made per frame in the fish update. The tank asks for 30 fps in desktop mode and 60 in an active window. Removing names and fullness changes none of these. The 3D fish and the stingray (2026-12-13, Windows) add about 6 MB in desktop mode (231 to 237 MB with the default tank, 238 MB with 12 fish, against the 280 MB limit of DEC-73); the Mac is not measured yet.

## 8. Offline behaviour and privacy

Fully offline. No data leaves the computer. The record is a local file in the data folder; the tank has no network capability and holds no personal text (there are no names).

## 9. Code map

```
scenes/fishtank/
  scene.json       the manifest
  index.js         create(host): the one entry point; builds repository, scene and HUD; returns the scene object
  menu.js          tray status line and items (pure)
  sounds.js        the three sound recipes
  game/            PURE: no Pixi, no DOM, no Node
    rules.js         the rules (feed, hatch, settle, summarize)
    config.js        the game numbers and the tuning ranges
    repo/            TankRepository.js (the interface), LocalTankRepository.js (state, saving, repair, migrate)
  view/            everything drawn with Pixi
    TankScene.js     layers, update loop, clicks, drop and feed logic
    Fish.js (what a fish does) Food.js Egg.js Bubbles.js SwayMesh.js
    fish3d/          how a fish turns (heading.js) and is drawn (shapes, skins, shader, Body3D.js); the stingray's shape
    Stingray.js      the stingray's mesh; rayWalk.js (pure) says where it goes
    layout.js backdrop.js Light.js palette.js pointer.js steering.js textures.js visualConfig.js
  data/            species.json, decor.json
  ui/              hud.js, hud.css, devPanel.js (window mode only; the dev panel needs the `dev` option)
  art/             SVG sources; gen-reef-art.mjs (with art-gen/) makes the rocks, corals, weeds and the far reef
  tests/           see section 10
```

ESLint keeps `game/` free of Pixi, the DOM and Node. The rule is a glob over `scenes/*/game/`: when a folder moves, change the glob in the same PR, or the protection stops silently.

`art/`, the generator and the split of `tests/` into `unit/` and `e2e/` are still flat; regrouping them is a PR of its own, after the golden hash and the pictures are checked.

## 10. Tests

- The **golden state hash** (`tests/golden.spec.js`): a scripted session (three drops, Feed everyone, six hours on the clock, hatch if an egg waits) and 900 `update` steps with a fixed seed, the manual clock and a seeded `Math.random`; one hash of the saved state and one of the scene graph. It must not change when the tank is moved or refactored. A change of the rules on purpose, like DEC-71, changes it: the new values are recorded in the same commit with the reason, as the header of the test says.
- Unit tests in the scene (10 files): rules (including the meal limit and the 24-hour window), repository (repair, loading a record from before DEC-71), pacing, species, steering, layout, palette, backdrop, pointer, sounds, and the pure parts of the 3D fish (shapes, turning) and of the stingray's walk.
- End-to-end tests in the scene (4 files): feeding, the game (a new player's first day, Feed everyone, the meal limit message, eggs), the golden hash, and sounds and menu details (`step6`), and the drawing, feeding and swimming of the 3D fish (`fish3d`: the shaders are compiled by the machine's graphics driver, so only the running app can tell that they draw).
- The platform's contract test and capability test run on the tank like every scene.
- `npm run sim` (the pacing table), `npm run shot` (the reproducible picture), `npm run measure:switch` (memory and frame time).
- A test never depends on `Math.random` or on where a fish or a flake happens to be: one macOS CI flake (a floating object under the fish took the click) took three runs to find. Park the objects, or use the seed and the manual clock.
- Hand checks, the acceptance list of the tank (most of it is also an e2e test): a new player can feed a fish and see it grow, with no sign-up; a fish changes colour at 100 and 400 points and keeps it after a restart; an old record with a stash or floating pellets loads without a message; a dropped flake sinks slowly and is eaten by the chosen fish before it reaches the sand, and none is left uneaten; bubble chains rise from at least 2 spots and fish swim up and down; clicking a fish wiggles it, curious fish come to the pointer, shy ones move away, and a fish going for food ignores it; the same scene looks right at 16:9, ultrawide, 4K and in the 3:2 window; a covered desktop pauses; a greyed tray item says why; the tray text on both systems; the pointer reactions on the real desktop.

## 11. Open questions and out of scope

- Which Phase 2 effects are worth their battery (measure the ripple at 4K on an integrated GPU).
- The contract gaps of the tank (`docs/platform/01` section 13, point 4): where a diagnostics line goes, how a scene gets its atlas, the manifest name ("Fish Tank", DEC-83) and author, `budget.memoryMB` for two systems, the thumbnail encoder.
- The daily limit is 2 meals; 3 would bring adults in about a week instead of 10 days. It is one number in `config.js`.
- A second tank layout or theme (a pond): out of scope; the reef look is DEC-120. Moving decorations in Edit mode: later.
- Out of scope for the tank, for now (from the old specification): fish swimming over other windows (a transparent click-through overlay); the tank on every display (desktop mode shows the main display only); clicks on the desktop itself and fish that avoid the icons (a global mouse hook and, on macOS, an Accessibility permission; macOS does not give the icon positions); breeding with colour mixing; more species or creatures than the three fish, the snails and the crabs.
- Open design questions: a way to release or swap a fish once the tank holds 8; whether a species should change behaviour (fast, shy, schooling) or only looks (the pointer reactions use a per-fish character, not the species); whether the crabs and snails should ever react to food or the pointer (they stay quiet scenery now).
- Out of scope for good: fish death, penalties, paid items, competition, trading, accounts, a server, naming fish.
