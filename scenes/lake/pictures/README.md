# The lake: pictures of the scene

The main pictures of the lake as it is now (after the 3D fish, `main` of 2026-12-25), 1920 wide, window mode, with the title bar cropped. Replace them when something major changes in the look (a new season palette, a new animal, a new light). Each scene keeps its own pictures in `scenes/<id>/pictures/`.

| File                | Moment (local clock, the default place)                   | What is in it                                                  |
| ------------------- | --------------------------------------------------------- | -------------------------------------------------------------- |
| `lake-spring.jpg`   | 2027-04-20 10:04:07, simulated weather (cloudy)           | blossom, petals, three geese floating on the open water        |
| `lake-summer.jpg`   | 2027-07-15 11:35:27.33, simulated weather (clear)         | a bass leaping near the front, with its reflection and rings   |
| `lake-autumn.jpg`   | 2027-10-20 18:21:50, weather pinned to clear              | autumn crowns and leaves, a flock of geese on the water at dusk |
| `lake-winter.jpg`   | 2027-01-15 10:30, weather pinned to snow                  | snowfall, snow on the banks and the mountain tops, ice          |
| `lake-night.jpg`    | 2027-07-15 22:07:23.4, weather pinned to clear            | full moon, stars, fireflies and a shooting star                |

How they were taken: a throw-away Playwright script (the launch of `scripts/shot.mjs`: a window of 1920x1080, the manual clock, a fixed seed) sets the clock to the moment (the visits of animals come from the clock, `shared/events.js`, so a moment inside a visit shows the animal), pins the weather where the table says so (`host.world.preview.set({ kind })`, what the dev kit's World panel does), runs one scene update of 2.1 s so that the light is read before any visit is looked at, then 240 steps of 1/30 s. The pictures do not repeat to the pixel between a Mac and a Windows computer. A winter picture with an animal needs snow on the ground and dry weather together, which the simulated Atlanta winter hardly gives.
