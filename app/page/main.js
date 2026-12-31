import '@fontsource/nunito/400.css';
import '@fontsource/nunito/600.css';
// The Content-Security-Policy forbids eval, so PixiJS uses its eval-free shader code path.
import 'pixi.js/unsafe-eval';
import { Application, Text, UPDATE_PRIORITY } from 'pixi.js';
import { drawingResolution } from './drawing.js';
import { makeRng } from '../../shared/rng.js';
import { loadAtlas, releaseAtlasImage } from './art.js';
import { resolveScene } from './scenes.js';
import { reloadAllowed } from './reloadGuard.js';
import { parseSceneOptions } from './sceneOptions.js';
import { SoundPlayer } from './SoundPlayer.js';
import { createClock } from './clock.js';
import { createDevKit } from './devKit.js';
import { createTime } from './time.js';
import { createPlace, DEFAULT_PLACE } from './place.js';
import { WORLD_SEED, createWorld } from './world.js';
import { chosenSunDay } from './world/choice.js';
import { createSafeArea } from './safeArea.js';
import { createFormat } from '../../shared/units.js';
import { createPlaceLabel } from './placeLabel.js';
import { createHint } from './hint.js';
import { createMotion, frameCap } from './motion.js';
import { createFaultGuard } from './faultGuard.js';

const params = new URLSearchParams(location.search);
const mode = params.get('mode') === 'desktop' ? 'desktop' : 'window';
const debug = params.get('debug') === '1';
const dev = params.get('dev') === '1';
// Development switches for the scene (DESKTOP2_SCENE_OPTIONS, a JSON object). `fish` is the tank's, a named exception
// until `options` is a free bag: the number of fish at the start, species and stages mixed (measurements only).
const sceneOptions = parseSceneOptions(params.get('options'));
const fishCount = Number(sceneOptions.fish) || 0;
// Attach test: a big label and a magenta page background, so what is painted can be told apart.
const lab = params.get('lab') === '1';
const variant = params.get('variant') ?? '';
const tag = params.get('tag') ?? '';
document.documentElement.dataset.mode = mode;
// A page that was loaded again for a scene switch fades in (style.css) instead of showing a hard cut.
if (params.get('switched') === '1') document.documentElement.classList.add('switched');

const api = window.desktop2;

