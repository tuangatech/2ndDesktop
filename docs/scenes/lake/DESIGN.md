# Scene: Lake (`lake`)

Status: **design draft, nothing built.** The look and the first set of moving things were chosen by the owner from mock-ups (2026-12-19). **Version: not set.** No version of `platform/03` 6.1 has this scene yet, and a feature is not built before its version starts: the owner sets the version before step 1 of section 9.

It will live in `docs/scenes/lake/` until `scenes/lake/` exists, then this file moves next to the code (`platform/01`, appendix A).

## 1. Summary and vibe

A still lake between two wooded banks, with layered mountains behind it and a far forest across the water. It shows the real season, weather and time of day where the player lives: the sun crosses the sky, the moon and stars come out, the trees change through the year.

**Tone:** calm and quiet, a place to rest the eyes. Nothing needs the player, nothing can go wrong, nothing flashes. It is the farm house with far fewer things happening: no people, no animals to care for, no record.

![Autumn](lake-autumn.png)

![Spring](lake-spring.png)

![Night](lake-night.png)

The pictures are mock-ups (still, 16:9, drawn by a throw-away script). The scene draws the same shapes in its own modules; small differences are expected.

## 2. The player's experience

- **First minute:** the lake in the light of the real moment; the water moves, clouds drift, the trees sway a little.
- **A normal hour:** now and then a fish jumps and leaves rings; in daylight a small flock crosses the sky.
- **Over the day:** dawn with mist on the water, a clear day, a warm evening, a night with the moon, stars and, in summer, fireflies.
- **Over the year:** fresh greens, blossom and tiny flowers on the banks; deep summer green; the maples, ginkgo, dogwoods and birches turn and drop their leaves while the conifers stay green; bare branches and snow.
- **After a week away:** the scene shows that day, with nothing to catch up.

## 3. Interaction

- **Desktop mode: none.** The tray has the status line (for example "Lake: autumn evening, light rain") and the host's usual items. No scene actions.
- **Window mode:** the same picture. No clicks.
- **Options:** none in the first version, so Settings has no "This scene" section.
- **Reduce motion:** no sway or shimmer, slower ripples and clouds, no flocks and no jumping fish. The picture still follows the day and the year.

## 4. Rules and state

**No record and no saved state.** Everything is a function of `host.clock`, a fixed seed (`makeRng`, so the trees are the same at every launch) and the `host.world` snapshot. The scene has no copy of the season curve, the weather simulation or the sun.

### 4.1 Time of day

- **Sun:** on an arc from `daylight.sunrise` to `sunset`, rising behind the left mountains and setting behind the right. **Moon:** on an arc from sunset to sunrise. No moon phases in the first version.
- **Light:** four palettes (day, golden hour, night, overcast) blended by `nightness`, the time to sunrise or sunset, and `weather.cloud`. Far layers lean toward the sky colour, so depth holds in every light.
- **Stars** fade in with `nightness` and out with cloud.

### 4.2 The year

Colours blend day by day from `season.day` (the host has already shifted it for the southern hemisphere), so no season switches in one frame. Each leafy tree has its own offset of a few days, so they do not all change at once. The dates are proposals:

| Tree | Shape | Leaves out | Turns | Autumn colour | Bare from |
| --- | --- | --- | --- | --- | --- |
| Red maple | egg-shaped, three-lobed leaves | early April | mid-September | scarlet, crimson | late October |
| Dogwood | low, wide, in flat layers; white or pink flowers mid-April to mid-May | early April | late September | burgundy, red berries | early November |
| Sugar maple | full round crown, five-lobed leaves | mid-April | early October | orange, gold, flame | early November |
| Birch | two slim white stems, hanging twigs | early April | early October | gold | early November |
| Ginkgo | upswept limbs with gaps, fan leaves | late April | late October | bright yellow, falls within days | mid-November |
| Spruce, pine | tall dark conifers | always | never | stay green | never |

- **Banks:** drifts of tiny white, yellow, pink and lavender flowers, April to June. Reeds turn straw-coloured in autumn. Fallen leaves lie under the trees and float near the shore.
- **Winter** (not drawn yet, section 10): bare branches, snow on conifers, banks and mountains by `snowCover`, a rim of ice along the shore while the snow lies.

### 4.3 What moves

| What | When | How it is decided |
| --- | --- | --- |
| Reflections rippling, sparkle under the sun or moon | always | the clock; stronger ripples with `weather.wind` |
| Clouds drifting | by `weather.cloud` | how many and how strong from the cloud amount, speed from the wind |
| Trees and reeds swaying | always, gently | `weather.wind` |
| A fish jumps, rings spread | windows of 45 s, about 1 in 4; more at dawn and dusk; none with snow on the ground | the window's hash: whether, where, when |
| A flock of birds crosses | windows of 3 min, about 1 in 3, in daylight without heavy rain or snow | the window's hash: size, height, direction |
| Spring petals, autumn leaves fall and float | while blossom lasts; while leaves turn and drop | amount from the season day and the wind |
| Fireflies | summer nights without rain | seeded paths along the banks |
| Rain rings, snow, fog, morning mist | by the weather; mist at dawn from spring to autumn | `precipitation`, `snowShare`, `fog` |

