// The contract between the host (the app: window, tray, saving, pausing, the drawing loop) and a scene (what lives
// on the desktop: the fish tank today). It is a typedef only; the host loads a scene through app/page/scenes.js, which
// lists `scenes/<id>/index.js`, and calls its default export `create(host)`. The contract is v0 until a third scene
// exists. This file is the one source of truth for what is built (DEC-132): docs/platform/01 section 8.3 follows it and
// lists the members that are planned but not built (host.assets, host.net).

/**
 * What the host gives to a scene. Nothing else: no Node, no files, no window control.
 * @typedef {object} SceneHost
 * @property {import('pixi.js').Application} app  the PixiJS application (the scene's `root` is added to its stage)
 * @property {{textures: Record<string, import('pixi.js').Texture>}} art  the scene's own atlas, loaded by the host;
 *           `textures` is empty when `scene.json` has `"atlas": null`
 * @property {{load: () => Promise<{status: string, data?: object}>, save: (record: object) => void,
 *             keepCopy?: (record: object) => void}} record
 *           the scene's own saved record (one file per scene id); `keepCopy` keeps a damaged record next to it
 * @property {{define: (name: string, recipe: (voice: object, at: number) => void) => boolean,
 *             play: (name: string) => unknown}} [sound]  short sounds, only for the player's own actions. A scene
 *           defines its sounds when it is created (`define`, a name of lowercase letters, digits and dashes and a recipe
 *           for the engine's voices, app/page/SoundPlayer.js), then plays them by name. At most 16 names.
 * @property {{now: () => number}} clock  epoch milliseconds; the dev panel can move it. The only source of time.
 * @property {ReturnType<typeof import('./time.js').createTime>} time  the real time, in the computer's zone or a chosen city's
 *           (DEC-105; `parts()`: date and time; `sun()`: sunrise, noon and sunset; `nightness()`: 0 day to 1 night). Pure functions
 *           of `clock`: with the manual clock they follow it. Never read the clock any other way (docs/platform/01 section 10)
 * @property {ReturnType<typeof import('./world.js').createWorld>} world  the season, the weather, the time of day and the snow
 *           cover at a moment as one frozen snapshot, the same for every scene (`at(ms)`, `now()`; docs/platform/01 section 10.2)
 * @property {ReturnType<typeof import('./place.js').createPlace>} place  `get()`: `{name, latitude, longitude, source}`, rounded
 *           to 0.1 degree; "Atlanta, GA" until the player types a city (0.3). While live weather is on, a chosen city's zone is the clock's (DEC-105)
 * @property {ReturnType<typeof import('./safeArea.js').createSafeArea>} safeArea  `get()`: the insets of the taskbar, menu
 *           bar and Dock and the strip where desktop icons sit, in the scene's CSS pixels (all zero in a window); read it
 *           in `resize`, which is called again when they change (DEC-240)
 * @property {ReturnType<typeof import('../../shared/units.js').createFormat>} format  numbers written the way of the computer's region, not
 *           of a place the player looked up: `temperature(celsius)` gives "48 °F" or "9 °C" (a scene gives degrees Celsius)
 * @property {{get: (kind: string) => object|null}} data  other data kinds the scene declares in `scene.json` (today only
 *           `quotes@1`): the newest of each, or null; each later one comes to the scene's `onData`
 * @property {ReturnType<typeof import('../../shared/rng.js').makeRng>} rng
 * @property {Record<string, unknown>|null} tuning  not part of the contract: numbers a test build may change (tuning.json); the
 *           scene checks them
 * @property {{root: HTMLElement|null}} ui  the element for the scene's own HTML in window mode; null in desktop mode
 * @property {{options: Readonly<Record<string, boolean|number|string>>, reducedMotion: boolean}} settings  the scene's own
 *           preferences, and the system's reduce motion at the start (docs/platform/01 section 7.4: while it is on, the host
 *           lowers the frame cap to two thirds and the scene draws the same picture, calmer: fewer particles, slower sway,
 *           no shimmer or parallax, never blank; a change comes to `onSettings`). The preferences are declared in
 *           `scene.json` under `options` and drawn by the host in the Settings window (docs/platform/01 section 11.2).
 *           `options` is a frozen object with a value for every declared option: the saved one if it still fits, otherwise
 *           the default, so a scene never meets a missing or invalid value. Read it once in `create(host)`; every later
 *           change comes to the scene's `onOption(id, value)`
 * @property {{fish?: number, dev?: boolean}} options  not part of the contract: development switches (DESKTOP2_SCENE_OPTIONS, a
 *           JSON object; DESKTOP2_DEV). A scene must run the same without them; a switch the player will see becomes an
 *           option declared in `scene.json` (`settings.options`). `fish` is the tank's, a named exception
 * @property {'window'|'desktop'} mode
 * @property {(message: string) => void} log  a line in the app's log (no personal data)
 */

/**
 * What a scene gives to the host.
 * @typedef {object} Scene
 * @property {string} id  the scene id, which is also the name of its record
 * @property {import('pixi.js').Container} root
 * @property {(width: number, height: number) => void} resize  the size in CSS pixels; every size must work. It may come
 *           again with the same size (the drawing resolution, the taskbar or the Dock changed): read `host.safeArea` again
 * @property {(dt: number) => void} update  seconds since the last frame (not called while paused). The host does not
 *           cap it: a scene that changes over time computes it from `host.clock` (wall time), not by adding up `dt`, and
 *           settles a pause in `setVisible(true)` or `resume(gapMs)`
 * @property {(visible: boolean) => void} setVisible  false while nobody can see the scene; true again catches up
 * @property {(gapMs: number) => void} [resume]  optional: called after a pause with how long it lasted
 * @property {(x: number|null, y?: number) => void} pointer  the pointer is over the scene at (x, y); `pointer(null)` says it left
 * @property {(x: number, y: number) => void} click  window mode only
 * @property {() => {line?: string, diagnostics?: string}} status  `line` is the first line of the tray menu,
 *           `diagnostics` a line of the Copy diagnostics text
 * @property {() => {id?: string, label: string, enabled?: boolean}[]} menuItems  items of the tray menu, in order; one
 *           without an `id` is a greyed line. On Windows none is listed when the scene has `drop` (DEC-244), so such a
 *           scene puts nothing here that a click or a double click cannot do
 * @property {(x: number, y: number) => void} [drop]  a double click on the bare desktop at (x, y) (DEC-188)
 * @property {(id: string) => void} onMenu  an item of `menuItems()` was chosen
 * @property {(id: string, value: boolean|number|string) => void} [onOption]  optional: a preference declared in
 *           `scene.json` changed (a valid value; the one with `applies: "reload"` reloads the page instead)
 * @property {(kind: string, data: object|null) => void} [onData]  optional: a new answer of a data kind in `host.data`
 * @property {(settings: {reducedMotion: boolean}) => void} [onSettings]  optional: a host setting the scene may follow
 *           changed (today only `reducedMotion`)
 * @property {() => object} serialize  the state as plain data, for the tests and tools (the golden hash, the contract test).
 *           The host never calls it: a scene saves through `host.record.save` as its state changes (DEC-49)
 * @property {() => void} dispose  frees what the scene made. A scene switch loads the page again, so only the contract test
 *           (tests/e2e/contract.spec.js) calls it; it must still leave the stage and the ticker as they were
 * @property {object} [debug]  objects for tests and measurements, exposed on `window.__scene` with `?debug=1`
 */

export {};
