# Writing a scene

A short path from nothing to a scene that runs, has its options in Settings and is tested. It points to the documents that hold the details; it does not repeat them. The contract is in `platform/01` section 8, the options in section 11.2, the world in section 10.2.

## 1. Make the folder

```
npm run new-scene -- my-garden "My garden"
```

This copies `templates/scene/` to `scenes/my-garden/`: `scene.json`, `index.js`, `state.js` and a unit test of the record. The new scene is a **development scene** (`"dev": true`): `npm run dev` lists it under Scenes, tests run it, and a release does not ship it until you take that line out.

## 2. Fill in `scene.json`

The host reads it without running your code (`platform/01` section 8.2 has the full table). What to write now:

| Field | What |
| --- | --- |
| `id` | the folder name: 3 to 32 lowercase letters, digits and dashes, a letter first |
| `name` | plain text, at most 40 characters, no `&` (it goes into the tray menu) |
| `summary` | one line, at most 100 characters, plain text, no `&` (the store card will show it) |
| `version`, `schema` | `0.1.0`; and the version of your record's format (`1`) |
| `authors`, `license` | a list of one to ten names of at most 40 characters; `{ "code": "MIT" }` |
| `fps`, `atlas` | optional: a frame-rate hint from 5 to 30; `null` for a scene drawn in code |
| `hint` | optional: one line in front of the first-launch hint in window mode, for example how to play; plain text, at most 100 characters |
| `capabilities` | what you ask for (section 4 below) |
| `options` | your preferences (section 3 below) |

The host checks `id`, `name`, `version`, `schema`, `license.code`, `fps`, `atlas`, `dev` and `options`, and the shape of `summary`, `authors` and `hint` when they are there. A unit test asks for `summary` and `authors` of every scene in this repository, the template included. The other rows of the table (`apiVersion`, `minHost`, `thumbnail`, `budget`) are the catalog's, for when scenes come through the store; nothing in the app draws a scene's picture yet (DEC-109).

## 3. Options: your page in Settings

List your preferences under `options` (a toggle, a choice, a number or a text, each with a default) and write no settings screen. The host draws them in **Settings, This scene**, saves them, checks every change and gives you a complete set:

- read `host.settings.options` once in `create(host)`; every later change comes to `onOption(id, value)`;
- an option with `"applies": "reload"` loads the scene again instead;
- a scene with **no options has no "This scene" section** (it is left out of the list).

The structure, the limits and the four types are in `platform/01` section 11.2; the template has one of each; the fish tank's `bubbles` is a small real example.

## 4. Season, weather and time

A scene that shows the season, the weather or the time of day reads **`host.world`** (and `host.time`), never the clock itself. It does not decide where the weather comes from: the player does, in **Settings, Time and weather** (Real time, with live weather if they allow it, or a Simulated world with a season and a weather). To take part, declare in `scene.json`:

```json
"capabilities": { "data": ["weather@1"], "place": "coarse", "net": null }
```

A scene without that grant gets the simulated default-place world, and Settings says "The scene selected now does not show the season or the weather" while the world is simulated. A scene never contains its own copy of the season curve or the weather simulation (`platform/01` section 10.2).

## 5. The rules that every scene keeps

Short form of `platform/01` section 8.4:

- time only from `host.clock` (ESLint refuses `Date.now()` in a scene, and also the network, storage, `eval`, `import()`, window control, the bridge `window.desktop2` and imports other than `pixi.js` and relative files: `platform/02` section 8); state that changes over time is a function of the clock, not of added-up `dt`;
- randomness only from `host.rng`, so the same seed gives the same layout;
- save the record when it changes (`host.record.save`); the host does not ask for it at a switch or a quit;
- draw only through `host.app`, free everything in `dispose()`, give sizes relative to the height of the scene (the `height` that `resize` gives);
- desktop mode takes no clicks and shows no HTML: every action also lives in `menuItems()`.

## 6. Run and test it

- `npm run dev:scene -- my-garden`: the scene alone in a window with the dev kit (a clock you can move, the shape of the stage, a pause, and a World panel to pin a season or a weather).
- `npm test`: the unit tests, including those of your record.
- `npm run test:e2e`: the contract test runs every scene in `scenes/` through the whole contract (create, resize, update, pause and resume, options, serialize, dispose).
- `npm run verify`: lint, format, unit and end-to-end in one command (`-- --quick` leaves out the end-to-end).

## What is not built yet

The scene store, the catalog and the pack, scenes loaded from folders written by others (`platform/01` sections 5 and 8.6, `platform/03`), and a picture for each scene. A scene of this repository does not need them.
