// The lake scene (scenes/lake/DESIGN.md): a still lake between two wooded banks, seen through the real day, season and
// weather. **Step 1, the still picture:** the sky, the ranges, the near ridge, the far forest, the two banks with sixteen trees
// on them (five leafy species, spruces and pines), and the lake with the land upside down in it, its rows sliding.
// **Step 2b, the light:** the sky's colours, the sun, the moon and the stars follow the day of `host.world`, and a grade over
// the land and the water follows the light (`game/light.js`, `lightView.js`). The scene keeps no record: what it shows is a
// function of the clock and `host.world` (DESIGN.md section 4); the season comes in 2c.
//
// The sky is one small gradient texture stretched over the width; the rest are flat polygons, drawn again when the width the
// screen shows changes (a resize to the same width draws nothing), never a texture the size of the screen.
import { Container, Graphics } from 'pixi.js';
import { hexNumber } from '../../shared/colour.js';
import { rasterize, spriteOf } from '../../shared/picture/raster.js';
import { landscape, bankTopAt, farLeaf, farSpruce, BANK_LIP } from './art/landscape.js';
import { SUMMER_NOON as C } from './art/palette.js';
import { DESIGN, FAR_SHORE, fit, place } from './layout.js';
import { TREES, treePictures } from './art/trees.js';
import { lightAt } from './game/light.js';
import { createLightView } from './lightView.js';
import { createWater } from './waterView.js';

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
  'banks-back',
  'trees-back',
  'trees-front',
  'banks',
  'falling',
];

/** How often, in seconds, the scene reads the world again (the sun moves a unit in half a minute, the sky changes in steps). */
const LIGHT_EVERY = 2;

/**
 * @param {import('../../app/page/host.js').SceneHost} host
 * @returns {Promise<import('../../app/page/host.js').Scene>}
 */
