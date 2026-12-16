// The development panel: buttons for a tank of 2 or 8 fish and for feeding them. Shown only in window mode with
// DESKTOP2_DEV=1. It is a tool and is not part of the product.

/**
 * @param {{scene: import('../view/TankScene.js').TankScene,
 *          repository: ReturnType<typeof import('../game/repo/LocalTankRepository.js').createLocalRepository>,
 *          speciesIds?: string[]}} options
 */
export function createDevPanel({ scene, repository, speciesIds = ['clownfish'] }) {
  const panel = document.createElement('div');
  panel.id = 'dev';

  const row = (...children) => {
    const el = document.createElement('div');
    el.append(...children);
    panel.append(el);
    return el;
  };
  const button = (label, onClick) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  };

  const spawn = (count) => {
    // The species take turns, so the tank shows the whole cast.
    repository.dev.setFish(
      Array.from({ length: count }, (_, i) => ({ species: speciesIds[i % speciesIds.length] })),
    );
  };
  row(
    button('2 fish', () => spawn(2)),
    button('8 fish', () => spawn(8)),
  );

  const info = document.createElement('span');
  const refresh = () => {
    info.textContent = `fish ${repository.getSummary().fishCount}`;
  };
  repository.subscribe(refresh);
  refresh();
  row(button('feed fish', () => scene.feedFish()));
  row(info);

  document.body.append(panel);
  return panel;
}