async function boot() {
  const info = (await api?.getAppInfo?.()) ?? {};
  const chosen = resolveScene(info.activeScene);
  const { manifest } = chosen;
  if (chosen.fellBack)
    console.log(`scene "${info.activeScene}" is not known, starting ${chosen.id}`);
  // The main process chose this scene and takes the scene's records from its own assignment, not from the page.
  // The scene's code is loaded before the renderer starts: the PixiJS parts it imports (meshes, tiling sprites) register
  // themselves when they are imported, and a renderer that has already started would not know them.
  const { default: create } = await chosen.load();

  const app = new Application();
  await app.init({
    preference: 'webgl',
    resizeTo: window,
    resolution: drawingResolution(innerWidth, innerHeight, devicePixelRatio),
    autoDensity: true,
    antialias: false, // multisampling costs 12 MB at the default window and 97 MB at the largest, with no visible gain on this art
    backgroundColor: 0x14507c,
    // Pixi's garbage collector unloads a texture from the graphics card when nothing has drawn it for a minute, and uploads
    // it again from its image when it is next drawn. Our textures have no image any more (the decoded image is dropped
    // once it is on the card, see `releaseAtlasImage` and the farm house's `rasterize`), so a texture that came back would
    // be empty: the animals asleep in the barn all night came back as their shadows only (DEC-82). The card keeps them.
    gcActive: false,
  });
  document.getElementById('stage').appendChild(app.canvas);
  // The drawing resolution depends on the size (at most 1600 x 900 of pixels, drawing.js), so it follows every resize,
  // for example when the window is made bigger, moved onto the desktop or the display changes. It listens before the
  // scene loads: on the desktop the window grows to the whole screen during the load.
  let devKit = null; // made at the end of the start-up (window mode in development); it may keep a stage shape
  const syncResolution = () => {
    const wanted = drawingResolution(innerWidth, innerHeight, devicePixelRatio);
    if (Math.abs(wanted - app.renderer.resolution) < 0.01) return;
    app.renderer.resolution = wanted;
    app.renderer.resize(...(devKit?.size() ?? [innerWidth, innerHeight]));
  };
  addEventListener('resize', syncResolution);
  syncResolution(); // the size may have changed while the renderer was starting

  // Keep the picture sharp when the pixel ratio changes, within the cap.
  const watchRatio = () => {
    const query = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    query.addEventListener(
      'change',
      () => {
        syncResolution();
        watchRatio();
      },
      { once: true },
    );
  };
  watchRatio();
  // A scene may ask for fewer frames than the host's cap (`fps` in scene.json), for example slow clouds. While the system
  // reduces motion the cap is two thirds of that, never below 10 (motion.js, docs/platform/01 section 7.4).
  const modeCap = mode === 'desktop' ? 30 : 60;
  const motion = createMotion(globalThis.matchMedia?.bind(globalThis));
  let reducedMotion = motion.reduced();
  // The frame watchdog of the main process may halve the cap of a scene that costs too much CPU (DEC-163).
  let frameSlowed = info.frameSlowed === true;
  const capNow = () =>
    frameCap({ modeCap, sceneFps: manifest.fps, reduced: reducedMotion, slowed: frameSlowed });
  const applyFrameCap = () => {
    app.ticker.maxFPS = capNow();
  };
  applyFrameCap();
  api?.onFrameSlow?.((slowed) => {
    frameSlowed = slowed;
    applyFrameCap();
  });

  // A scene names its atlas in scene.json (`atlas`; the id when it is left out). `"atlas": null` is a procedural scene
  // that draws everything in code: it gets no textures and nothing to release.
  const atlasName = 'atlas' in manifest ? manifest.atlas : manifest.id;
  const art = atlasName ? await loadAtlas(atlasName) : { textures: {}, source: null };
  // The decoded atlas image is dropped once it is on the graphics card, so a lost WebGL context starts the page
  // again (the tank is saved as it changes) instead of drawing from an image that is gone.
  if (art.source) releaseAtlasImage(app.renderer, art.source);
  // If it keeps happening (a failing driver), the page stops reloading and stays paused (reloadGuard.js).
  let contextGone = false;
  app.canvas.addEventListener('webglcontextlost', () => {
    let storage = null;
    try {
      storage = sessionStorage;
    } catch {
      // No storage: reload as before.
    }
    if (reloadAllowed(storage)) {
      location.reload();
      return;
    }
    contextGone = true;
    app.ticker.stop();
    api?.reportError('The graphics context was lost again and again; the scene stays paused.');
  });

  // The host's side of the scene contract (app/page/host.js): the record of the active scene, the clock, the
  // random source, the sound and the HTML area. A scene gets nothing else.
  const clock = createClock(); // the wall clock; the dev kit and the tests move it (clock.js)
  // A record that had to be repaired or replaced is kept next to it as `<scene>-damaged-<time>.json`.
  const record = api
    ? {
        load: () => api.loadRecord(),
        save: (data) => api.saveRecord(data),
        keepCopy: (data) => api.keepRecordCopy(data),
      }
    : { load: async () => ({ status: 'missing' }), save() {} };
  // Sounds: switched by the menu in the main process, which tells the renderer.
  const settingsAtStart = (await api?.getSettings?.()) ?? {};
  const sound = new SoundPlayer({ enabled: settingsAtStart.sound !== false });
  api?.onSettingsChanged?.((settings) => sound.setEnabled(settings.sound !== false));
  // The scene's own options (docs/platform/01 section 11.2): the main process sends the full set, checked against the
  // manifest. The scene reads it once in create(host) as `host.settings.options` (frozen) and hears each later change
  // in `onOption(id, value)`.
  const optionsNow = { ...(settingsAtStart.options ?? {}) };
  // The real time of the computer, the place of the weather and the season, and what covers the scene (docs/platform/01
  // section 10). The time of day is the computer's, or the chosen city's while live weather is on (DEC-105, time.js).
  // The dev kit's World panel can move the place for the session (`host.world.preview`); nobody else does.
  let placePinned = null;
  // The city the player saved, if the scene is granted the place; a change of it loads the page again.
  const savedPlace = settingsAtStart.place
    ? { ...settingsAtStart.place, source: 'player' }
    : DEFAULT_PLACE;
  const place = createPlace(() => placePinned ?? savedPlace);
  // The simulated world the player chose, or null: real time (DEC-108, world/choice.js). A page keeps one for its life.
  const choice = settingsAtStart.world ?? null;
  const time = createTime({
    clock,
    placeZone: settingsAtStart.clockZone,
    isOwnPlace: () => placePinned === null,
    latitude: () => place.get().latitude,
    longitude: () => place.get().longitude,
    // The day length follows the shown season.
    sunDay: choice ? (ms) => chosenSunDay(choice, ms, place.get().latitude) : undefined,
    // A year that passes twice a day has its own summer, so the computer's daylight saving does not move its sun (DEC-230).
    standardSun: choice?.season === 'halfday',
  });
  // The live hourly table (v0.3, V7c): main makes the request and hands over the rows, only to a scene that declares `weather@1`
  // and a coarse place; null means the simulated weather. A new array comes with each answer (`createWorld` knows a change by it).
  const asList = (rows) => (Array.isArray(rows) && rows.length > 0 ? rows : null);
  // Main gives `{ rows, log }` or null; a new array for each part whenever it changes, so `createWorld` knows a change by identity.
  const asTable = (given) => ({ rows: asList(given?.rows), log: asList(given?.log) });
  let weatherRows = null;
  let weatherLog = null;
  let weatherPushed = false;
  // The listener comes first, and a table that was pushed is newer than the answer to the question, so a table that arrives
  // between the two is never lost or overwritten.
  api?.onWeatherTable?.((given) => {
    weatherPushed = true;
    ({ rows: weatherRows, log: weatherLog } = asTable(given));
  });
  try {
    const asked = asTable(await api?.getWeatherTable?.());
    if (!weatherPushed) ({ rows: weatherRows, log: weatherLog } = asked);
  } catch {
    /* no table: the weather is simulated */
  }
  // Other data kinds (docs/platform/01 section 8.3): today only `quotes@1` (v0.5), which main gives only to a page whose
  // scene may have it. The listener comes first, as for the weather.
  const data = new Map();
  let tellScene = () => {}; // set when the scene is made
  if (manifest.capabilities?.data?.includes('quotes@1')) {
    api?.onQuotes?.((given) => {
      data.set('quotes@1', given);
      tellScene('quotes@1', given);
    });
    try {
      const asked = await api?.getQuotes?.();
      if (!data.has('quotes@1')) data.set('quotes@1', asked ?? null);
    } catch {
      /* no quotes: the scene shows its sample */
    }
  }
  // The season, the weather and the time of day as one snapshot, the same for every scene (docs/platform/01 section 10.2).
  const world = createWorld({
    clock,
    time,
    place,
    seed: WORLD_SEED,
    table: () => weatherRows,
    snowLog: () => weatherLog,
    choice,
    pinPlace:
      dev && mode === 'window'
        ? (moved) => {
            placePinned = moved;
          }
        : null,
  });
  // The screen's numbers as the main process told them after a change (a Dock or taskbar shown, moved or made larger,
  // DEC-240); null until then, and the page's own `screen` and address are read. The listener comes before the scene
  // loads, so a change during the load is not lost.
  let screenTold = null;
  let fitScene = () => {}; // set when the scene is made
  api?.onScreenChange?.((numbers) => {
    screenTold = numbers;
    fitScene();
  });
  const safeArea = createSafeArea(() => ({
    mode,
    platform: info.platform ?? '',
    width: innerWidth,
    height: innerHeight,
    ...(screenTold ?? {
      // Where the screen of the desktop starts, from the main process (app/main/desktop.js).
      origin: { x: Number(params.get('screenX') ?? 0), y: Number(params.get('screenY') ?? 0) },
      screen: {
        width: screen.width,
        height: screen.height,
        availLeft: screen.availLeft,
        availTop: screen.availTop,
        availWidth: screen.availWidth,
        availHeight: screen.availHeight,
      },
    }),
  }));
  // The label of a place just chosen: the main process says what to show and until when (settings.placeNotice).
  const placeLabel = createPlaceLabel({
    element: document.getElementById('place-label'),
    safeArea,
  });
  placeLabel.set(settingsAtStart.placeNotice);
  api?.onSettingsChanged?.((settings) => placeLabel.set(settings.placeNotice));
  const host = {
    app,
    art,
    // The scene may define and play its sounds; the player itself (mute, the audio context) stays with the host.
    sound: sound.forScene(),
    record,
    clock,
    time,
    world,
    place,
    safeArea,
    format: createFormat(),
    data: { get: (kind) => data.get(kind) ?? null },
    rng: makeRng(info.test?.seed ?? (Date.now() ^ Math.floor(Math.random() * 2 ** 32)) >>> 0),
    tuning: info.tuning ?? null,
    ui: { root: mode === 'window' ? document.getElementById('hud') : null },
    options: { ...sceneOptions, fish: fishCount, dev: dev && mode === 'window' },
    // `reducedMotion` is the value at the start; a change comes to the scene's `onSettings`.
    settings: { options: Object.freeze({ ...optionsNow }), reducedMotion },
    mode,
    log: (message) => {
      console.log(message);
      api?.reportNote?.(message);
    },
  };
  const before = host.data.get('quotes@1');
  const scene = await create(host);
  app.stage.addChild(scene.root);
  tellScene = (kind, given) => {
    try {
      scene.onData?.(kind, given);
    } catch (error) {
      api?.reportError(`onData ${kind}: ${String(error?.stack ?? error)}`);
    }
  };
  // What arrived while the scene was being made.
  if (host.data.get('quotes@1') !== before) tellScene('quotes@1', host.data.get('quotes@1'));
  fitScene = () => scene.resize(app.screen.width, app.screen.height);
  fitScene();
  // A change of an option: only the values that differ from what the scene was told reach `onOption`. A scene that throws
  // must not break the page.
  api?.onSettingsChanged?.((settings) => {
    for (const [id, value] of Object.entries(settings.options ?? {})) {
      if (optionsNow[id] === value) continue;
      optionsNow[id] = value;
      try {
        scene.onOption?.(id, value);
      } catch (error) {
        api.reportError(`onOption ${id}: ${String(error?.stack ?? error)}`);
      }
    }
  });
  app.renderer.on('resize', () => fitScene());
  // The system's reduce motion changed: a new frame cap, and the scene hears it. A scene that throws must not break the page.
  motion.onChange((reduced) => {
    if (reduced === reducedMotion) return;
    reducedMotion = reduced;
    applyFrameCap();
    try {
      scene.onSettings?.({ reducedMotion });
    } catch (error) {
      api?.reportError(`onSettings: ${String(error?.stack ?? error)}`);
    }
  });

  if (lab) {
    document.body.style.background = '#ff00ff';
    document.documentElement.style.background = '#ff00ff';
    const big = new Text({
      text: `VARIANT: ${variant}${tag ? ` (${tag})` : ''}`,
      style: { fill: 0xffffff, fontFamily: 'Nunito', fontSize: 72, fontWeight: '600' },
    });
    big.position.set(120, 400);
    app.stage.addChild(big);
  }

  // The first-launch hint, for every scene; the first use of the scene by the player answers it.
  const hint =
    mode === 'window'
      ? createHint({
          element: document.getElementById('hint'),
          sceneLine: manifest.hint,
          answered: info.hintAnswered === true,
          onAnswer: () => api?.answerHint?.(),
        })
      : null;
  // Desktop mode shows no hint, but a tray action or a double click there is a use of the scene all the same.
  const sceneUsed = () => (hint ? hint.answer() : api?.answerHint?.());

  // Window mode: a click goes to the scene (the tank: a fish, then the stingray, then a crab, then the water) and the
  // pointer moves the fish. Desktop mode takes no clicks; the main process sends the pointer position.
  if (mode === 'window') {
    app.canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      sceneUsed();
      scene.click(event.clientX, event.clientY);
    });
    app.canvas.addEventListener('pointermove', (event) =>
      scene.pointer(event.clientX, event.clientY),
    );
    app.canvas.addEventListener('pointerleave', () => scene.pointer(null));
    addEventListener('blur', () => scene.pointer(null));
  } else {
    api?.onPointer?.((point) => (point ? scene.pointer(point.x, point.y) : scene.pointer(null)));
    api?.onDrop?.((point) => {
      sceneUsed();
      scene.drop?.(point.x, point.y);
    });
  }
  // The tray menu: the main process asks for the scene's lines and items when the menu opens, and sends
  // back the id of the item that was chosen.
  // A scene that throws here must not break the menu: the answer is null and the main process uses the last one.
  api?.onMenuRequest(() => {
    try {
      const drop = typeof scene.drop === 'function';
      return { name: manifest.name, ...scene.status(), items: scene.menuItems(), drop };
    } catch (error) {
      api?.reportError(`menu: ${String(error?.stack ?? error)}`);
      return null;
    }
  });
  api?.onAction((id) => {
    sceneUsed();
    scene.onMenu(id);
  });
  // A scene switch: the main process asks for a last save and waits for the answer. A scene saves each change as it happens
  // (host.record.save; the farm house does it at once, and the fish tank saves nothing, DEC-131), and every save has already
  // been sent on this channel, so the answer says that main has them all. The host does not call serialize() here:
  // it would save the bare state without the scene's own wrapper (schema and time) and could overwrite a read-only record.
  api?.onSaveAndClose?.(() => api.reportSaved());
  // For screenshots and measurements (scripts/shot.mjs) and the contract test (`host` and `create` make a
  // second instance of this scene with a host of the test's own).
  if (debug || dev)
    window.__scene = { ...scene.debug, clock, fishtank: scene, app, sound, host, create };

  let label = null;
  if (debug) {
    label = new Text({
      text: '',
      style: { fill: 0xffffff, fontFamily: 'Nunito', fontSize: 18, fontWeight: '600' },
    });
    label.position.set(12, 30);
    app.stage.addChild(label);
  }

  // A scene that throws while it is updated or drawn must not stop the frames; one that keeps failing is loaded again by
  // the main process (faultGuard.js).
  const guardScene = (what) =>
    createFaultGuard({
      report: (error) => api?.reportError(`${what}: ${String(error?.stack ?? error)}`),
      fail: () => api?.reportFailed(),
    });
  const guardUpdate = guardScene('update');
  const guardDraw = guardScene('draw');
  // PixiJS draws from a ticker listener of its own; the same call, behind the guard.
  app.ticker.remove(app.render, app);
  app.ticker.add(() => guardDraw(() => app.render()), null, UPDATE_PRIORITY.LOW);
  // Average frame rate over 10 seconds, reported for the performance notes.
  let frames = 0;
  let windowStart = performance.now();
  let capRestored = false; // said once a page
  app.ticker.add((ticker) => {
    // In a test with manual time the scene moves only when the test calls `fishtank.update` itself.
    if (!info.test?.manualTime) guardUpdate(() => scene.update(ticker.deltaMS / 1000));
    frames++;
    const now = performance.now();
    if (now - windowStart >= 10_000) {
      const fps = Math.round((frames * 1000) / (now - windowStart));
      api?.reportFps(fps);
      // Frames above the cap: something moved the ticker's cap (a scene can reach it). The host sets it back; the main
      // process's watchdog is the backstop for a scene that keeps doing it (DEC-163).
      const cap = capNow();
      if (fps > cap * 1.15 + 1) {
        if (!capRestored)
          api?.reportNote?.(`frame cap: ${fps} fps against a cap of ${cap}; set back`);
        capRestored = true;
        applyFrameCap();
      }
      frames = 0;
      windowStart = now;
    }
    if (label) {
      label.text = `${mode} ${innerWidth}x${innerHeight} css px, drawing at ${app.renderer.resolution.toFixed(2)}x, ${Math.round(app.ticker.FPS)} fps`;
    }
  });

  // Pause when nobody can see the tank. Chromium reports minimized and covered windows as hidden; the main
  // process also pauses it (a covered desktop, a locked screen). When it shows again the scene catches up on the
  // time that passed (the tank settles the meals from the clock).
  let documentHidden = document.visibilityState === 'hidden';
  let mainPaused = false;
  let devPaused = false; // the dev kit's "paused (as if covered)" box
  let wasRunning = true;
  let stoppedAt = 0;
  const syncRunning = () => {
    const running = !documentHidden && !mainPaused && !devPaused && !contextGone;
    if (running) app.ticker.start();
    else app.ticker.stop();
    scene.setVisible(running);
    // Nothing is heard from a paused scene: its audio context is closed, and the next sound opens a new one (DEC-148).
    if (!running) sound.release();
    // A scene may settle what happened meanwhile (the optional `resume`, with the length of the pause).
    if (!running && wasRunning) stoppedAt = clock.now();
    if (running && !wasRunning) scene.resume?.(Math.max(0, clock.now() - stoppedAt));
    wasRunning = running;
  };
  document.addEventListener('visibilitychange', () => {
    documentHidden = document.visibilityState === 'hidden';
    api?.reportVisibility(document.visibilityState);
    syncRunning();
  });
  api?.onPause((paused) => {
    mainPaused = paused;
    syncRunning();
  });
  api?.reportVisibility(document.visibilityState);
  syncRunning();

  // The dev kit (devKit.js): clock, shape of the stage, pause. Window mode with DESKTOP2_DEV=1 only; the product never
  // has it. After a jump of the clock the scene settles as after a pause: `resume(gap)` and an update.
  devKit =
    dev && mode === 'window'
      ? createDevKit({
          app,
          stage: document.getElementById('stage'),
          clock,
          world,
          onJump: (delta) => {
            if (delta > 0) scene.resume?.(delta);
            scene.update(0);
          },
          setPaused: (paused) => {
            devPaused = paused;
            syncRunning();
          },
        })
      : null;

  // Window strip buttons (window mode).
  document.getElementById('btn-min').addEventListener('click', () => api?.windowMinimize());
  document.getElementById('btn-close').addEventListener('click', () => api?.windowClose());
  document.getElementById('btn-menu').addEventListener('click', () => api?.openMenu());

  if (debug) {
    setTimeout(() => {
      const box = app.canvas.getBoundingClientRect();
      console.log(
        `geometry: inner ${innerWidth}x${innerHeight} dpr ${devicePixelRatio} canvas ${box.left},${box.top} ${box.width}x${box.height} buffer ${app.canvas.width}x${app.canvas.height} screen ${app.screen.width}x${app.screen.height}`,
      );
    }, 2500);
  }
  // Minutes of player activity for the usage log: a click or key press, at most one report per 10 seconds.
  // Mouse movement alone does not count.
  let lastActivity = -Infinity;
  for (const type of ['pointerdown', 'keydown']) {
    window.addEventListener(
      type,
      () => {
        const now = performance.now();
        if (now - lastActivity < 10_000) return;
        lastActivity = now;
        api?.reportActivity?.();
      },
      { capture: true, passive: true },
    );
  }
  window.addEventListener('error', (event) =>
    api?.reportError(String(event.error?.stack ?? event.message)),
  );
  window.addEventListener('unhandledrejection', (event) =>
    api?.reportError(String(event.reason?.stack ?? event.reason)),
  );
  document.documentElement.classList.add('ready');
  window.__ready = true;
  api?.reportReady?.({ name: manifest.name });
}

// A page that cannot start (a scene that throws in create, an atlas that does not load) is loaded again by the main
// process, and after a few tries the bundled scene takes its place.
boot().catch((err) => {
  console.error(err);
  api?.reportError(String(err?.stack ?? err));
  api?.reportFailed();
});