An event is found from the hash of its time window, so there is no timer and no state: after a gap or a jump of the clock the scene is right at once, and a test can pin any moment. An event reads the world at the start of its window, so a weather change does not remove a flock halfway across.

**Later, not in the first version:** a heron, ducks with ducklings, a deer at the shore, butterflies, dragonflies, geese in a V, a shooting star.

## 5. Look and sound

**Layers, back to front:** sky gradient; stars; sun or moon with a halo; clouds; far mountains; near ridge; far forest; mist; water with mirrored land, ripples and glints; back trees; front trees; banks, reeds and flowers; falling things, fireflies, rain, snow, fog.

**Style:** flat shapes in a few tones, soft colours, light from the sun's side. The mountains and banks are the calm part; the detail is in the trees.

**Trees:** real limbs and bark, and crowns of single leaves in each species' shape, in five tones with a darker mass behind. The far forest uses simple shapes. The conifers of the mock-up are plainer than the leafy trees and get the same level of detail when built.

![The five leafy trees in spring, summer and autumn](trees.png)

**Art sources:** all drawn in code, original, from pure shape modules that return lists of operations; no image files (`atlas: null`).

**Layout:** design size 1920 x 1080. The left bank is held to the left edge and the right bank to the right edge; a wider screen shows more water and mountains. Down to 4:3 nothing important is cut. The desktop icons and the taskbar cover only banks, trees or water.

**Sound:** none.

## 6. What it needs from the platform

```json
"capabilities": { "data": ["weather@1"], "place": "coarse", "net": null },
"fps": 15,
"atlas": null,
"options": []
```

Nothing new from the host: `host.world`, `host.clock`, `host.safeArea` and `host.settings.reducedMotion` are enough.

## 7. Budget and performance

- **The crowns are drawn once into textures**, not every frame: a few thousand leaf shapes a tree. They are redrawn only when the season colours have moved far enough, never more than a few times a day.
- **Light** is a tint on the layers, so the hour does not redraw them.
- **Water:** the reflection is the land drawn mirrored into a half-size texture, shown as horizontal strips that shift slightly. A displacement filter is the other way; step 5 measures both.
- **Memory:** the aim is 40 MB over the empty host at 1080p, inside the app's 320 MB (Windows) and 410 MB (macOS). Full-screen textures are the risk on a 4K screen (about 33 MB each), so the sky and water are gradients and shapes, not screen-sized pictures.
- **Frame rate:** 15, as the farm house. Ripples and sway are slow; measure whether 15 looks smooth.
- Paused when the desktop is covered (the host's setting).

## 8. Offline behaviour and privacy

With no network or no consent the host's simulated weather is used and the scene is complete. The scene sends nothing and reads no personal data; the place and the weather request are the host's (`platform/02`).

## 9. Steps and tests

One PR each, about 400 lines at most.

| Step | What | Gate |
| --- | --- | --- |
| 1 | `scenes/lake/` from the template; sky, mountains, banks, water, summer day | the contract test passes; the owner approves a shot |
| 2 | The tree modules (five leafy trees, spruce, pine, far forest) | the same seed gives the same shapes; shots against `trees.png` |
| 3 | Time of day: light, sun, moon, stars | unit tests of the arcs and palettes; shots at four hours |
| 4 | The year: colours, blossom, flowers, leaf fall, bare winter | unit tests of the season tables; shots of four seasons |
| 5 | Water: reflections and ripples | frame time and memory measured on an integrated GPU |
| 6 | Weather: clouds, rain, snow, fog, wind | shots of each weather kind |
| 7 | Events: fish, flocks, petals and leaves, fireflies, reduce motion | unit tests of the windows |
| 8 | Measure, baseline pictures, leave development mode | `npm run measure:switch` within the budget |

**Tests:** the pure rules in `scenes/lake/tests/` (season tables with no jump between days, event windows, sun and moon arcs, fixed seed); a golden hash of the state at fixed moments; the contract test; baseline pictures. Hand checks on Windows and the Mac: the look on a 4K and an ultrawide screen, a whole day in the dev kit.

## 10. Open questions and out of scope

**Open (the owner decides):**

1. **Version.** v0.4 is the shop street; the lake needs a version of its own or a place next to it.
2. **Name** in the tray: "Lake" is a placeholder.
3. **Winter** has no mock-up. Draw one before step 4, or judge it in the dev kit.
4. **An option "Moving things: all, few"?** Not planned; the simpler way is no option.

**Out of scope:** boats and people (tried in a mock-up and removed by the owner), clicks, sound, moon phases, the later animals of 4.3.
