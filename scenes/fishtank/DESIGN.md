# Scene: Fish tank (`fishtank`)

Status: the first scene and the default one. Decision DEC-71 (2026-11-28): fish have no names and no fullness. Decision DEC-125 (2026-12-14): no growth, no meal limit and no hunger; feeding is for fun. Decision DEC-131 (2026-12-16): the tank is always the same six fish and saves nothing. This document is the master design of the scene. Platform documents: `docs/platform/01` to `03`. The contract gaps are in `docs/platform/01` section 13, point 4.

> This page describes the tank as built (checked against the code on 2026-12-26; the stingray on 2026-12-28). The reef (DEC-120), the 3D fish and stingray (DEC-121) and the 3D rock (DEC-123, DEC-150) were planned in `implementation-plan/fishtank-reef.md`, `fishtank-3d.md` and `fishtank-3d-rock.md`. Of section 12 steps 1 to 3 are built; steps 4 and 5 are **not built**.

## 1. Summary and vibe

A small, calm aquarium on the desktop. Fish swim, bubbles rise, and the player can drop them a few flakes. Nothing grows or gets hungry, nothing dies, there are no scores, no streaks, no names, no notifications. When a choice is unclear, the calmer, simpler, quieter option wins. **This calm is the tank's own identity, not a rule of the platform.**

- Ambient first: good to look at even if the player never clicks.
- No pressure: the tank never needs a visit; nothing is earned and nothing is lost.
- Quiet: no sound on its own; nothing takes focus or asks for attention.
- No effort asked: feeding is for fun.
- Gentle with the computer: low CPU and memory.

## 2. The player's experience

- **First minute:** the scene opens in a window with six fish (two clownfish, two blue tangs, an angelfish and a copperband butterflyfish, DEC-179), at full size and colour, and a short hint in the window that the tank can be moved onto the desktop from the tray icon. The hint stays until the first flake is dropped (it shows again at the next start).
- **Any time:** click the water, and all the fish come while the closest one eats; or choose Feed fish in the tray menu (macOS; DEC-243). Rest the pointer, and they come to look. It can be done as often as the player likes; no more than 5 flakes are in the water at once.
- **Every start:** the same tank, whenever and wherever it is opened: the same six fish and the same scenery (DEC-131). Nothing is saved, so there is nothing to lose.
- **Nothing changes with time:** no growth, no hunger, no new fish (DEC-124, DEC-125). The tank is always the same six fish, at adult size and colour (DEC-131).
- **What the player never sees:** a fish's name, a hunger bar or a count of meals. The fish are told apart by species and colour.

## 3. Interaction

**Desktop mode** takes no clicks and shows no HTML; on a Mac the action is in the tray menu (`menu.js`). On Windows, where the menu leaves it out (DEC-243), a double click on the bare desktop does what a click on the water does (DEC-227): one flake at that spot, and the fish come (DEC-188: the main process reads the mouse button; the window still takes no clicks).

| Item | What it does |
| --- | --- |
| Feed fish | drops one flake for each fish, spread along just under the surface, as far as the 5 flakes in the water allow; the closest fish eats each |

There is no status line and the item is never greyed. While the tank is not drawn, the flakes wait and sink when it is drawn again.

**The fish come to the player, in both modes (DEC-227, `view/pointer.js`).** Nothing makes a fish flee, and going to eat comes first.
- **A pointer at rest** draws them in: after a second the nearest fish comes, then another every 1.5 s, until all circle it loosely. They trail a pointer that moves slowly, lose interest in one that runs ahead of them (90 units), and wander off 20 s after its last move, until it moves again. A tremble of 2 units counts as rest; a moving pointer draws nobody. About 6 in 10 fish are curious, the others shy (from the seed): the shy ones arrive last and stay farther out. In desktop mode the host reads the pointer from the system about 10 times a second while drawing (`pointer(x, y)`); in window mode it comes from the window.
- **A click on the water** (a double click on the bare desktop) calls them all at once. They meet there, or 40 units inside their swim area when the click is in a corner or low on the sand (the flake still drops where it was clicked). Once all are there they stay about 5 s, then drift off together (30 s at most).

