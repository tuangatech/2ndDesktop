// The plain scene: one flat colour and no `options` in its manifest. It is the scene that the host's tests use for "a scene
// with no options" (Settings says so, and the host gives it an empty set and refuses every change), now that every other scene
// has one. It has no record, no art and no sound. `dev: true` in scene.json keeps it out of a release.
import { Container, Graphics } from 'pixi.js';

export const PLAIN_ID = 'plain';
const COLOR = 0x2a3a1b;

/**
 * @param {import('../../app/page/host.js').SceneHost} host
 * @returns {Promise<import('../../app/page/host.js').Scene>}
 */
export default async function create(host) {
  const root = new Container();
  const fill = new Graphics();
  root.addChild(fill);

  return {
    id: PLAIN_ID,
    root,
    resize(width, height) {
      fill.clear().rect(0, 0, width, height).fill(COLOR);
    },
    update() {},
    setVisible() {},
    pointer() {},
    click() {},
    status: () => ({ line: 'Plain scene', diagnostics: 'plain scene' }),
    menuItems: () => [],
    onMenu() {},
    serialize: () => ({}),
    dispose() {
      root.destroy({ children: true });
    },
    debug: {
      options: () => ({ ...host.settings?.options }),
    },
  };
}
