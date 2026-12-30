# Scene: Lake (`lake`)

Status: **design draft; only the skeleton is built (step 1a: `scenes/lake/`, a flat sky and water, the layers in order, the fit to the screen).** The look and the first set of moving things were chosen by the owner from mock-ups (2026-12-19). **Version: v0.4** (DEC-173; it takes the place of the shop street). A feature is not built before its version starts: step 1 of section 9 waits for the owner to start v0.4.

This file lives next to the code (`platform/01`, appendix A); its mock-ups are in `mockups/` and pictures of the built scene in `pictures/`. The plan of the build is `implementation-plan/v0.4.md`.

## 1. Summary and vibe

A still lake with a wooded bank on its right, layered mountains behind it and a far forest across the water. It shows the real season, weather and time of day where the player lives: the sun crosses the sky, the moon and stars come out, the trees change through the year.

**Tone:** calm and quiet, a place to rest the eyes. Nothing needs the player, nothing can go wrong, nothing flashes. It is the farm house with far fewer things happening: no people, no animals to care for, no record.

![Autumn](mockups/lake-autumn.png)

![Spring](mockups/lake-spring.png)

![Night](mockups/lake-night.png)

![Winter](mockups/lake-winter.png)

The pictures are mock-ups (still, 16:9, drawn by a throw-away script). The scene draws the same shapes in its own modules; small differences are expected.

## 2. The player's experience

- **First minute:** the lake in the light of the real moment; the water moves, clouds drift, the trees sway a little.
- **A normal hour:** now and then a fish jumps and leaves rings; in daylight a small flock crosses the sky.
- **Over the day:** dawn with mist on the water, a clear day, a warm evening, a night with the moon, stars and, in summer, fireflies.
- **Over the year:** fresh greens, blossom and tiny flowers on the banks; deep summer green; the maples, ginkgo, dogwoods and birches turn and drop their leaves while the conifers stay green; bare branches and snow.
- **After a week away:** the scene shows that day, with nothing to catch up.

## 3. Interaction

- **A skipping pebble (DEC-226).** Click the water and a flat stone flies in low from the middle of the near shore, skips two or three times with small rings and drops at each touch, and sinks where you clicked. It turns as it flies, with a faint reflection under it, and shrinks strongly with distance, to a speck far out; its rings are smaller and flatter the farther they are. A place close to the near shore gets two skips, a farther one three. About one time in five a fish jumps there a moment later (not with snow lying). At most three stones at once; no sound, no score, nothing saved. A click on the sky, the far shore or a bank (the near corner and its flowers too) does nothing.
- **Window mode:** one click. **Desktop mode:** on Windows a double click on the bare desktop over the water (DEC-188); on a Mac nothing, as the desktop gives a scene no clicks there.
- **Tray:** the status line (for example "Lake: autumn evening, light rain") and the host's usual items. **No scene actions**, the pebble has none by the owner's choice.
- **Options:** one, "Animals" (DEC-234), in the "This scene" section of Settings: **Lively** (the default) or **Calm**. It says how often the animals, the fish and the birds come; a choice applies at once. The host's "Time and weather" section applies too (4.4).
- **Reduce motion:** no sway or shimmer, slower ripples and clouds, no flocks, no jumping fish, none of the visiting animals and no shooting star; a click on the water makes one faint ring, with no stone. The picture still follows the day and the year.

## 4. Rules and state

**No record and no saved state.** Everything is a function of `host.clock`, a fixed seed (`makeRng`, so the trees are the same at every launch) and the `host.world` snapshot. The scene has no copy of the season curve, the weather simulation or the sun.

### 4.1 Time of day

- **Sun:** on an arc from `daylight.sunrise` to `sunset`, rising behind the left mountains and setting behind the right. **Moon:** on an arc from sunset to sunrise. No moon phases in the first version.
- **Polar day and night** (a city far north or south): `daylight.polar` is set and there is no sunrise or sunset. In polar day the sun stays low and crosses the sky; in polar night the moon does.
- **Light:** four palettes (day, golden hour, night, overcast) blended by `nightness`, the time to sunrise or sunset, and `weather.cloud`. Far layers lean toward the sky colour, so depth holds in every light.
- **Stars** fade in with `nightness` and out with cloud.

### 4.2 The year

Colours blend day by day from `season.day` (the host has already shifted it for the southern hemisphere), so no season switches in one frame. Each leafy tree has its own offset of a few days, so they do not all change at once. The dates are proposals, north of the equator; the red and gold last five days longer at each end than the first table (turns five days earlier, bare five days later; the owner, 2026-12-27). "Leaves out" and "Turns" are the start of a change of about two weeks; "Bare from" is the day the last leaves are gone, after about two weeks of falling (the ginkgo drops within days).