**Window mode only (clicks).** A click goes, in this fixed order, to a fish, the stingray, a crab, then the water.
- A fish wiggles for half a second. Nothing else happens: no label, no name.
- A crab scuttles three quick steps away from the click and stops at a wall if it reaches one (DEC-120); it changes no game number.
- The stingray takes off from the sand, away from the click (DEC-121), dug in or not; it changes no game number.
- The water drops a flake, every fish comes to the spot (above), and the nearest one comes for the flake (the way it has to swim for flakes it already has queued counts, so the fish share); on the sand, or while 5 flakes are in the water, the fish come and nothing drops.
- The first-launch hint is the host's (DEC-232); the tank gives its first line, "Click the water to feed the fish." (`hint` in `scene.json`).

**Edit mode** (moving decorations) is a later platform feature and not part of the tank.

## 4. Rules and state

The contents of the tank are in `game/tank.js` (pure data: the six fish and the seed of the scenery); the visual numbers (bubbles, sway, decor, swimming, food, pointer) are in `view/visualConfig.js`. Nothing is saved (DEC-131). A flake is only a picture: dropping one changes nothing except that the first-launch hint has been answered. The clock rule holds: nothing reads `Date.now()`.

| Rule | Value |
| --- | --- |
| Growth | none; every fish is adult size and adult colour from the start (DEC-125) |
| Feeding | unlimited and for fun; there is no hunger level, no fullness and no count of meals (DEC-125); **at most 5 flakes are in the water at once** (`view/visualConfig.js` `food`), and a further drop does nothing |
| Start | always the same 6 fish, the species in turn: two clownfish, two blue tangs, an angelfish and a copperband butterflyfish (DEC-179), each with a fixed seed, and a fixed seed for the scenery (DEC-131); the number of fish never changes in play (DEC-124) |
| Species | clownfish, blue tang, angelfish (DEC-120), copperband butterflyfish (DEC-179); the tetra and the guppy are retired (`data/species.json`): length, swim speed, depth band (used by the flat scenery only), colours |

**A flake.** It sinks for about 6 seconds from the top to the sand, swaying a little, and the fish it was given to heads for where the flake will be, turns, opens its mouth and eats it before it reaches the sand; no other fish takes it. A flake counts towards the 5 until it is eaten. With no fish, no flake is dropped.

**Who gets a flake.** The closest fish, chosen when the flake is dropped, both for a click and for Feed fish.

**Time.** Nothing depends on the time.

