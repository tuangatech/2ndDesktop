// The lake scene (scenes/lake/DESIGN.md): a still lake between two wooded banks, seen through the real day, season and
// weather. **Step 1a, the skeleton:** the layers in their order, the fit to the screen and the contract; the sky and the
// water are one flat colour each, and the art of every layer comes with the steps that follow (implementation-plan/v0.4.md,
// section 4). The scene keeps no record and reads no clock yet: what it shows is a function of the clock and `host.world`
// from step 2 on (DESIGN.md section 4).
import { Container, Graphics } from 'pixi.js';
import { fit, WATERLINE } from './layout.js';

/** The layers, back to front (DESIGN.md section 5). The order does not change without a note. */
export const LAYERS = [
  'sky',
  'stars',
  'sun-moon',
  'clouds',
  'mountains',
  'ridge',
  'forest',
  'mist',
  'water',
  'trees-back',
  'trees-front',
  'banks',
  'falling',
];

// The placeholders of step 1a (a summer noon): replaced by the pictures of 1b and 1c.
const SKY = 0x9cc0dc;
const WATER = 0x6f98ac;

/**
 * @param {import('../../app/page/host.js').SceneHost} host
 * @returns {Promise<import('../../app/page/host.js').Scene>}
 */
export default async function create(host) {
  void host; // nothing is read from the host in step 1a

  const root = new Container();
  const world = new Container(); // the design space, scaled and placed by `resize`
  root.addChild(world);
  const layers = {};
  for (const name of LAYERS) {
    layers[name] = new Container();
    layers[name].label = `layer-${name}`;
    world.addChild(layers[name]);
  }
  const sky = new Graphics();
  const water = new Graphics();
  layers.sky.addChild(sky);
  layers.water.addChild(water);

  let current = fit(1, 1);

  return {
    id: 'lake',
    root,
    resize(w, h) {
      current = fit(w, h);
      world.scale.set(current.scale);
      world.position.set(current.x, current.y);
      // The flat sky reaches above the design when the screen is narrower than 4:3; the water down to the screen's bottom.
      sky
        .clear()
        .rect(0, -current.top, current.width, WATERLINE + current.top)
        .fill(SKY);
      water
        .clear()
        .rect(0, WATERLINE, current.width, 1080 - WATERLINE)
        .fill(WATER);
    },
    update() {}, // nothing moves yet
    setVisible() {}, // a function of the clock: nothing to catch up
    pointer() {},
    click() {}, // desktop mode takes no clicks, and the lake has nothing to click in window mode either (DESIGN.md section 3)
    status: () => ({ line: 'Lake', diagnostics: 'lake, skeleton' }),
    menuItems: () => [], // no scene actions: the tray has the host's items
    onMenu() {},
    serialize: () => ({}), // no record, no state
    dispose() {
      root.destroy({ children: true });
    },
    debug: {
      layers: () => LAYERS.slice(),
      fit: () => ({ ...current }),
    },
  };
}