| Tree | Shape | Leaves out | Turns | Autumn colour | Bare from |
| --- | --- | --- | --- | --- | --- |
| Red maple | egg-shaped, three-lobed leaves | mid-March | 10 September | scarlet, crimson | 6 November |
| Dogwood | low, wide, in flat layers; white or pink flowers late March to late April | mid-March | 22 September | burgundy, red berries | 6 November |
| Sugar maple | full round crown, five-lobed leaves | late March | 30 September | orange, gold, flame | 6 November |
| Birch | two slim white stems, hanging twigs | mid-March | 30 September | gold | 6 November |
| Ginkgo | upswept limbs with gaps, fan leaves | late March | mid-October | bright yellow through most of November, then falls within days | 30 November |
| Spruce, pine | tall dark conifers | always | never | stay green | never |

- **Tone by season** (the owner, 2026-12-24: the trees were too green): the evergreens are darker in winter; in spring every tree is a little less bright and about half of them darker. A tint on the leaves and needles (`game/year.js` `toneOf`); summer and autumn are as painted.
- **Banks:** drifts of tiny white, yellow, pink and lavender flowers, late March to June. Reeds turn straw-coloured in autumn; most stand at the tip of a bank and a few clumps stand in the shallows past it, their feet under the water line (2026-12-25, as a cattail stands at the edge of a lake), with their own reflection. A clump of cattails on the bank has the shape of the near corner’s, small: long arching leaves, one to three brown heads at uneven heights with a thin spike, and open water between the clumps; the season tints the leaves and not the heads (2026-12-29, DEC-238). Fallen leaves lie under the trees and float near the shore from the fall through November; a few days into the winter they thin out and by 10 December they are gone (the owner, 2026-12-27; `game/year.js` `LITTER_COMES`, `LITTER_GOES`), and none lie in January or the spring.
- **Winter:** the leafy trees are bare, with fine twigs so that they stay trees and not only trunks; the reeds stay straw. While snow lies (`snowCover`) it sits on the boughs, the conifers, the banks and the mountains, and a rim of ice with a few floes runs along the shore. The picture in section 1 shows a day with snow lying; without snow the same bare trees stand over dull grass (not drawn).

### 4.3 What moves

| What | When | How it is decided |
| --- | --- | --- |
| Reflections rippling, sparkle under the sun or moon | always | the clock; stronger ripples with `weather.wind` |
| Clouds drifting | by `weather.cloud` | how many and how strong from the cloud amount, speed from the wind; six kinds (below) |
| Trees and reeds swaying | always, gently | `weather.wind` |
| A fish jumps, rings spread | windows of 45 s, about 1 in 4; more at dawn and dusk; none with snow on the ground | the window's hash: whether, where, when |
| A flock of birds crosses | windows of 3 min, about 1 in 3, in daylight without heavy rain or snow | the window's hash: size, height, direction |
| Spring petals, autumn leaves fall and float | while blossom lasts; while leaves turn and drop | in gusts (below); how full from the season day and the rain, how often from the wind; a falling leaf is a maple, pointed oval or ginkgo leaf with its stalk and veins (DEC-221) |
| Fireflies | summer nights without rain | seeded paths along the banks |
| Rain rings, snow, fog, morning mist | by the weather; mist at dawn from spring to autumn | `precipitation`, `snowShare`, `fog` |
| A heron stands in the shallows, then flies off | mornings and evenings, a little by day; all year, rarer in winter | windows of 10 min, up to 1 in 4; a visit of almost 4 min |
| A deer comes down to the shore and drinks | dawn and dusk, all year; in the cold by day as well | windows of 10 min, up to 1 in 4 |
| Ducks swim on the open water, with ducklings in late spring | daytime, all year, rarer in December and January | windows of 10 min, up to 1 in 3; a visit of 7 min |
| Butterflies over the flowers | warm days without rain, end of March to mid-October | windows of 3 min, up to 2 in 5 |
| Dragonflies over the reeds | days without rain or strong wind, mid-April to mid-October, most in summer | windows of 3 min, up to 2 in 5 |
| Geese cross high in a V, and some flocks land on the lake, float and fly off (the owner, 2026-12-25) | daytime, spring and autumn, a few in winter | windows of 30 min, up to 1 in 4; a flock that lands floats about 5 min |
| A shooting star | clear nights | windows of 5 min, about 1 in 6 |
| A light snow flurry | December to February under cloud, none when snow lies (the owner, 2026-12-27) | windows of 10 min, about 1 in 3; 2 to 3 min of up to 110 flakes |

**The falling pattern** (the owner, 2026-12-28; DEC-222; `game/gusts.js`). Leaves and petals do not fall without a break:

| When | What falls |
| --- | --- |
| Quiet, most of the time | one leaf or petal now and then: one lets go in every 22 s |
| A gust, one in every 3 minutes, at irregular times | builds up, peaks and dies away in about 20 s; at most 12 leaves or 15 petals in the air |
| Wind above 0.3 | a second gust in the same 3 minutes, growing to a whole one at 0.7 (about every 90 s); a gust carries a little more |