**Edge cases.** The app closes while a flake is still sinking: nothing is lost, a flake is not saved. The window is resized while food sinks: the flake and the fish keep their relative positions and the fish still eats it. A very small window gets fewer bubbles (the number scales with the window's area). The computer sleeps and wakes: drawing resumes where it stopped. In desktop mode the desktop icons are drawn over the fish, which is expected; if the player hides the icons the whole tank shows, and the tank stays on top of the system wallpaper if that changes.

**No record (DEC-131).** The tank saves nothing and reads nothing: `serialize()` gives `{}`, `host.record` is not used, and the tank is the same on every start. `game/tank.js` holds it as pure data: the six fish (`id`, `species`, `seed`; the seed gives a fish its colour variation and its character, curious or shy) and the seed of the scenery. The values are the ones a test run with the seed 20261121 has always had, so the pictures did not change when the record went. Older builds saved `records/fishtank.json`: it is never read, written or deleted, so it stays in the data folder until the player removes it, and a tank that had hatched fish (DEC-124) or other fish comes back as the same six. The first-launch hint is not remembered either: in window mode it shows at each start until the first flake. The development helpers (`tank.dev.setFish`, `addFish`, `removeFish`) change the fish of the running tank for tests and measurements, and are never used in normal play.

**Dropped from the old plan:** accounts, saving on a server, friends, visiting other tanks, hearts, Explore, names, fullness, growth, eggs. The tank is one player on one computer.

## 5. Look and sound

**Layers, back to front** (`view/TankScene.js`): `background` (the water gradient: lighter at the top, `#9be8e4` to `#14507c`; grey rocks far behind, out of focus), `water` (surface, light shafts, back decor, haze, sand, floor light, shadows, crabs and stingray, the 3D rock, bubbles, fish, flakes, front decor), `sandLip`, `depthShading`, `ui`. With the 3D rock the back decor, haze and front decor are empty, the rock's shadows are in `shadows`, and the bubbles are drawn with the flakes, after the fish. Light from the surface (`view/Light.js`, DEC-121) is in two layers: a few faint slanting shafts that drift (`shafts`) and a slow net of light on the sand (`floorLight`), both drawn by shaders from the scene's own time, so they stand still while the tank is paused. The surface and depth shading layers are empty. Everything in `water` is one container.

**The rock (DEC-123, DEC-150).** A big rock with two openings (an arch at the sand, a window in the tower) and, on screens of 16:10 and wider, a small second pile, with branching, cup and brain corals, sponges, a few dull weeds fixed in the stone and two kelps on the sand (DEC-175). Fish go round it and through it, and round everything that grows on it, the weeds and thin sponges too, so that no fish passes through them (DEC-199); the nearer of fish and stone hides the farther. It is built by code (`view/reef3d/`); every piece has an id in `scenes/fishtank/CAST.md`. Bubble chains rise from two places on the big rock (5 to 12 bubbles, then a pause of 4 to 15 seconds), have depth (DEC-149), wobble, grow and pop.

**The flat scenery** (`DESKTOP2_SCENE_OPTIONS='{"rock3d":false}'`, for tests and measurements) is the decor of before: flat rocks, corals and swaying weeds in a back and a front row, laid out from the tank's seed in about 6 slots at 3:2 and up to 14 at 32:9. It goes in the last step of `implementation-plan/fishtank-3d-rock.md`.

**Fish** (`view/Fish.js` says what a fish does, `view/fish3d/` draws it, DEC-121) are solid shapes made in code: one mesh per species, with a soft body that bends sideways and fins that move (DEC-178), bent and turned by a vertex shader and coloured per pixel (pattern, scales, fin rays, eyes; no textures), tinted from a palette per species. The tail beats from side to side, more at the tail, faster when the fish swims faster, bigger after eating. A fish does not flip: it turns in an arc through the depth of the tank (`fish3d/heading.js`, pure), looks smaller and hazier farther back (with the rock, from about 0.7 to 1.24 of its adult size and at most 36% haze), and the nearer of two fish hides the farther. Two fish that overlap move apart in depth, and no fish goes into the stone (DEC-177). The body tilts up and down by up to 25 degrees. A wandering fish keeps a little apart from the others and away from the walls; where it goes is in the next paragraph (with the flat scenery it stays in its species' depth band). A fish that has a flake queued turns more sharply and swims to where the flake will be at 1.4 times its normal speed, and faster, up to 4 times, to catch one that is about to land; it eats when its mouth is within reach, with a small wiggle, a swell, and two or three bubbles. With the rock, what hides what goes by true depth; with the flat scenery, by the layers.

**Where the fish swim** (`view/steering.js`). A wandering fish heads for a point anywhere in the tank; 45% of the points lie in the outer 12% of the width or of the depth. It keeps the point until it arrives, or gives up after 1.6 times the time the swim should take plus 4 seconds. With the rock, it tries 8 points for one whose straight way misses the stone that reaches the front glass; if none does, it takes the last. The soft push off the edges, the surface and the sand starts 14 units inside the swimming area.

**Stingray** (`view/Stingray.js`, `view/rayWalk.js`, DEC-121). One small blue-spotted stingray, a disc of 45 units, lies on the sand in front of the crabs' ground, above the taskbar or Dock, nearer the viewer than everything on the rock so that no coral cuts through it (DEC-198), rests for 4 to 12 seconds, then swims to another place with a wave along its wings, climbing and diving through the lower and middle water with its nose up or down (DEC-122), and comes down to rest again. Now and then, instead of swimming off after a rest, it creeps along the sand with its nose down, raising small puffs, or (less often) digs itself in until only its eyes and a faint outline show, lies there for 10 to 16 seconds, and shakes the sand off in a cloud as it swims away (DEC-228); 35 to 60 seconds of plain resting and swimming lie between two of these. It is scenery: not saved, fed or counted, and it changes no game numbers.

**Feeding on the sand** (`view/peck.js`, DEC-197). Now and then one fish, one of the two lowest, swims to a spot a little ahead, tips its head down, dips gently to the sand once or twice and swims off; each dip raises a small puff of fine sand (`view/SandPuffs.js`, `view/sandMotion.js`). One fish at a time, with 34 to 52 seconds of plain swimming between two. It picks a spot in clear view, not in or behind the stone, and a flake or the pointer ends it at once. It changes nothing in the game.

**Food.** Flakes are small and pale; they sink slowly, swaying, and a fish eats each before it reaches the sand.

**Art:** the fish, the stingray and the crab are drawn by code at run time (`view/fish3d/`); the rest is original SVG drawn in this project (13 files in `art/`), rendered by `npm run assets` into one atlas; the flat scenery's rocks, corals and weeds come from a generator script whose output is committed; the 3D rock is built by code; the sand texture is made in code. The style guide is `ART.md`, with the rules for all art in `docs/art-style.md`.

**Sound** (`sounds.js`): two short, quiet sounds in one key (D major pentatonic, 500 Hz to 1.5 kHz, since laptop speakers do not reproduce much below that), synthesized in code from recipes for the host's sound engine: a splash (food lands) and a pop (kept in the recipes, not played since DEC-120). They play only as an answer to a click, a double click or a menu action; the feed loop and the tick make no sound, and a test checks that.

**Crabs (DEC-120).** One crab, or two (decided from the decor seed, so a tank has the same ones on every launch). It is drawn as a shape with depth, like the fish (DEC-122): a shell, eyes on stalks, two claws held low that open now and then, and eight jointed legs that step in turn as it walks, a foot that is down staying where it is on the sand (`view/fish3d/crabShape.js`). A crab is scenery: not saved, named, fed or counted, it ignores food, fish and the pointer and changes no game numbers; it scuttles out of the way of a stingray that is low (DEC-198), and runs past under it when it is trapped against a side (DEC-228; on a tank too narrow to have room on either side it waits at the end of the sand). It walks sideways far back on the sand, below the foot of the rock, in front of it and behind the stingray and the fish, in bursts of 0.8 to 1.6 seconds with rests of 2 to 8 seconds, and turns round at the sides (`view/crabWalk.js`, pure; `view/Crabs.js`). Its claws are never raised (a walking crab does not raise them). A click on it (window mode) makes it scuttle three quick steps away from the click; it has no tray item, because it is not a game action. A click goes to a fish first, then the stingray, then a crab, then the water.

## 6. What it needs from the platform

| Need | Why |
| --- | --- |
| Capabilities | **None.** No network, no data kinds, no place; it needs no consent dialog |
| `host.rng` | the species and seeds of fish added by the development helpers (tests and measurements only); `Math.random` only for effects |
| `host.art` | the atlas, loaded and uploaded by the host (`docs/platform/01` section 13, point 4a) |
| `host.sound` | `define` and `play` for the two sounds |
| `host.ui` | window mode only: the HTML over the canvas |
| `host.safeArea` | read at every size: the sea floor, with everything on it, stands on the taskbar or Dock, the sand goes on to the bottom of the screen, and the fish stay out of the menu bar (DEC-229) |
| `host.settings.options`, `onOption` | the player's preferences from "This scene" in Settings: `bubbles` (Normal, Fewer, Off) and `followPointer` (on by default). A look only, saved by the host in `settings.json`, applied at once to the running tank |
| `host.options` | measurement and test switches (`DESKTOP2_SCENE_OPTIONS`, for example `{"fish":8}` gives a tank of that many fish; `dev` shows the development panel; `rock3d` (on by default since DEC-150) draws the 3D rock and the far rocks of DEC-123, with fish that go round the rock and bubbles with depth (DEC-149); `false` draws the flat scenery of before, which goes in the last step of `implementation-plan/fishtank-3d-rock.md`) |
| `pointer(x, y)`, `click(x, y)` | pointer reactions in both modes; clicks in window mode only |
| `status()`, `menuItems()`, `onMenu(id)` | the tray menu |
| Not built yet | `resume(gapMs)`, `host.time`, `onSettings` (the host itself follows the system's reduce motion, DEC-134), the manifest fields of contract v0 (see below) |

The manifest today is `{ id, name: "Fish Tank" (was "Tank" until DEC-83), version, summary, authors: ["Fish Tank"], license, schema: 1, atlas: "fishtank", options: [bubbles, followPointer] }`. **Options:** two, both only a look. `followPointer` (default on): Off makes `setPointer` do nothing and forgets the pointer at once, so the curious and shy fish wander as if no pointer were near (the pointer is still read by the host in desktop mode; clicks are not affected). `bubbles` (Normal, Fewer, Off; default Normal). Fewer makes each bubble chain a third as long (at least one bubble), Off stops the rock and coral chains and the bubbles of an eating fish, and clears the ones on screen; nothing in `game/` reads it. The number of fish is never an option. The farm house's has more (`summary`, `fps`, `capabilities`, `budget.memoryMB`). Still to add for the tank: `fps` 30, empty `capabilities` (no consent dialog: the point of keeping it the default scene), `budget.memoryMB` (the tank adds about 29 MB over the empty host on Windows and 36 to 43 MB on the Mac, `platform/05` section 3.1; the field takes one number, so which one is open), a real author (`Fish Tank` is not a person) and a `thumbnail` (640 x 360, at most 150 KB, made with `npm run shot`; it needs a WebP encoder, which is not a dependency).

## 7. Budget and performance

Measured in the old project with the flat tank, 8 fish, one hour (`docs/platform/05`):

| | Windows | macOS |
| --- | --- | --- |
| Desktop mode, memory (whole app) | 229 MB (empty host 196; the tank costs about 33) | 328 to 339 MB (empty host 258 to 264; the tank about 70) |
| Window mode, memory | about 220 MB (empty host 172) | 294 to 303 MB |
| Desktop mode, CPU and frames | about 0.6% of a core, 30 fps | about 1.2%, 30 fps |
| Start (first frame) | not recorded | 290 to 370 ms |

The platform limits are 320 MB on Windows (DEC-144) and 410 MB on macOS (DEC-165), after the scene has settled, 30 fps in desktop mode, and drawing stops when the desktop is covered (by default). The 3D rock is most of what the tank costs today: the graphics memory grows with the triangles drawn, so the back faces are left out (DEC-170); one Windows reading in desktop mode was 301.7 MB (DEC-175, 2026-12-19). Memory work that mattered: no multisampling in desktop mode (about 70 MB less), a drawing cap of 1600 x 900, the decoded atlas closed once it is on the graphics card, gradient textures made once and not on every resize, the reef's temporary arrays given back at once (DEC-164), no garbage made per frame in the fish update. The tank asks for 30 fps in desktop mode and 60 in an active window.

## 8. Offline behaviour and privacy

The tank is fully offline and sends nothing. (From v0.4.1 the app itself sends a daily usage ping that names the active scene, DEC-185; see `PRIVACY.md`.) The tank writes no file of its own; it has no network capability and holds no personal text (there are no names).

## 9. Code map

```
scenes/fishtank/
  scene.json       the manifest
  index.js         create(host): the one entry point; builds the tank, the scene and the HUD; returns the scene object
  menu.js          the tray item (pure)
  sounds.js        the three sound recipes
  game/            PURE: no Pixi, no DOM, no Node
    tank.js          the six fish and the seed of the scenery, and the in-memory tank the scene and the tests use (DEC-131)
  view/            everything drawn with Pixi
    TankScene.js     layers, update loop, clicks, drop and feed logic
    Fish.js (what a fish does) Food.js Bubbles.js BubbleEmitter.js bubbleMotion.js SwayMesh.js
    fish3d/          how a fish turns (heading.js) and is drawn (shapes, skins, shader, Body3D.js); the stingray's shape
    Stingray.js      the stingray's mesh; rayWalk.js (pure) says where it goes
    Crabs.js         the crabs' meshes; crabWalk.js (pure) says where they walk
    reef3d/          the 3D rock, its corals and weeds, the far rocks, bubbles with depth, going round the stone
    layout.js backdrop.js Light.js options.js palette.js pointer.js steering.js textures.js visualConfig.js
  data/            species.json, decor.json
  ui/              devPanel.js, devPanel.css (window mode only; needs the `dev` option)
  art/             SVG sources of the flat scenery, the flake and the bubble
  art-gen/         makes the flat rocks, corals, weeds and far reef
  tests/           see section 10
```

ESLint keeps `game/tank.js` free of Pixi, the DOM and Node. The rule names that file in `eslint.config.js` (two lists): a new file in `game/` that must stay pure is added to both, or it is not protected.

`art/`, the generator and the split of `tests/` into `unit/` and `e2e/` are still flat; regrouping them is a PR of its own, after the golden hash and the pictures are checked.

## 10. Tests

- The **golden state hash** (`tests/golden.spec.js`): a scripted session (drops, Feed fish, six hours on the clock) and 900 `update` steps with a fixed seed, the manual clock and a seeded `Math.random`; one hash of the tank's contents (the fish and the scenery seed) with the script's results, and one of the scene graph. It must not change when the tank is moved or refactored. A change of the rules on purpose, like DEC-71, changes it: the new values are recorded in the same commit with the reason, as the header of the test says.
- Unit tests in the scene: the tank (always the same six fish), species, steering, layout, palette, backdrop, pointer, sounds, and the pure parts of the 3D fish (shapes, turning), of the stingray's and the crabs' walk, of a peck at the sand, and of the 3D rock.
- End-to-end tests in the scene (9 files): feeding on the sand, feeding, the game (a new player's first day, Feed fish, the cap of 5 flakes), the golden hash, the options, the light, the 3D rock, sounds and menu details (`step6`), and the drawing, feeding and swimming of the 3D fish (`fish3d`: the shaders are compiled by the machine's graphics driver, so only the running app can tell that they draw).
- The platform's contract test and capability test run on the tank like every scene.
- `npm run shot` (the reproducible picture), `npm run measure:switch` (memory and frame time).
- A test never depends on `Math.random` or on where a fish or a flake happens to be: one macOS CI flake (a floating object under the fish took the click) took three runs to find. Park the objects, or use the seed and the manual clock.
- Hand checks, the acceptance list of the tank (most of it is also an e2e test): a new player can drop a flake and see a fish eat it, with no sign-up; the tank is the same six fish at every start, and an old record is ignored without a message; there are never more than 5 flakes in the water; a dropped flake sinks slowly and is eaten by the chosen fish before it reaches the sand, and none is left uneaten; bubble chains rise from at least 2 spots and fish swim up and down; clicking a fish wiggles it, curious fish come to the pointer, shy ones move away, and a fish going for food ignores it; the same scene looks right at 16:9, ultrawide, 4K and in the 3:2 window; a covered desktop pauses; the tray text on both systems; the pointer reactions on the real desktop.

## 11. Open questions and out of scope

- The contract gaps of the tank (`docs/platform/01` section 13, point 4): where a diagnostics line goes, how a scene gets its atlas, the manifest name ("Fish Tank", DEC-83) and author, `budget.memoryMB` for two systems, the thumbnail encoder.
- A second tank layout or theme (a pond): out of scope; the reef look is DEC-120. Moving decorations in Edit mode: later.
- Out of scope for the tank, for now (from the old specification): fish swimming over other windows (a transparent click-through overlay); the tank on every display at once (desktop mode fills the one display the player puts it on, DEC-139); fish that avoid the icons (macOS does not give the icon positions); the double click of DEC-188 on macOS; breeding with colour mixing; more species or creatures than the four fish species, the stingray and the crabs.
- Open design questions: whether a species should change behaviour (fast, shy, schooling) or only looks (the pointer reactions use a per-fish character, not the species); whether the crabs should ever react to food or the pointer (section 12 proposes that they react to the stingray).
- Out of scope for good: fish death, penalties, paid items, competition, trading, accounts, a server, naming fish.

## 12. More life (steps 1 to 3 built, the rest planned)

Asked for by the owner on 2026-12-24: the fish seem to stay in the middle, and the tank needs more going on. The plan, with the reasons and gates, is `implementation-plan/fishtank-life.md`. Steps 1 and 2 are in v0.4.1 and step 3 is for v0.4.2; steps 4 and 5 are not built, and their version is not decided. Sections 1 to 11 say what the tank does today.

**Rules for every new activity.** At most one special activity among the fish at a time, with plain swimming in between. Food comes first, then the pointer reaction, then the activity; every activity can be cut off. It is chosen from a seeded random number and the scene's own time. Nothing is saved or counted, and there is no new tray item or sound. Choosing and movement are pure functions with unit tests.

| Step | What you see |
| --- | --- |
| 1. Roam the whole tank (built) | Fish use the width and height up to the edges: a narrower edge margin, some targets near the edges, a target kept until the fish arrives |
| 2. Feeding on the sand (built) | A fish tips head down, pecks once or twice, raises a small puff of sand, swims off |
| 3. Stingray (built) | It roots along the sand with its nose; it buries itself until only the eyes show, then shakes off in a cloud |
| 4. Crabs | A crab picks at the sand (claws stay low), digs in, and ducks away when the stingray comes near |
| 5. Fish together and at the rock | A short chase, two of a kind as a pair, a rest and a dart, pecking at rock and coral, the clownfish near one home spot |

Step 4 changes what section 5 says about the crabs, so it comes with a new line in `docs/DECISIONS.md` (step 3 has DEC-228).