export default async function create(host) {
  const land = landscape();

  const root = new Container();
  const world = new Container(); // the design space, scaled and placed by `resize`
  root.addChild(world);
  const layers = {};
  for (const name of LAYERS) {
    layers[name] = new Container();
    layers[name].label = `layer-${name}`;
    world.addChild(layers[name]);
  }

  // The light: the sky, the stars, the sun and the moon (`lightView.js`), and the grade over the land (`game/light.js`).
  let light = lightAt(host.world.now());
  const lightView = createLightView({ renderer: host.app.renderer, layers, light });

  const pale = new Graphics();
  const range = new Graphics();
  const ridge = new Graphics();
  const foothills = new Graphics();
  const forest = new Graphics();
  const banksBack = new Graphics();
  const banks = new Graphics();
  layers.mountains.addChild(pale, range);
  layers.ridge.addChild(ridge, foothills);
  layers.forest.addChild(forest);
  layers['banks-back'].addChild(banksBack);
  layers.banks.addChild(banks);

  // The trees: each a container of one to two sprites (trunk and crown, or one conifer), textures painted once at 1.5 times the
  // design size and shared by the trees of the same species and seed; the foot stands on the front bank at its x.
  const pictures = new Map(); // `species:seed` -> [{ picture, texture }]
  const trees = TREES.map((tree) => {
    const key = `${tree.species}:${tree.seed}`;
    if (!pictures.has(key)) {
      pictures.set(
        key,
        treePictures(tree.species, tree.seed).map((picture) => ({
          picture,
          texture: rasterize(picture, host.app.renderer),
        })),
      );
    }
    const stand = new Container();
    stand.label = `tree-${tree.species}`;
    // a tree may be mirrored (`flip`), stretched in height (`stretch`), leaning (`lean`) or toned (`shade`, a tint): the same picture, another tree
    stand.scale.set(tree.scale * (tree.flip ? -1 : 1), tree.scale * (tree.stretch ?? 1));
    if (tree.shade) stand.tint = tree.shade;
    if (tree.lean) stand.rotation = tree.lean;
    for (const { picture, texture } of pictures.get(key))
      stand.addChild(spriteOf(picture, texture));
    layers[tree.layer].addChild(stand);
    const bank = tree.anchor === 'left' ? land.left : land.right;
    return { tree, stand, base: bankTopAt(bank, tree.x) + tree.sink };
  });

  // The water: the layers above (all but itself and the falling things) drawn upside down, the far land about the far shore and the banks and trees about the water line, into a half-size texture.
  const water = createWater({
    renderer: host.app.renderer,
    far: ['sky', 'stars', 'sun-moon', 'clouds', 'mountains', 'ridge', 'forest', 'mist'].map(
      (n) => layers[n],
    ),
    near: ['banks-back', 'trees-back', 'trees-front', 'banks'].map((n) => layers[n]),
    layer: layers.water,
    colours: C,
  });

  /** Reads the world and shows its light: the sky and the bodies, and the grade over the land and the water. */
  function relight() {
    light = lightAt(host.world.now());
    lightView.apply(light);
    for (const [name, colour] of Object.entries(light.tints)) layers[name].tint = hexNumber(colour);
    water.tint(light.grade);
    sinceLight = 0;
  }

  let current = fit(1, 1);
  let sinceLight = 0;
  let drawnFor = null; // the width and top the polygons were drawn for
  let redraws = 0;

  /** A polygon from the points of a line, closed down to `base`, moved by `dx`. */
  const closed = (g, points, dx, base, colour) =>
    g
      .poly([
        ...points.flatMap(([x, y]) => [x + dx, y]),
        points.at(-1)[0] + dx,
        base,
        points[0][0] + dx,
        base,
      ])
      .fill(hexNumber(colour));

  function draw() {
    const { width, top } = current;
    if (drawnFor && drawnFor.width === width && drawnFor.top === top) return;
    drawnFor = { width, top };
    redraws++;
    lightView.layout(width, top);

    const middle = place('centre', 0, width);
    for (const [g, points, colour] of [
      [pale, land.pale, C.paleRange],
      [range, land.range, C.farRange],
      [ridge, land.ridge, C.nearRidge],
      [foothills, land.foothills, C.foothills],
    ]) {
      g.clear();
      closed(g, points, middle, FAR_SHORE + 10, colour);
    }

    forest.clear();
    // The tufts stand at the tips of the banks, so each moves with its bank (held to its edge), not with the middle.
    for (const t of land.tufts) {
      const dx = place(t.x < DESIGN.width / 2 ? 'left' : 'right', 0, width);
      forest.ellipse(t.x + dx, t.y, t.rx, t.ry).fill(hexNumber(C.farTufts[t.tone]));
    }
    const leafyTree = (tree) =>
      forest.poly(farLeaf({ ...tree, x: tree.x + middle })).fill(hexNumber(C.farLeafy[tree.tone]));
    for (const tree of land.leafy) if (!tree.front) leafyTree(tree);
    for (const tree of land.forest) {
      const points = farSpruce({ ...tree, x: tree.x + middle });
      forest.poly(points).fill(hexNumber(C.farForest[tree.tone]));
    }
    for (const tree of land.leafy) if (tree.front) leafyTree(tree);

    banks.clear();
    banksBack.clear();
    for (const [g, side, bank, body, lip] of [
      [banksBack, 'left', land.leftBack, C.bankBack, C.bankBackLip],
      [banksBack, 'right', land.rightBack, C.bankBack, C.bankBackLip],
      [banks, 'left', land.left, C.bank, C.bankLip],
      [banks, 'right', land.right, C.bank, C.bankLip],
    ]) {
      const dx = place(side, 0, width);
      closed(g, bank.top, dx, bank.foot, lip);
      closed(
        g,
        bank.top.map(([x, y]) => [x, Math.min(y + BANK_LIP, bank.foot)]),
        dx,
        bank.foot,
        body,
      );
    }
  }

  return {
    id: 'lake',
    root,
    resize(w, h) {
      current = fit(w, h);
      world.scale.set(current.scale);
      world.position.set(current.x, current.y);
      draw();
      for (const { tree, stand, base } of trees) {
        stand.position.set(place(tree.anchor, tree.x, current.width), base);
      }
      relight();
      if (water.layout(current)) water.reflect();
    },
    update(dt) {
      sinceLight += dt;
      if (sinceLight >= LIGHT_EVERY) relight();
      water.shift(host.clock.now() / 1000); // the rows slide as a function of the clock
      if (water.due(dt)) water.reflect();
    },
    setVisible(value) {
      if (value) {
        relight(); // the light may have moved while nobody looked
        water.reflect();
      }
    },
    pointer() {},
    click() {}, // desktop mode takes no clicks, and the lake has nothing to click in window mode either (DESIGN.md section 3)
    status: () => ({ line: 'Lake', diagnostics: 'lake, still picture' }),
    menuItems: () => [], // no scene actions: the tray has the host's items
    onMenu() {},
    serialize: () => ({}), // no record, no state
    dispose() {
      water.dispose();
      root.destroy({ children: true }); // the sprites; a texture some trees share is freed once, below
      lightView.dispose();
      for (const list of pictures.values()) for (const { texture } of list) texture.destroy(true);
    },
    debug: {
      layers: () => LAYERS.slice(),
      fit: () => ({ ...current }),
      land: () => land,
      redraws: () => redraws,
      light: () => ({
        ...lightView.debug(),
        tod: light.tod,
        tints: light.tints,
        grade: light.grade,
      }),
      water: () => water.debug(),
      trees: () =>
        trees.map(({ tree, stand }) => ({ species: tree.species, x: stand.x, y: stand.y })),
    },
  };
}