The season (and the rain, which lowers it) says how full a gust is; with none to fall there is nothing. Each one lets go at the crown, falls once and is gone. Which are in the air is a function of the clock and the wind, so a pause or a jump makes no difference.

An event is found from the hash of its time window, so there is no timer and no state: after a gap or a jump of the clock the scene is right at once, and a test can pin any moment. An event reads the world at the start of its window, so a weather change does not remove a flock halfway across.

**Built in step 3** (2026-12-24): the windows live in `shared/events.js` (`visitorsAt`: the rarer kind wins where two overlap; a window keeps the weight it had when it was first seen, so a change of weather does not take a flock away halfway). A fish jumps in 4.6 s (an arc of 0.9 s, then three rings), a flock is five to nine birds and takes 70 s to cross, with no flock at night or in heavy rain and no fish over snow. Rain and snow are `shared/falling.js` over the whole screen; petals and leaves fall only under the crowns of the banks; the ripple of the water and the lean of trees and grass follow `weather.wind` (a calm day is the look that was approved); the sun's and the moon's glints, the mist after sunrise from spring to autumn and the fireflies (late May to early September, dry nights) come from the clock and the world only. Reduced motion: no sway, no flocks, no fish, no flicker, slower ripples and clouds, steady fireflies.

**Built in step 4a** (2026-12-24, `game/animals.js`, `game/route.js`, `animal3d/`, `animalView.js`; the cast sheet is `scenes/lake/CAST.md`): the three animals of the shore, real 3D meshes with a skeleton, small and moving in any direction (the first version was flat sprites; the owner found them too big and too crude). Windows of 10 minutes, the heron and the deer in about one in six, the ducks in about one in four, so they are rarer than a fish or a flock and a visit shuts those out. The **heron** (150 s) flies in from far and high, wings beating, flares and lands in the shallows under a bank, wades with high steps, looks, strikes twice, then crouches and flies off across the lake, up and smaller; wanted at dawn and dusk from mid-March to the end of October, never in rain, at night or over snow. The **deer** (136 s, a doe, or in the colder part of the year one visit in three a buck) comes out of the grass of a bank, walks down to the water in stages (stopping alert), drinks, lifting its head now and then, and walks back; summer or winter coat by the date; dawn and dusk all year, not in rain or at night. The **ducks** (220 s) are two to four mallards swimming a lazy figure of eight in file, dabbling now and then, and from mid-May to the end of July three to six ducklings follow them; by day from mid-March to October, not in rain or over snow. Each animal throws its own reflection (the lake's mirror does not carry the layer they are in). No animal at all with reduced motion.

**Built in step 4b, the dragonflies** (2026-12-25, `game/animals.js` `dragonfliesAt`, `animal3d/dragonfly.js`, `animalView.js`, `bankView.js` `perches`; the cast sheet is `scenes/lake/CAST.md`): windows of 3 minutes, 0.3 of them (a little rarer than a flock, so a dragonfly visit wins where the two overlap), and a visit of 90 s: one to three, a blue darner (60%) or a red skimmer, over the reeds of one bank. Wanted by day from the end of May to the beginning of September, a little less at dawn and dusk, never in rain, at night or with `weather.wind` of 0.5 and over. Each flies its own path from the event: it comes in from over the water, hovers (nose up, a small drift), darts from spot to spot (about 120 units a second, the nose down in the middle, the head turned before it goes), now and then hangs low over the water with its tail dipped, and now and then perches on the top of a real reed (`bankLife.perches()`, the sprites' tops) with the wings flat, then flies off over the water. The wings are drawn as a fan of three copies in the air (at 15 pictures a second a single wing at 30 beats a second would jump), one wing at rest. A darner is drawn 4 times life size (about 15 units long, a skimmer 11; a reed is 30 to 50 tall): `SIZE.dragonfly`. No dragonflies with reduced motion. 

**Built in step 4b, the butterflies** (2026-12-25, `game/animals.js` `butterfliesAt`, `animal3d/butterfly.js`, `animalView.js`, `bankView.js` `spots`; the cast sheet is `scenes/lake/CAST.md`): windows of 3 minutes, 0.3 of them, and a visit of 100 s: one to three, a monarch (55%) or a sulphur, over the flowers of one bank. Wanted by day from the end of March to the middle of August, the sunnier the more (`weather.cloud`), a little less at dawn and dusk, never in rain, at night or with `weather.wind` of 0.6 and over. Each flies its own path from the event, slowly: it comes in from over the water and wanders from place to place above the flowers, rising and sinking with each beat and weaving, now and then gliding with the wings still in a V; and now and then it lands, on the top of an open flower, where it sips with the wings opening and closing slowly and the proboscis down, or on the top of a tall grass, where it rests with the wings shut or basks with them spread; then it flutters off over the water. It lands only on what is there to see (`bankLife.spots()`, the tops of the open flowers and of the tall grass); with none, there are no butterflies. A monarch is drawn 4 times life size (about 16 units across, a sulphur 10, a flower head 5; `SIZE.butterfly`). No butterflies with reduced motion. **Built in step 4b, the geese** (2026-12-25, `game/animals.js` `geeseAt`, `animal3d/goose.js`, `animalView.js`; the cast sheet is `scenes/lake/CAST.md`, G1): windows of 30 minutes, about 1 in 6, a visit of at most 190 s. Wanted by day in spring (1 March to the middle of May) and autumn (the middle of September to the end of November), never in rain or at night. Five to nine geese cross the sky in a V high up (they start and end beyond the edges of the screen, about 45 s across, each beating its wings a little behind the one in front, seen from a little below, no reflection); or, one flock in three, three to five come in the same way, glide down in a slowing curve with the wings cupped and the feet forward, touch down in the open water of the middle of the lake and skid, then float for about two minutes in a loose group (each on its own slow wander, turning, looking round, now and then with the neck held up), and from about 150 s run along the water one after another, wings beating, and climb away to one side, up and smaller, with a reflection that fades as they rise; in the last 4 s of the visit they fade out (on a wide screen the climb does not reach the edge). Drawn 1.3 times life size on the water (`SIZE.goose`). No geese with reduced motion. **Built in step 4b, the shooting star** (2026-12-25, `game/meteor.js`, drawn in `skyView.js`): windows of 5 minutes, one in six, and a streak of about 1.2 s inside 2.5 s of event. Wanted only on a clear, dry night (the sky fully dark, `weather.cloud` under about 0.65, the clearer the more), never by day or with reduced motion; where one comes no fish jumps. It starts high in the sky (y 24 to 110, across 12 to 88% of the width) and runs one straight line down at a shallow slope (up to about 26 degrees, 260 to 420 units, one in five bright: longer, wider, stronger), toward the middle of the screen when the other way would leave it, never below y 310, so that its reflection (the sky mirrored about the far shore) lies below the screen and never shows. A head (a point of light with a faint halo) pulls a tail of 150 units that is bluer and thinner at its end; it fades in over the first quarter of its flight, out over the second half, and as faint as the stars are (`light.stars`). It is drawn behind the clouds, in the layer of the stars. No cast sheet: it is a line, not a body.

**The fish as a 3D mesh** (step 5, 2026-12-25, `animal3d/fish.js`, `game/life.js` `fishAt`, `animalView.js`; the cast sheet is `scenes/lake/CAST.md`, J1 and J2): the flat sprite is gone. The windows and their weights are as before (45 s, about 1 in 4, more at dawn and dusk, none over snow, one visitor at a time), and the visit is a bass or a trout by the window's hash. Two thirds of them leap: in 1.2 s the fish comes out of the water nose first with its tail still under, rises along an arc about 40 cm long and as high, curls and turns (the bass shaking its head with the mouth open, the trout straighter, whipping its tail) and falls back head first a little to one side, with a small ring where it left and three where it falls (the rings of 4.3 as before). One in three only rises to a fly: in 2.4 s the snout, then the back and the dorsal fin break the surface, the mouth opens and shuts, and it goes down again, leaving two rings. The fish stands at the water line of its place; the shader cuts it at the surface and the lake's mirror is its own reflection (`mirror`), hanging under it. It is drawn 2.6 times life size and by the depth of its place (a bass is about 65 units long near the front and about 24 far up the lake; `SIZE.fish`), in the light of the animals (`animalLight`), so it is dark at night. No fish with reduced motion.

**One visitor at a time in a place** (changed 2026-12-27, DEC-204). Each visitor takes a place or two of the picture: the bank (the heron, the deer), the air over the reeds (the dragonflies) and over the flowers (the butterflies, DEC-212: a standing heron does not remove them), the water (the ducks, the fish, a flock of geese that lands) and the sky (the flock of birds, a flock of geese, the shooting star, the flurry). Where two that share a place would overlap, the rarer one wins, so a fish does not jump while the ducks swim and a flock does not cross while the geese do; two of different places go on together, as the ducks on the water and a butterfly, a heron and a dragonfly, or a fish and a flock. `shared/events.js` `visitorsAt`, `places`. A visitor whose visits differ names the places of each visit (`placesOf`, DEC-211): a flock of geese that only crosses takes the sky and leaves the ducks and the fish alone; one that lands takes the water as well. The setting "Animals" (the owner, 2026-12-29, DEC-234) says how often they come: **Calm** is the weights of this section as written, **Lively**, the default, is 3.5 times as much for every living visitor (not the shooting star or the flurry). The one-visitor rule is the same, so Lively never puts two in one place; a window holds at most one visit, so a large chance stops at every window. On a fair summer noon a large animal (the heron, the deer of the near bank, the ducks, the geese) is in view about a quarter of the time when calm and three quarters when lively; in winter about an eighth and nearly half. The "about 1 in 4" of the table and of the paragraphs here are the calm ones.

**The animal calendar** (the owner, 2026-12-27: "show animals more often, depending on the seasons"; `game/calendar.js`, DEC-204). `CALENDAR` holds each animal's year as dated keys, and `animalWeight` multiplies it by the hour and the weather. The heron, the deer, the ducks and the geese are there in every month (the heron and the ducks at about two fifths of their summer chance in December to February, a few geese winter on the lake); the butterflies fly from the end of March to the middle of October, the dragonflies from the middle of April to the middle of October, the geese pass from March to May and from September to November. At midday the heron and the deer come about once in two hours (before, once in seven to ten), in the cold the deer by day too. The visits are longer: the heron stands for 3 minutes (about 4 in all), the ducks stay 7 minutes and drift slowly over the water, their ducklings wander about their places in the file, and a flock of geese that lands floats for about 5 minutes (a flock that crosses is over in about a minute: `spanOf`). A **snow flurry** (`game/flurry.js`) adds up to 110 flakes to the snow of the weather for 2 to 3 minutes, on cloudy days from December to February.

**Nature only** (the owner, 2026-12-29, DEC-233). The canoe with its fisher (DEC-206) is gone: nothing on the lake is a person or made by one. The one human touch is the stone the player throws (DEC-226), and no one is drawn throwing it.


**The sky** (the owner, 2026-12-27: "improve the sky", DEC-208; `art/weather.js` `cloudPicture`, `art/sky.js`, `game/life.js` `cloudsAt`, `lightView.js`). The clouds are six pictures, not two pills: two **cumulus** and a great one (a flat base under a heap of round lobes of different sizes, lit white on the upper right, a cooler crescent under the base; lobes are opaque, so no seam shows), a small **puff**, a long low **stratus** of flat layers and a high **cirrus** of thin tapered wisps. The nine clouds come in as the cover grows, in this order: a wisp of cirrus and a puff on a clear day, then cumulus, then the stratus and the great cumulus when it is overcast. Each kind has its own band of height and size (the cirrus high and wide, the puffs lower and smaller, the stratus low over the ridges) and the low ones drift slower. At the golden hour the light is stronger: the sky's golden palette is deeper (`LAKE_SKY.golden`), a **sunset glow** (`horizonGlow`: a wide pink band, an orange one and a hot core, behind the ridges at the sun's side) shows above the mountains (cloud dims it as it dims the sun: a full cover leaves a tenth), and the clouds and the fog are lit pink and orange (`hazeTint`). The stars have a tint (most white, some cool blue, a few warm).

**A dragonfly in the near reeds** (the owner, 2026-12-28: the bottom right plants as a place of their own, with no blocker; DEC-219; `game/animals.js` `nearDragonflyAt`, `foregroundView.js` `perches`, `art/corner.js` `cattailTips`). One dragonfly, a blue darner or a red skimmer, drawn close to the viewer (15 times life, the far ones are 4), comes in over the water from the left of the corner's cattails, hovers and darts between heights of 790 and 880 units (higher by the lift of the corner), perches on the tip of a cattail with its wings at rest, and goes. It is the flight of the other dragonflies on a ground line under the picture (no dips, quicker darts, no reflection) and it is drawn over the near reeds (a second animal view in the `foreground` layer; the shore's animals stay under them). Its visit takes the place `corner`, which no other visitor takes, so it does not stop the dragonflies of the bank or any other animal and nothing stops it; its weights and year are the dragonflies' (by day, April to October, never in rain or a strong wind); a visit of 90 seconds in about one window of 4 minutes in three (a window of 240 s, a chance of 0.35).

