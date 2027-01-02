# Changelog

What changed in each version, for the people who download it. The text under a version is the first thing its Release page shows (`scripts/release-files.mjs notes`), so write it for a player, not for a developer. Versions before 0.3 were never published.

## [Unreleased]

## [0.4.3] - 2027-01-02

A shorter tray menu, new birches and an aged fence at the farm house, and a quicker change of scene. For Windows 10 and 11 (x64) and Apple-silicon Macs (macOS 13 or later); like 0.4.2 it is not signed, so each system warns once when it is first opened.

**The app**

- The tray menu is shorter: your scenes are listed in the menu itself, so one click changes the scene. Sound is now only in Settings, General.
- On Windows, "Feed fish" and "Scatter hay" have left the menu: click the window or double-click the desktop. On a Mac both are still in the menu.
- The menu no longer starts with the season and temperature, or with the place of the live weather. The label on the desktop and Settings, "Time and weather", say it.
- Rest the pointer on the "2" icon to see the version.
- Settings that are on or off are now switches, at the right of their row.
- A quicker change of scene: the fish tank comes up in much less time, and every new scene appears with a shorter fade.

**Farm House**

- Two kinds of birch: a tall silver birch with long hanging limbs and a clump of three white stems take turns along the yard, and no two are alike.
- The fence has aged: its posts lean a little, its boards sag and the white paint has worn through to silver wood. Snow now settles on it.
- A click in the window now scatters hay.
- The animals walk round the hay instead of through it.

**Mac**

- On the desktop, the bottom of every scene and the city label are no longer cut off on a screen without a Dock.

## [0.4.2] - 2026-12-29

A year in 12 hours, new trees at the farm house, and a lake with more life. For Windows 10 and 11 (x64) and Apple-silicon Macs (macOS 13 or later); like 0.4.1 it is not signed, so each system warns once when it is first opened.

**Time and weather**

- A new choice, "A year in 12 hours", under Settings, Time and weather, Simulated, passes a month about every hour: a year from 6 in the morning to 6 in the evening, and another through the night. It takes the place of "A year in a day".
- A new install starts in it, so switch to Real time for your own day and weather. If you already use the app, nothing changes for you.
- Its days are short ones: it gets dark at about 5 in the afternoon, in summer too. Every winter in it snows.

**Lake**

- A skipping pebble: click the water, or double-click it on the Windows desktop, and a stone skips across to that spot. Now and then a fish jumps where it sank.
- The near corner is now a flower bank with cattails behind it: daisies from spring, coneflowers and black-eyed Susans in summer, dry heads in autumn and snow in winter. It stands above the taskbar or the Dock, and large butterflies come to its flowers.
- Deer come out of the forest across the lake: one or two does graze on the far shore and drink at the water, mostly at dawn and dusk.
- Animals, fish and birds come much more often. For the quieter lake you had, choose Calm under Settings, This scene, Animals.
- The canoe is gone: the lake is now all nature.

**Farm House**

- New trees: six tall white birches, a cherry and a dogwood, with real branches, single leaves and flowers. They take the place of the redbud, the peach, the maples and the oak.

**Fish Tank**

- Click the water (on Windows, double click the desktop) and all the fish come to the spot, not only the one that eats.
- Rest the pointer and they come to look, one by one. Move it slowly and they follow. No fish swims away from it any more.
- The stingray now and then noses along the sand, or digs itself in until only its eyes show and then shakes off in a cloud. In the window, a click brings it out.
- On the desktop, the sea floor now stands on the taskbar or the Dock, so they no longer hide the stingray and the crabs.

**The app**

- The first hint of a new window, about putting the scene on your desktop, now shows in every scene and points to the “2” icon. It goes once you click the scene or use it from the tray.
- On the desktop, a taskbar or Dock that appears, moves or grows while a scene runs is now noticed, and the fish tank and the lake move up above it.
- On a second screen, the name of a place just chosen is drawn on the screen again, not off its edge.

## [0.4.1] - 2026-12-28

A third scene, the lake, and a shorter tray menu. For Windows 10 and 11 (x64) and Apple-silicon Macs (macOS 13 or later); like 0.4.0 it is not signed, so each system warns once when it is first opened.

**Lake (new)**

- A still lake under mountains, with a wooded bank, that shows your time of day, season and weather. Choose it in the tray menu under Scenes. There is nothing to click, nothing to save and no sound.
- The sun, the moon and twinkling stars, six kinds of cloud, rain, snow and fog, and a warm glow at sunrise and sunset.
- The trees change with the year: fresh leaves and blossom in spring, gold and red in autumn, bare and snowy in winter. Leaves and petals come down in short gusts.
- Animals visit now and then: a heron, deer, ducks and geese, fish that jump, butterflies and dragonflies, flocks of birds, fireflies on summer nights, a canoe, and a shooting star if you are lucky.

**Tray menu**

- The menu is shorter and has small icons. Checking for updates, error reports, diagnostics and About are in Settings.
- "Use live weather..." left the menu: the switch is in Settings, "Time and weather".

**Privacy**

- Once a day the app now sends a count to the project's server: the scene in use, the app version, Windows or macOS, desktop or window, and a random number that changes each month. The server notes the country and does not keep your IP address. It cannot be turned off; `PRIVACY.md` says more.

**Desktop mode**

- On a large screen the app could draw every pixel of it instead of at most 1600 x 900, which took more memory (about 50 MB on a 2560 x 1600 screen).

**Fish Tank**

