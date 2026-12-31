// The one entry point of the fish tank: the host calls `create(host)` and gets back a scene that
// follows the contract in app/page/host.js. Everything outside this folder talks to the tank through it: the host
// knows nothing of pellets, fish or the tank's tuning.
import { Assets } from 'pixi.js';
import reefUrl from '../../assets/meshes/fishtank-reef.json?url';
import { unpackReef } from './view/reef3d/baked.js';
import { TankScene } from './view/TankScene.js';
import { usableArea } from './view/layout.js';
import { createTank } from './game/tank.js';
import { createDevPanel } from './ui/devPanel.js';
import { menuItems } from './menu.js';
import { defineSounds } from './sounds.js';
import decorData from './data/decor.json';
import speciesData from './data/species.json';

export const FISHTANK_ID = 'fishtank';

/**
 * The rocks built with the app (DEC-248), or null to build them on the spot: in a development run, so a change of the
 * rock is seen at once, and when the file cannot be read, since the tank must always start.
 */
async function loadReef(log) {
  if (import.meta.env.DEV) return null;
  try {
    const reef = await unpackReef(await Assets.load(reefUrl));
    await Assets.unload(reefUrl); // the arrays are all that is kept
    return { ...reef, prebuilt: true };
  } catch (error) {
    log?.(`the prebuilt rock could not be read, building it instead: ${error?.message ?? error}`);
    return null;
  }
}

/**
 * @param {import('../../app/page/host.js').SceneHost} host
 * @returns {Promise<import('../../app/page/host.js').Scene>}
 */
export default async function create(host) {
  const art = { textures: host.art.textures, decor: decorData, species: speciesData };
  const speciesIds = Object.keys(art.species);
  // The same six fish on every launch: the tank saves nothing and reads no record (DEC-131).
  const tank = createTank({ speciesIds, rng: host.rng });
  // The 3D rock of DEC-123 is the tank. DESKTOP2_SCENE_OPTIONS='{"rock3d":false}' brings back the flat scenery (tests and
  // measurements); it goes in the last step of implementation-plan/fishtank-3d-rock.md.
  const rock3d = host.options?.rock3d !== false;
  const reef = rock3d ? await loadReef(host.log) : null;
  const scene = new TankScene(art, tank, { rock3d, reef });
  if (host.sound) scene.sound = host.sound;
  defineSounds(host.sound);

  // The player's preferences from "This scene" in Settings (scene.json `options`, saved by the host). They change how
  // the tank looks. This is `host.settings.options`, not `host.options`
  // (the measurement switches below). The host's tests build hosts without `settings`, so it may be missing.
  scene.setBubbles(host.settings?.options?.bubbles);
  scene.setFollowPointer(host.settings?.options?.followPointer);

  // Measurements only (DESKTOP2_SCENE_OPTIONS='{"fish":8}'): a tank of mixed species.
  const fishCount = host.options?.fish ?? 0;
  if (fishCount) {
    tank.dev.setFish(
      Array.from({ length: fishCount }, (_, i) => ({
        species: speciesIds[i % speciesIds.length],
        seed: 7101 + i,
      })),
    );
  }

  // The development panel: HTML over the canvas in window mode; desktop mode shows none.
  if (host.mode === 'window' && host.ui?.root && host.options?.dev) {
    createDevPanel({ scene, tank, speciesIds });
  }

  // The tray menu's action: it ends in the same drop as a click.
  const actions = { feed: () => scene.feedFish() };

  return {
    id: FISHTANK_ID,
    root: scene.root,
    // Read at every size: in desktop mode the taskbar or Dock lies over the bottom of the tank (DEC-229).
    resize: (width, height) =>
      scene.resize(width, height, usableArea(host.safeArea?.get(), width, height)),
    update: (dt) => scene.update(dt),
    setVisible: (visible) => scene.setVisible(visible),
    // The pointer is over the scene at (x, y); `pointer(null)` says it left.
    pointer: (x, y) => (x == null ? scene.clearPointer() : scene.setPointer(x, y)),
    // Desktop mode (DEC-188): a double click on the bare desktop, the same as a click on the water.
    drop: (x, y) => scene.tap(x, y),
    // Window mode only: a click goes to a fish, then the stingray, then a crab, then the water.
    click: (x, y) => scene.click(x, y),
    // A line for the diagnostics text (nothing personal in it); the tank has no status line in the tray.
    status: () => ({ diagnostics: `Fish: ${tank.getFish().length}` }),
    menuItems,
    onMenu: (id) => actions[id]?.(),
    // The player changed a choice in Settings (a value the host has checked); an id this scene does not know is ignored.
    onOption: (id, value) => {
      if (id === 'bubbles') scene.setBubbles(value);
      else if (id === 'followPointer') scene.setFollowPointer(value);
    },
    // Nothing is saved: the tank is always the same.
    serialize: () => ({}),
    dispose: () => scene.destroy(),
    // For tests and measurements (`window.__scene` with `?debug=1`): the tank's own objects.
    debug: { scene, tank },
  };
}