**The sky's small lights** (the owner, 2026-12-27: twinkling stars, sun rays; DEC-215; `game/sparkle.js`, `art/sky.js`, `lightView.js`). **The stars** are 150 sprites of one soft dot (they were a Graphics of circles): each dims and brightens at a rate of its own, a period of 2 to 9 seconds, a small one by a sixth to a third of its brightness and a big one (ten in a hundred) by almost half, in a squared wave so a star lingers bright and dips now and then; reduced motion keeps them at full brightness. **The rays of the sun** are a fan of 11 long beams from one picture, added over the sky, turned a little and breathing over 13 to 40 seconds; each a soft beam with no hard edge, barely there under a high sun and faint in the golden hour (DEC-220). They lie in the sun's layer, under the mountains and the trees, so a low sun behind the trees throws its rays over them. No new texture beyond the two pictures; the animation is a function of the clock (`lightView.animate(t)`), once a frame.

**The far shore's meadow** (the owner, 2026-12-27: the band between the far forest and the water was flat; a mock-up of two options, then "Build A only"; DEC-214; `art/meadow.js`, `meadowView.js`). The band is about 35 units high, under the front row of the far forest, and the water has to start at the far shore, so the shore line stays straight; the band gets its form from what lies in it. Three slow swells (a shaded one far, two lit ones near: warm in the growing season, white under snow), 26 patches of light and shade, a gradient (shade under the trees, light at the water), 420 blades of grass in clumps, thicker and taller toward the water, a fringe of 90 taller blades along the water that breaks the dark line, and 14 strips of pale gravel (none under snow). All of it is on the forest layer, so the lake's mirror carries it; it adds no texture. The reeds, shrubs and boulders of the other option were left out (the owner's choice).

**The light on the trees** (the owner, 2026-12-28; DEC-218; `game/shade.js`, `art/rim.js`, `shadowView.js`, `treeView.js`). **The rim:** in the golden hour (as strong as the sun's glow along the horizon, so cloud takes it) a thin warm edge shows on the side of each tree that faces the sun. It is a flat white copy of the tree's silhouette (a conifer, or a leafy tree's crown), painted at half the tree's resolution, drawn behind the tree 2.8 units toward the sun and tinted with the sun's colour. The copies are made one tree in a frame while the rim is wanted (all at once in the first look, when the scene opens at a low sun) and freed when it goes, like the snow; a crown's copy follows its leaves. **The shadows:** at the foot of each tree of the front row (the second row on the mounds stands behind the bank: none), wider than a sapling, a soft oval from one shared texture lies on the grass just under the bank's lip, away from the sun: the oval is a little wider than the tree under a high sun and stretches to 380 units in the golden hour (as long as the tree is tall times how low the sun is); a sun in the middle of the sky throws it straight down. It fades with the sun (cloud, dusk) and is none at night, and turns a cool blue under snow.

**The trees' look** (the owner, 2026-12-28; DEC-217; `art/trees.js` `PUFFS`, `art/haze.js`, `treeView.js`). **A maple's crown** is nine puffs of leaves, each its own rounded mound: lit on its upper side, dark beneath, so a crown has a scalloped edge and a dark gap where two puffs meet (it was one ellipse of leaves, a flat cloud). The upper puffs are drawn first and the lower ones over them. **The back trees** (the second row on the mounds, and a little the conifers of the back layer) are mixed toward the haze of the air when their pictures are painted (36% and 12%), under the grade of the light: they are paler and cooler than the trees in front, and darken with the night. **The young trees** in front of the big ones are drawn no smaller than about two thirds of their kind’s size, so that each reads as a tree and not as a shrub (the owner, 2026-12-29; DEC-239).

**The composition** (the owner, 2026-12-27: "build it", after two mock-ups; DEC-209; `art/landscape.js` `FAR_RANGE`; the reeds were `art/bank.js`, now `art/corner.js`, `foregroundView.js`, mock-up `mockups/lake-compose.png`). The picture had all its interest in the right quarter, with the tall peak right above the trees so that the two fought, and nothing in front of the water. Now **the tall peak stands in the left third**, steep on both faces, and the range right of the saddle is a low calm shoulder: the sky behind the trees is quiet, and the eye goes from the peak, over the water, to the trees. **Big dark reeds stand in the bottom right corner**, in front of everything (the `foreground` layer, between `litter` and `falling`): nine clumps of cattails and tall grass, 100 to 440 units high, held to the right edge, with their feet below the bottom edge (a taskbar covers them), over the water only and not in the reflection. They are drawn once at full size (`frontPicture`), take the colour of the season's reeds but far darker, lean slowly in the wind and stand in the light of the front trees. The three depths of the picture are the mountains, the far shore with the bank, and these reeds. Not built (the owner chose against them): an island in the middle of the lake and a spruce bough hanging from the top right corner.

![The lake with the peak in the left third and the near reeds](mockups/lake-compose.png)

**The near corner is a flower bank with cattails behind it** (the owner, 2026-12-29: "redraw reeds and flowers to look more real", after two mock-ups; DEC-235; `art/corner.js`, `foregroundView.js`). It takes the place of the nine dark clumps of the paragraph above. A tufted bank with a few stones rises into the corner, with flowers in drifts by kind (oxeye daisies and purple spikes from the spring; black-eyed Susans and purple coneflowers once the blossom of spring is over), and behind them five clumps of cattails, taller toward the corner, with long bent leaves, velvet brown heads and a pale spike on each. The greens are drawn in pale shades and tinted with the season; when the autumn turns the land, the flowers give way to dry brown heads, and under snow a blanket with dry grass through it covers the bank. Only the cattails lean in the wind. The whole corner is lifted by the height of a taskbar or a Dock (`host.safeArea`, at most 140 units) so that no flower is hidden. The dragonfly of the corner perches on the spikes, and its darts stay above the flowers.

**Butterflies in the near corner** (the owner, 2026-12-29: flowers "to attract butterflies"; DEC-236; `game/animals.js` `nearButterfliesAt`). One or two, a monarch or a sulphur, 14 times life (the far ones are 4), come in over the water, land on the heads of the flowers that are out, sip and go: the flight of the other butterflies, faster and wider. They are a visitor of their own (`nearwings`, place `nearflowers`), with the butterflies' months and weather, counted by the setting Animals, and none where no flower is out.

**Does on the far shore** (the owner, 2026-12-29: "add any animals to the far shore, it's flat and large there"; DEC-237; `game/animals.js` `farDeerAt`). One doe, half the time two, at half the size of the deer of the near bank, comes out of the far forest, grazes on the flat grass (the head and the shoulders down, the legs straight, side-on, then up to look: the pose `graze` of `deerPose`, DEC-240), walks to the water, drinks facing the lake, grazes again and goes back into the trees, in about five minutes at most. At the water the head goes down only facing the lake, never sideways. Only a doe near the water is seen in it. A visitor of their own (`fardeer`, place `farshore`), so they never keep an animal of the near bank away, with the deer's months, hours and weather, counted by the setting Animals.

**Two fixes to the picture** (the owner, 2026-12-27, DEC-210; `waterView.js`, `index.js` `shadowFills`). The far shore is **one line**: the dark edge of the forest layer, with its mirror under it; the pale line of the water's surface that lay right beside it (two lines, `Re M-111`) is gone. The **shadow on the far range's flank** (the face away from the sun) is strongest under the summit and thins to almost nothing at the foot, a gradient over each shadow's own height, so a tall face is no longer one flat dark wedge with a sharp tail.

### 4.4 The host's time, place and weather settings

The lake uses the Settings section "Time and weather" as it is (DEC-108). It adds no setting and no code for one: everything arrives in `host.world`.

| Setting | On the lake |
| --- | --- |
| Real time | today's date and the clock |
| City | the length of the day and the hemisphere; with live weather on, also the city's time zone (DEC-105) |
| Use live weather | real cloud, rain, snow, fog and wind; off, the host's simulated weather |
| Simulated: a held season | one fixed day (below), with a held weather or one that changes by itself |
| Simulated: a year in 12 days, or in 12 hours | the season day runs, one every 48 minutes or every 2 minutes; the time of day still follows the computer's clock |
| The city, time and weather line | the host's (DEC-161) |

A simulated world does not use the city, so its days are the northern ones: a held spring is 5 April, summer 15 July, autumn 20 October and winter 15 January. The table in 4.2 is chosen so that these days look like their season: on 5 April every leafy tree has young leaves and the dogwood and the banks are in flower; on 20 October every leafy tree still has most of its leaves and all but the ginkgo are in autumn colour; the ginkgo is only starting to turn, as real ones are then.

## 5. Look and sound

**Layers, back to front:** sky gradient; stars; sun or moon with a halo; clouds; far mountains; near ridge; far forest; mist; water with mirrored land, ripples and glints; back banks (the mounds the trees stand on); back trees; front trees; banks, reeds and flowers; the near corner; falling things, fireflies, rain, snow, fog.

**Style:** flat shapes in a few tones, soft colours, light from the sun's side. The mountains and banks are the calm part; the detail is in the trees.

**Trees:** real limbs and bark, and crowns of single leaves in each species' shape, in five tones with a darker mass behind. The far forest uses simple shapes. **The conifers** (the owner, 2026-12-27, DEC-207; `art/conifers.js`): a spruce is a stack of tiers, each a skirt of drooping boughs (a finger at the end of each, a notch between, a short bough here and there, one side a little wider) with a dark underside, a body tone and a lit right side with a few sprays of needles, and a thin leader at the top; no two spruces are one triangle. A pine is a leaning trunk with a flare and bark plates, limbs that curve up, and pads that are clumps of six lobes (dark below, lit on the upper right, a bright touch, needles at the rim). Paths use absolute commands only, as the snow's white copy (`art/snow.js`) moves only those: the snow lies along every bough. The bare leafy trees keep their wood with thicker twigs (a stroke of at least 1.3 units). One tall spruce (seed 61, at 1.32 times) stands in front at the right edge, cut by it, so the bank has a near tree and three depths. **Every tree of the bank stands 20% larger** than the mock-ups drew it (`TREE_GROWTH` in `art/trees.js`, applied in `sizeOf`).

![The five leafy trees in spring, summer and autumn](mockups/trees.png)

**Art sources:** all drawn in code, original, from pure shape modules that return lists of operations; no image files (`atlas: null`).

**Layout:** design size 1920 x 1080. The lake has one bank, held to the right edge (DEC-201: no bank on the left, the open water is where the ducks, geese and fish live); the far shore runs along the whole width; a wider screen shows more water and mountains. Down to 4:3 nothing important is cut. The desktop icons and the taskbar cover only banks, trees or water.

**Sound:** none.

## 6. What it needs from the platform

```json
"capabilities": { "data": ["weather@1"], "place": "coarse", "net": null },
"fps": 15,
"atlas": null,
"options": [{ "id": "animals", "type": "choice", "default": "lively" }]
```

Nothing new from the host: `host.world`, `host.clock`, `host.safeArea` and `host.settings.reducedMotion` are enough.

## 7. Budget and performance

- **The crowns are drawn once into textures**, not every frame: a few thousand leaf shapes a tree. A tree is redrawn when its colour or its amount of leaves moves a step (a few fixed steps for each change), one tree at a time and at most one in a frame. In real time that is a few redraws a day at most; with a year in 12 hours all of autumn passes in three hours, so step 2 measures the time one crown takes.
- **Light** is a tint on the layers, so the hour does not redraw them.
- **Water:** the reflection is the land drawn mirrored into a texture half the screen's size, drawn from the land layers (no full-size picture of the land), shown as 2-unit rows that shift sideways (DEC-213: rows of 4 made visible steps; the ripple's phase step is halved, so the wave is the same); the texture was a third before, and the small trees of the hills dotted; not a displacement filter (DEC-181). **The sun path** (DEC-213, `waterLife.js`, `game/life.js` `glintAt`, `art/weather.js` `roadPicture`): under the sun or the moon a soft road of light runs from the far shore to the viewer, narrow far away and wide near, with up to 64 flickering dashes in it, most in its middle; a low sun (the golden hour) makes the road warmer, stronger and narrower and the dashes wider and more of them, in the colour of the sun. Cloud and rain dim it as they dim the glints.
- **Memory:** the aim is 40 MB over the empty host at 1080p, inside the app's 320 MB (Windows) and 410 MB (macOS). Full-screen textures are the risk on a 4K screen (about 33 MB each), so the sky and water are gradients and shapes, not screen-sized pictures.
- **Frame rate:** 15, as the farm house. Ripples and sway are slow; measure whether 15 looks smooth.
- Paused when the desktop is covered (the host's setting).

## 8. Offline behaviour and privacy

With no network or no consent the host's simulated weather is used and the scene is complete. The scene sends nothing and reads no personal data; the place and the weather request are the host's (`platform/02`).

## 9. Build steps and tests

Five steps. Each ends in something to look at, and may take more than one PR to stay under about 400 lines a PR.

| Step | What | Gate |
| --- | --- | --- |
| 1. The still picture | `scenes/lake/` from the template; sky, mountains, banks, water with its mirrored land; the trees (five leafy, spruce, pine, far forest); a summer day | the contract test passes; the same seed gives the same shapes; memory and frame time measured on an integrated GPU; the owner approves a shot |
| 2. The day and the year | light, sun, moon, stars; season colours, blossom, flowers, leaf fall, bare winter | unit tests of the arcs, palettes and season tables, polar day and night included; shots at four hours and of the four held days; a year in a day runs with no visible stall |
| 3. Weather and movement | clouds, rain, snow, fog, wind, ripples; fish, flocks, petals and leaves, fireflies, reduce motion | shots of each weather kind; unit tests of the event windows |
| 4. The animals | heron, deer, ducks, butterflies, dragonflies, geese, the shooting star | unit tests of the windows and of one visitor at a time; the owner approves a shot of each |
| 5. Finish | measure, baseline pictures, leave development mode | `npm run measure:switch` within the budget |

**How each step is built:**

1. A branch for the step. Step 1 starts with `npm run new-scene -- lake "Lake"`, which makes a development scene (`"dev": true`: `npm run dev` lists it, a release does not ship it), and moves this file to `scenes/lake/DESIGN.md`.
2. The pure rules and shapes first, with their tests in `scenes/lake/tests/`, then the drawing.
3. Look at it with `npm run dev:scene -- lake`: a clock to move, and the World panel to pin a season or a weather.
4. Take the shots the step's gate asks for, for example `SHOT_SCENE=lake SHOT_AT=2026-04-05T13:00 npm run shot -- lake-spring 1920x1080 window 2`, and compare them with the pictures here.
5. `npm run verify -- --quick` (the full run where `CLAUDE.md` asks for it), then the PR.
6. Step 5 takes `"dev": true` out, once `npm run measure:switch` is within the budget.

The mock-ups were drawn by throw-away scripts that are not in the repository; the owner's computer keeps them as a start for steps 1 and 2.

**Tests:** the pure rules in `scenes/lake/tests/` (season tables with no jump between days, the leaves and flowers of the four held days, event windows, sun and moon arcs, fixed seed); a golden hash of the state at fixed moments; the contract test; baseline pictures. Hand checks on Windows and the Mac: the look on a 4K and an ultrawide screen, a whole day in the dev kit.

## 10. Open questions and out of scope

**Open (the owner decides):**

1. **Name** in the tray: "Lake" is a placeholder.

**Out of scope:** boats and people (DEC-233), any other click (only the pebble, DEC-226), sound, moon phases.