- The fish use the whole tank: out to the sides, up to the surface and down to the sand. They dart a little faster for a flake that is far away.
- Now and then a fish goes down to the sand, tips its head and pecks at it, raising a little puff of sand.
- Fish no longer swim through the weeds and sponges on the rock.
- The stingray is bigger and the crabs are smaller. Corals no longer poke through the stingray, and a crab scuttles out of its way.

**Farm House**

- The animals walk more briskly, curve into their turns, and eat with their mouths in the hay.
- Hay can be scattered into the dusk, until the cows start heading to the barn.

**Double-click the desktop (Windows)**

- Double-click an empty spot to feed: hay appears there in the farm house, a flake drops in the fish tank.

**The app**

- The Windows installer is smaller.
- If a scene stops working, the app loads it again, and goes back to the fish tank if it keeps failing. Before, the window could stay frozen or blank.
- Switching between the desktop and a window twice in quick succession no longer leaves the window stuck full screen behind the icons.

## [0.4.0] - 2026-12-22

Livelier fish, calmer farm house animals and a lighter app. For Windows 10 and 11 (x64) and Apple-silicon Macs (macOS 13 or later); like 0.3.1 it is not signed, so each system warns once when it is first opened.

**Fish Tank**

- The fish keep apart from each other and stay out of the rock. Their bodies are softer, their fins move, and they turn without a jump.
- A copperband butterflyfish takes the place of the second angelfish, and two kelps stand on the sand.

**Farm House**

- The animals turn, walk, look aside at a noise and breathe more like real ones.

**The app**

- A new Settings switch keeps the city label on the desktop. The city is edited with a pencil, and the label sits a little higher over the taskbar and the Dock.
- The app uses less memory, and a watchdog replaces a scene that gets slow or stuck.

## [0.3.1] - 2026-12-17

The fish tank is a 3D reef now, and the farm house animals are solid 3D bodies. For Windows 10 and 11 (x64) and Apple-silicon Macs (macOS 13 or later); like 0.3.0 it is not signed, so each system warns once when it is first opened.

**Fish Tank**

- The fish are new: solid bodies with scales, fin rays and glossy eyes that swim by beating their tails, turn round in arcs through the depth of the tank and pass in front of and behind each other.
- A small blue-spotted stingray rests on the sand and swims up into the water and down again. Click it and it takes off.
- Light from the surface: a slow net of light on the sand and faint rays in the water.
- A big rock with two openings, corals, sponges and a few weeds now stands in the tank, with gray rocks far behind it, out of focus. The fish swim in front of it, behind it and round it, and a flake of food is still eaten before it reaches the sand.
- The bubbles are balls of glass with depth: the rock hides the ones behind it.
- The tank is always the same: six fish, two of each kind, the same rock, corals and weeds every time you open it. Nothing is saved, so there is nothing to lose, and the tank you had before is replaced by this one.
- No more growing or hunger: every fish is full size and full colour. There is no daily limit and no drowsy fish; feeding is just for fun.
- "Feed fish" drops up to five flakes, and the closest fish come to eat them. "Feed everyone" is gone.
- No more eggs: there are no new fish, and the tray no longer offers "Hatch egg".
- The crab is new too: solid, with eyes on stalks, claws and eight jointed legs that step as it walks, on the sand below the rock.
- The tank asks a little more of the computer: about 20 MB more memory and half a second more to open.

**Farm House**

- The horses, cows and sheep are solid 3D animals that look and walk like the real ones: they face the way they walk, in any direction, walk across the yard near and far, and the sheep lie down now and then. The hay is a heap of straw, and the horses are a little bigger.
- The light of the barn door lies under the animals, not over them.

**The app**

- Desktop mode opens on the screen the window is on, and remembers it. A double click on the window's header puts the scene on the desktop.
- The app follows your system's "reduce motion" setting with a lower frame rate.

**Known problems**

- The 3D scenes ask more of the computer than 0.3.0 did, more memory and a little more time to open; on a weak computer they may run less smoothly.
- The tank has no third rock pile yet, so on a very wide screen (21:9 and wider) the sides of the tank are bare.

## [0.3.0] - 2026-12-10

The first public preview, for Windows 10 and 11 (x64) and Apple-silicon Macs (macOS 13 or later). It is not signed, so each system warns once when it is first opened.

**One living scene on your desktop**, behind the icons or in a small window. It pauses when the desktop is covered or hidden, and everything you can do is also in the tray menu (the menu bar on a Mac).

**Scenes**

- **Farm house** (0.1.0): a stone farm house seen through the day, the season and the weather. Horses, cows and sheep graze and go into the barn at dusk, birds and an owl come by, the garden follows the year, and "Scatter hay" brings the nearest animals over.
- **Fish Tank** (0.1.0): a small reef with clownfish, blue tang, angelfish and a crab or two on the sand. Drop a few flakes and the closest fish come to eat. You can turn the bubbles down and stop the fish following your pointer.

**Time and weather**

- Real time or a simulated world: a year in 12 days, a year in a day, or one season and weather that you hold.
- Live weather for a city you choose, off until you turn it on. While it is on, the scene follows that city's clock.

**The app**

- A Settings window: always on top, launch at login, sound, what to do when the desktop is covered, updates, and what can leave your computer.
- Once a day the app asks this project's download page for the newest version number and tells you when there is one. It installs nothing, and you can turn the check off.
- "Send error report..." shows exactly what would be shared before you share it. There is no account and no telemetry.

**Known problems**

- The app is not signed. On Windows, "Smart App Control", when it is on, may block it with no way to allow a single app.
- An update is a new download of the installer; on a Mac the first-open steps come again.
- Intel Macs are not supported.
