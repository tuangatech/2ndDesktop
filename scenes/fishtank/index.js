// The one entry point of the fish tank: the host calls `create(host)` and gets back a scene that
// follows the contract in app/page/host.js. Everything outside this folder talks to the tank through it: the host
// knows nothing of pellets, fish or the tank's tuning.
import { TankScene } from './view/TankScene.js';
import { createLocalRepository } from './game/repo/LocalTankRepository.js';
import { config } from './game/config.js';
import { createHud } from './ui/hud.js';
import { createDevPanel } from './ui/devPanel.js';
import { menuItems } from './menu.js';
import { defineSounds } from './sounds.js';
import decorData from './data/decor.json';
import speciesData from './data/species.json';

export const FISHTANK_ID = 'fishtank';

/**
 * @param {import('../../app/page/host.js').SceneHost} host
 * @returns {Promise<import('../../app/page/host.js').Scene>}
 */
export default async function create(host) {
  const art = { textures: host.art.textures, decor: decorData, species: speciesData };
  const speciesIds = Object.keys(art.species);
  const repository = createLocalRepository({
    storage: host.record,
    clock: host.clock,
    rng: host.rng,
    config,
    speciesIds,
  });
  await repository.load();
  const { problem, fixes } = repository.status;
  if (problem) host.log(`record: ${problem}${fixes.length ? ` (${fixes.join(', ')})` : ''}`);
  const scene = new TankScene(art, repository, {
    // Measurements and tests (DESKTOP2_SCENE_OPTIONS='{"rock3d":true}'): the 3D rock of DEC-123, until it is switched on.
    rock3d: host.options?.rock3d === true,
  });
  if (host.sound) scene.sound = host.sound;
  defineSounds(host.sound);

  // The player's preferences from "This scene" in Settings (scene.json `options`, saved by the host, not in the tank's
  // record). They change how the tank looks, never a game number. This is `host.settings.options`, not `host.options`
  // (the measurement switches below). The host's tests build hosts without `settings`, so it may be missing.
  scene.setBubbles(host.settings?.options?.bubbles);
  scene.setFollowPointer(host.settings?.options?.followPointer);

  // Measurements only (DESKTOP2_SCENE_OPTIONS='{"fish":8}'): a tank of mixed species that is never saved.
  const fishCount = host.options?.fish ?? 0;
  if (fishCount) {
    repository.dev.freeze();
    repository.dev.setFish(
      Array.from({ length: fishCount }, (_, i) => ({
        species: speciesIds[i % speciesIds.length],
        seed: 7101 + i,
      })),
    );
  }

  // Window mode has HTML over the canvas; desktop mode shows none.
  if (host.mode === 'window' && host.ui?.root) {
    createHud({ scene, repository, root: host.ui.root });
    if (problem === 'damaged') scene.say('The saved tank was damaged, so a new one was started');
    // A repair is quiet unless the player could notice it: a fish that was dropped or changed species.
    if (problem === 'repaired' && fixes.some((fix) => /dropped|species|no fish/.test(fix))) {
      scene.say('Part of the saved tank could not be read, so it was repaired');
    }
    if (problem === 'newer')
      scene.say('This tank was saved by a newer version. Changes are not saved');
    if (host.options?.dev) {
      createDevPanel({ scene, repository, speciesIds });
    }
  }

  // The tray menu's action: it ends in the same drop as a click.
  const actions = { feed: () => scene.feedFish() };

  return {
    id: FISHTANK_ID,
    root: scene.root,
    resize: (width, height) => scene.resize(width, height),
    update: (dt) => scene.update(dt),
    setVisible: (visible) => scene.setVisible(visible),
    // The pointer is over the scene at (x, y); `pointer(null)` says it left.
    pointer: (x, y) => (x == null ? scene.clearPointer() : scene.setPointer(x, y)),
    // Window mode only: a click goes to a fish, then the stingray, then a crab, then the water.
    click: (x, y) => scene.click(x, y),
    // A line for the diagnostics text (nothing personal in it); the tank has no status line in the tray.
    status: () => ({ diagnostics: `Fish: ${repository.getSummary().fishCount}` }),
    menuItems,
    onMenu: (id) => actions[id]?.(),
    // The player changed a choice in Settings (a value the host has checked); an id this scene does not know is ignored.
    onOption: (id, value) => {
      if (id === 'bubbles') scene.setBubbles(value);
      else if (id === 'followPointer') scene.setFollowPointer(value);
    },
    serialize: () => repository.getState(),
    dispose: () => scene.destroy(),
    // For tests and measurements (`window.__scene` with `?debug=1`): the tank's own objects.
    debug: { scene, repository },
  };
}
