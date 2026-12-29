// The lake scene (scenes/lake/DESIGN.md): a still lake with a wooded bank on the right, seen through the real day, season and
// weather. **Step 1, the still picture:** the sky, the ranges, the near ridge, the far forest, the bank with its trees
// on it (five leafy species, spruces and pines), and the lake with the land upside down in it, its rows sliding.
// **Step 2b, the light:** the sky's colours, the sun, the moon and the stars follow the day of `host.world`, and a grade over
// the land and the water follows the light (`game/light.js`, `lightView.js`). The scene keeps no record: what it shows is a
// function of the clock and `host.world` (DESIGN.md section 4); the season comes in 2c.
//
// The sky is one small gradient texture stretched over the width; the rest are flat polygons, drawn again when the width the
// screen shows changes (a resize to the same width draws nothing), never a texture the size of the screen.
import { Container, FillGradient, Graphics } from 'pixi.js';
import { hexNumber, mix, rgb01 } from '../../shared/colour.js';
import { landscape, farTree, farSpruce, BANK_LIP, bankTopAt, SEED } from './art/landscape.js';
import { meadowOf } from './art/meadow.js';
import { paintMeadow } from './meadowView.js';
import { SUMMER_NOON as C, landColours } from './art/palette.js';
import { FAR_SHORE, bankPlace, bankScale, fit, place } from './layout.js';
import { TREES, sizeOf } from './art/trees.js';
import { lightAt } from './game/light.js';
import {
  butterfliesAt,
  deerAt,
  farDeerAt,
  dragonfliesAt,
  nearDragonflyAt,
  nearButterfliesAt,
  ducksAt,
  geeseAt,
  heronAt,
  winterCoat,
} from './game/animals.js';
import { animalLight } from './animal3d/light.js';
import { withFlurry } from './game/flurry.js';
import {
  VISITORS,
  fallingOf,
  firefliesAt,
  fishAt,
  flockAt,
  hazeTint,
  lightTint,
  mistAt,
  rainRings,
  rainRingsFor,
  rippleOf,
  swayAt,
  oddsOf,
  visitorsNow,
  weightOf,
} from './game/life.js';
import { meteorAt } from './game/meteor.js';
import {
  COLOUR_STEPS,
  LEAF_STEPS,
  daysOf,
  landLookAt,
  lookAt,
  offsetOf,
  stepsOf,
  toneOf,
} from './game/year.js';
import { createFallView } from './fallView.js';
import { createLightView } from './lightView.js';
import { createSkyView } from './skyView.js';
import { createWaterLife } from './waterLife.js';
import { createAnimalView } from './animalView.js';
import { createBankLife } from './bankView.js';
import { snowCaps } from './art/snow.js';
import { faces, ridgeForest } from './art/relief.js';
import { bankForm as bankFormOf } from './art/bankform.js';
import { WINTER_STEPS, winterAt, winterSteps } from './game/winter.js';
import { statusLine } from './game/words.js';
import { createWinter } from './snowView.js';
import { createPebbleView } from './pebbleView.js';
import { THROW_CAP, pebbleAt, planThrow, waterAt } from './game/pebble.js';
import { createTrees } from './treeView.js';
import { createShadows } from './shadowView.js';
import { rimStrength } from './game/shade.js';
import { createWater } from './waterView.js';
import { createForeground } from './foregroundView.js';
import { liftOf, onCorner } from './art/corner.js';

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
  'litter',
  'foreground',
  'falling',
];

const NONE = Object.freeze([]);

/** Every kind of visitor with none going on. */
const noVisitors = () => Object.fromEntries(VISITORS.map((v) => [v.name, null]));

/** How often, in seconds, the scene reads the world again (the sun moves a unit in half a minute, the sky changes in steps). */
const LIGHT_EVERY = 2;

/**
 * @param {import('../../app/page/host.js').SceneHost} host
 * @returns {Promise<import('../../app/page/host.js').Scene>}
 */
export default async function create(host) {
  const land = landscape();
  const meadow = meadowOf(SEED + 77); // the far shore's meadow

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
  const capsPale = new Graphics();
  const capsRange = new Graphics();
  // The form of the land (`art/relief.js`): shadowed and lit faces and gullies over each range (over its snow too), the haze
  // that the ranges fade into at their foot, and the small spruces on the near ridge. The shapes come from the top lines alone,
  // so they are worked out once; the colours follow the season.
  const reliefPale = new Graphics();
  const reliefRange = new Graphics();
  const reliefRidge = new Graphics();
  const haze = new Graphics();
  // One gradient, made once ('local': it stretches to the band; a gradient owns a texture that a Graphics does not free).
  const hazeFill = new FillGradient({
    type: 'linear',
    start: { x: 0, y: 0 },
    end: { x: 0, y: 1 },
    colorStops: [
      { offset: 0, color: 'rgba(255,255,255,0)' },
      { offset: 0.55, color: 'rgba(255,255,255,0.32)' },
      { offset: 1, color: 'rgba(255,255,255,0.8)' },
    ],
    textureSpace: 'local',
  });
  // One gradient for each range's shadow ('local': it stretches over the shadow's own height; a gradient owns a texture).
  const shadowFills = Object.fromEntries(
    [0.6, 1, 0.7].map((k) => [
      k,
      new FillGradient({
        type: 'linear',
        start: { x: 0, y: 0 },
        end: { x: 0, y: 1 },
        colorStops: [
          { offset: 0, color: `rgba(52,73,92,${0.3 * k})` },
          { offset: 0.45, color: `rgba(52,73,92,${0.2 * k})` },
          { offset: 1, color: `rgba(52,73,92,${0.03 * k})` },
        ],
        textureSpace: 'local',
      }),
    ]),
  );
  const RELIEF_FOOT = FAR_SHORE + 10;
  const relief = {
    pale: faces(land.pale, { base: RELIEF_FOOT, seed: 61, rise: 26, gullies: 0.3 }),
    range: faces(land.range, { base: RELIEF_FOOT, seed: 67, rise: 30, gullies: 0.4 }),
    ridge: faces(land.ridge, { base: RELIEF_FOOT, seed: 71, rise: 14, gullies: 0 }),
    trees: ridgeForest(land.ridge, { foot: FAR_SHORE - 20, seed: 73 }),
  };
  // the form of the two front banks: shade, patches of grass, the wet foot and its stones (worked out once, from the bank lines)
  const bankForm = bankFormOf(land.right, 83);
  layers.mountains.addChild(pale, capsPale, reliefPale, range, capsRange, reliefRange, haze);
  layers.ridge.addChild(ridge, reliefRidge, foothills);
  layers.forest.addChild(forest);
  layers['banks-back'].addChild(banksBack);
  layers.banks.addChild(banks);

  // The year: how many leaves each tree has and what colour they are, and the land's colours (`game/year.js`). The first look is
  // painted at once; later ones are painted a crown at a time (`treeView.js`).
  const yearOf = (snapshot) => {
    const days = daysOf(snapshot.season, host.place.get().latitude);
    const land = landLookAt(days);
    return {
      looks: TREES.map((tree, i) => stepsOf(lookAt(tree.species, days, offsetOf(i)))),
      tones: TREES.map((tree, i) => hexNumber(toneOf(tree.species, i, days))),
      land: {
        grow: Math.round(land.grow * LEAF_STEPS),
        turn: Math.round(land.turn * LEAF_STEPS),
        bloom: Math.round(land.bloom * LEAF_STEPS),
        leaf: Math.round(land.leaf * LEAF_STEPS),
        c: Math.round(land.c * COLOUR_STEPS),
        litter: Math.round(land.litter * LEAF_STEPS),
        ...winterSteps(winterAt(snapshot)),
      },
    };
  };
  const landOf = ({ grow, turn, leaf, c, snow }) =>
    landColours({
      grow: grow / LEAF_STEPS,
      turn: turn / LEAF_STEPS,
      leaf: leaf / LEAF_STEPS,
      c: c / COLOUR_STEPS,
      snow: snow / WINTER_STEPS,
    });
  const first = yearOf(host.world.now());
  const tufts = (steps) => ({
    grow: steps.grow / LEAF_STEPS,
    turn: steps.turn / LEAF_STEPS,
    bloom: steps.bloom / LEAF_STEPS,
    snow: steps.snow / WINTER_STEPS,
  });
  /** What the winter view is told: the snow and the ice, the fallen leaves and their tint. */
  const winterOf = (steps) => ({
    snow: steps.snow / WINTER_STEPS,
    ice: steps.ice / WINTER_STEPS,
    litter: steps.litter / LEAF_STEPS,
    tint: hexNumber(landOf(steps).litter),
  });
  let landSteps = first.land;
  let L = { ...C, ...landOf(landSteps) }; // the palette the land is drawn in now

  // The trees: each a container of one to two sprites (trunk and crown, or one conifer); the foot stands on the front bank at its x.
  const bankLife = createBankLife({ renderer: host.app.renderer, layer: layers.banks, land });
  bankLife.look(tufts(first.land));
  // The near corner, cattails and flowers, in front of everything (DEC-209, DEC-235).
  const foreground = createForeground({ renderer: host.app.renderer, layer: layers.foreground });
  foreground.look(tufts(first.land));
  let lift = 0; // how far the corner stands up from the bottom, over a taskbar or a Dock
  // the dragonfly and the butterflies of the near corner, drawn over it (the animals of the shore are under them, in `litter`)
  const nearView = createAnimalView({ layer: layers.foreground });
  const treeView = createTrees({ renderer: host.app.renderer, layers, land, looks: first.looks });
  const trees = treeView.trees;
  treeView.snow(first.land.snow / WINTER_STEPS, true);
  treeView.tone(first.tones);
  // The shadows of the trees on the bank, and (in `treeView`) the rim of a low sun on their crowns (`game/shade.js`).
  const shadows = createShadows({ renderer: host.app.renderer, layer: layers.banks, trees });
  // The winter and the litter: the ice rim and its floes, the fallen leaves (`snowView.js`).
  const winter = createWinter({ layer: layers.litter, land });
  winter.look(winterOf(first.land));

  // The water: the layers above (all but itself and the falling things) drawn upside down, the far land about the far shore and the banks and trees about the water line, into a half-size texture.
  const water = createWater({
    renderer: host.app.renderer,
    far: ['sky', 'stars', 'sun-moon', 'clouds', 'mountains', 'ridge', 'forest', 'mist'].map(
      (n) => layers[n],
    ),
    near: ['banks-back', 'trees-back', 'trees-front', 'banks'].map((n) => layers[n]),
    layer: layers.water,
    colours: C,
    low: () => bankLife.low(),
    apart: () => skyView.apart(),
  });

  // The weather and what lives on the lake (step 3): clouds, fog and the flock (`skyView.js`), rain, snow, petals, leaves and
  // fireflies (`fallView.js`), the rings and the glints (`waterLife.js`); the wind moves the water, the trees
  // and the grass in `update`. What the world says is read every `LIGHT_EVERY` seconds (`slow`); the clock moves every frame.
  const skyView = createSkyView({ renderer: host.app.renderer, layers, over: layers.water });
  const waterLife = createWaterLife({ renderer: host.app.renderer, layer: layers.water });
  // The animals of the shore (step 4a): the heron, the deer and the ducks, and the dragonflies, the butterflies and the geese (4b) stand over the banks and the water (`animalView.js`).
  const animalView = createAnimalView({ layer: layers.litter });
  const groundOf = (side, x) => bankTopAt(land[side], x);
  const fallView = createFallView({ renderer: host.app.renderer, layer: layers.falling });
  // The skipping pebble (`game/pebble.js`): the throws on the water now. They are over in seconds and are not saved.
  const pebbleView = createPebbleView({ renderer: host.app.renderer, layer: layers.falling });
  const bankFrom = land.right.top[0][0];
  let throws = [];
  let thrown = 0;
  let reduced = host.settings?.reducedMotion === true;
  let odds = oddsOf(host.settings?.options?.animals); // the setting "Animals" (DEC-234)
  let slow = null;
  let visitors = noVisitors();
  const weights = new Map(); // the weight a window of a visitor had when it was first seen: a weather change does not remove it
  const weightFor = (name, window) => {
    const key = `${name}:${window}`;
    if (!weights.has(key)) {
      if (weights.size > 64) weights.delete(weights.keys().next().value);
      weights.set(key, weightOf(name, slow.snapshot, light.tod, false, slow.days.day, odds));
    }
    return weights.get(key);
  };
  /** What the weather asks for at this reading: counts, mist, the colour of the haze, the fireflies. */
  const slowOf = (snapshot) => {
    const days = daysOf(snapshot.season, host.place.get().latitude);
    const year = landLookAt(days);
    return {
      snapshot,
      days,
      counts: fallingOf(snapshot, year, lookAt('dogwood', days).bloom),
      mist: mistAt(snapshot, year.grow),
      tint: hexNumber(hazeTint(light.tod, snapshot.weather)),
      lightTint: hexNumber(lightTint(light.tod)),
      dim: 1 - 0.25 * light.tod.night,
      winter: winterCoat(days.day),
      animalLight: animalLight(light.tod, rgb01(lightTint(light.tod)), 1 - 0.25 * light.tod.night),
      flies: firefliesAt(snapshot, days, light.tod),
      rings: rainRingsFor(snapshot.weather),
    };
  };

  /** Reads the world and shows its light (the sky, the bodies, the grade over the land and the water) and its year. */
  function relight() {
    const opening = slow === null; // the first reading: the rims of a low sun are made at once, like the crowns and the snow
    const snapshot = host.world.now();
    const year = yearOf(snapshot);
    treeView.look(year.looks);
    treeView.tone(year.tones);
    if (Object.keys(year.land).some((k) => year.land[k] !== landSteps[k])) {
      landSteps = year.land;
      L = { ...C, ...landOf(landSteps) };
      bankLife.look(tufts(landSteps));
      foreground.look(tufts(landSteps));
      treeView.snow(landSteps.snow / WINTER_STEPS);
      winter.look(winterOf(landSteps));
      if (drawnFor) {
        drawnFor = null; // the land is drawn again in its new colours
        draw();
      }
    }
    light = lightAt(snapshot);
    slow = slowOf(snapshot);
    lightView.apply(light);
    for (const [name, colour] of Object.entries(light.tints)) layers[name].tint = hexNumber(colour);
    layers.foreground.tint = hexNumber(light.tints['trees-front']); // the near reeds stand in the light of the front trees
    const sunX = place('centre', light.sun.x, current.width);
    shadows.look(
      { sun: { x: sunX, y: light.sun.y, alpha: light.sun.alpha } },
      current.width / 2,
      landSteps.snow / WINTER_STEPS,
    );
    const rimColour = hexNumber(mix(light.sun.tint, '#ffe6b8', 0.45));
    treeView.rim(rimStrength(light.glow), rimColour, sunX, opening);
    water.tint(light.grade);
    winter.grade(hexNumber(light.tints.banks)); // the litter and the ice stand in the light of the banks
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
      [pale, land.pale, L.paleRange],
      [range, land.range, L.farRange],
      [ridge, land.ridge, L.nearRidge],
      [foothills, land.foothills, L.foothills],
    ]) {
      g.clear();
      closed(g, points, middle, FAR_SHORE + 10, colour);
    }
    // the snow on the two ranges: caps on the peaks that reach lower the more snow lies
    const snow = landSteps.snow / WINTER_STEPS;
    for (const [g, points, seed] of [
      [capsPale, land.pale, 11],
      [capsRange, land.range, 23],
    ]) {
      g.clear();
      for (const cap of snowCaps(points, snow, seed))
        g.poly(cap.map((v, i) => (i % 2 ? v : v + middle))).fill(hexNumber(L.snowCap));
    }

    // the faces: shadow on the side away from the sun, a lit edge, gullies; fainter on the pale range, which is further away
    const SHADE = 0x34495c;
    const LIGHT = 0xfbf4e2;
    for (const [g, form, k] of [
      [reliefPale, relief.pale, 0.6],
      [reliefRange, relief.range, 1],
      [reliefRidge, relief.ridge, 0.7],
    ]) {
      g.clear();
      const at = (poly) => poly.map((v, i) => (i % 2 ? v : v + middle));
      // the shadow is strongest under the summit and thins to nothing at the foot, where the air takes it (not one flat wedge)
      for (const poly of form.shadow) g.poly(at(poly)).fill(shadowFills[k]);
      for (const poly of form.lit) g.poly(at(poly)).fill({ color: LIGHT, alpha: 0.26 * k });
      for (const poly of form.gullies) g.poly(at(poly)).fill({ color: SHADE, alpha: 0.12 * k });
    }
    // the haze at the foot of the ranges, in the colour of the air there
    haze
      .clear()
      .rect(0, 430, width, RELIEF_FOOT - 430)
      .fill(hazeFill);
    haze.tint = hexNumber(mix(L.paleRange, L.skyHorizon, 0.45));
    // the near ridge's wood: the evergreens of the far forest, darker in the shade and lighter where the sun falls on them
    const wood = [
      mix(L.farForest[2], '#24372f', 0.35),
      mix(L.farForest[2], L.nearRidge, 0.25),
      mix(L.farForest[1], L.nearRidge, 0.35),
    ];
    for (const tree of relief.trees) {
      const x = tree.x + middle;
      if (x < -40 || x > width + 40) continue;
      const half = tree.width / 2;
      reliefRidge
        .poly([x - half, tree.base, x + half, tree.base, x, tree.base - tree.height])
        .fill(hexNumber(wood[tree.tone]));
    }

    forest.clear();
    // The tufts stand at the tip of the bank, so each moves with the bank (held to its edge), not with the middle. The far shore
    // runs on past the screen to the left; only what the screen shows is drawn.
    const seen = (x) => x > -40 && x < width + 40;
    for (const t of land.tufts) {
      const x = bankPlace('right', t.x, width);
      forest.ellipse(x, t.y, t.rx, t.ry).fill(hexNumber(L.farTufts[t.tone]));
    }
    const leafyTree = (tree) => {
      if (!seen(tree.x + middle)) return;
      const colour = hexNumber(L.farLeafy[tree.tone]);
      for (const points of farTree({ ...tree, x: tree.x + middle }))
        forest.poly(points).fill(colour);
    };
    // three rows going back: the back one mixed with the air, the front one a little darker
    const rowColour = [
      L.farForest.map((c) => hexNumber(mix(c, L.skyHorizon, 0.32))),
      L.farForest.map((c) => hexNumber(c)),
      L.farForest.map((c) => hexNumber(mix(c, '#22342d', 0.2))),
    ];
    const spruces = (row) => {
      for (const tree of land.forest) {
        if (tree.row !== row || !seen(tree.x + middle)) continue;
        forest.poly(farSpruce({ ...tree, x: tree.x + middle })).fill(rowColour[row][tree.tone]);
      }
    };
    spruces(0);
    for (const tree of land.leafy) if (!tree.front) leafyTree(tree);
    spruces(1);
    for (const tree of land.leafy) if (tree.front) leafyTree(tree);
    spruces(2);
    const meadowArgs = { meadow, colours: L, snow, middle, width };
    paintMeadow(forest, 'ground', meadowArgs);
    // the dark edge of the far shore at the water
    const shore = land.shore.filter(([x]) => seen(x + middle));
    const edge = shore.flatMap(([x, y]) => [x + middle, y]);
    forest
      .poly([...edge, shore.at(-1)[0] + middle, FAR_SHORE, shore[0][0] + middle, FAR_SHORE])
      .fill(hexNumber(mix(L.farForest[2], '#1c2a26', 0.55)));
    paintMeadow(forest, 'edge', meadowArgs); // the fringe of grass and the gravel break that line

    banks.clear();
    banksBack.clear();
    for (const [g, side, bank, body, lip] of [
      [banksBack, 'right', land.rightBack, L.bankBack, L.bankBackLip],
      [banks, 'right', land.right, L.bank, L.bankLip],
    ]) {
      // the bank is drawn narrower on a narrow screen (`bankScale`), its heights as they are
      const at = (points) => points.map(([x, y]) => [bankPlace(side, x, width), y]);
      closed(g, at(bank.top), 0, bank.foot, lip);
      closed(
        g,
        at(bank.top.map(([x, y]) => [x, Math.min(y + BANK_LIP, bank.foot)])),
        0,
        bank.foot,
        body,
      );
      if (g !== banks) continue;
      // the form of a front bank: the shade deepening toward the water, light and dark patches of grass, the wet foot with stones
      const form = bankForm;
      const place = (poly) => poly.map((v, i) => (i % 2 ? v : bankPlace(side, v, width)));
      const shade = mix(body, '#1b261a', 0.62);
      for (const band of form.bands)
        g.poly(place(band)).fill({ color: hexNumber(shade), alpha: 0.1 });
      for (const p of form.patches) {
        g.ellipse(bankPlace(side, p.x, width), p.y, p.rx, p.ry).fill(
          p.light
            ? { color: hexNumber(lip), alpha: 0.38 }
            : { color: hexNumber(shade), alpha: 0.2 },
        );
      }
      g.poly(place(form.wet)).fill(hexNumber(mix(body, '#2b2a1c', 0.6)));
      const stone = mix(body, '#9a978a', 0.6);
      for (const st of form.stones) {
        const x = bankPlace(side, st.x, width);
        g.ellipse(x, st.y, st.rx, st.ry).fill(hexNumber(mix(stone, '#2b2a1c', 0.25)));
        g.ellipse(x - st.rx * 0.2, st.y - st.ry * 0.35, st.rx * 0.65, st.ry * 0.55).fill(
          hexNumber(stone),
        );
      }
    }
  }

  /** A stone thrown to where the player clicked (screen pixels), if that is open water (not a bank, not the near corner) and there is room for one more. */
  function skip(px, py) {
    const x = (px - current.x) / current.scale;
    const y = (py - current.y) / current.scale;
    const { width } = current;
    if (!waterAt(x, y, width, bankFrom) || onCorner(x, y, width, lift)) return;
    const now = host.clock.now();
    throws = throws.filter(({ start, plan }) => pebbleAt(plan, (now - start) / 1000));
    if (throws.length >= THROW_CAP) return;
    const fish = slow.snapshot.snowCover <= 0.3;
    throws.push({
      start: now,
      plan: planThrow({
        x,
        y,
        width,
        bankFrom,
        number: thrown++,
        fish,
        reduced,
        blocked: (bx, by) => onCorner(bx, by, width, lift),
      }),
    });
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
        const k = bankScale(current.width) * sizeOf(tree.species);
        stand.position.set(bankPlace(tree.anchor, tree.x, current.width), base);
        stand.scale.set(
          tree.scale * k * (tree.flip ? -1 : 1),
          tree.scale * k * (tree.stretch ?? 1),
        );
      }
      bankLife.layout(current.width);
      lift = liftOf(host.safeArea?.get().bottom, current.scale);
      foreground.layout(current.width, lift);
      winter.layout(current.width);
      relight();
      if (water.layout(current)) water.reflect();
    },
    update(dt) {
      sinceLight += dt;
      if (sinceLight >= LIGHT_EVERY) relight();
      treeView.pump(); // one crown a frame
      const ms = host.clock.now();
      const t = ms / 1000;
      const { weather } = slow.snapshot;
      const { width } = current;
      const ripple = rippleOf(weather, reduced);
      water.shift(t, ripple.amp, ripple.rate); // the rows slide as a function of the clock
      lightView.animate(t, reduced); // the stars twinkle and the rays of the sun breathe
      trees.forEach(({ stand }, i) => {
        stand.skew.x = swayAt(t, i, weather.wind, reduced);
      });
      bankLife.sway(t, weather.wind, reduced);
      foreground.sway(t, weather.wind, reduced);
      winter.drift(t, weather.wind, reduced); // the floes and the floating leaves

      // The visitors of the clock: one at a time, none with reduced motion (`shared/events.js`).
      visitors = reduced ? noVisitors() : visitorsNow(ms, weightFor);
      const jump = visitors.fish ? fishAt(visitors.fish, width) : null;
      const pebbles = [];
      throws = throws.filter(({ start, plan }) => {
        const frame = pebbleAt(plan, (ms - start) / 1000);
        if (frame) pebbles.push(frame);
        return frame !== null;
      });
      // one fish at a time: the visitor's, and only without one the fish that answers a stone
      const answer = jump ? null : (pebbles.find((p) => p.fish)?.fish ?? null);
      const splashRings = [...pebbles.flatMap((p) => p.rings), ...(answer?.rings ?? [])];
      pebbleView.update(
        pebbles.flatMap((p) => p.stone ?? []),
        pebbles.flatMap((p) => p.drops),
        hexNumber(mix(light.grade, '#ffffff', 0.45)), // lit like the water, but never lost in the dark
      );
      skyView.update({
        t,
        width,
        weather,
        mist: slow.mist,
        tint: slow.tint,
        dim: slow.dim,
        reduced,
        birds: visitors.flock ? flockAt(visitors.flock, width) : null,
        meteor: visitors.meteor ? meteorAt(visitors.meteor, width, light.stars) : null,
      });
      const body = light.sun.alpha >= light.moon.alpha ? light.sun : light.moon;
      waterLife.update({
        t,
        rings:
          slow.rings || jump || splashRings.length
            ? [...splashRings, ...rainRings(t, slow.rings, width), ...(jump?.rings ?? [])]
            : NONE,
        tint: light.grade,
        glint: {
          x: place('centre', body.x, width),
          amount:
            Math.min(1, body.alpha * (body === light.sun ? 1 : 0.7)) *
            (1 - weather.cloud * 0.5) *
            (1 - weather.precipitation),
          low: body === light.sun ? light.tod.golden * (1 - light.tod.night) : 0,
          colour: body === light.sun ? hexNumber(light.sun.tint) : 0xdce6ff,
        },
        reduced,
      });
      animalView.update({
        fish: jump?.fish ?? answer?.fish ?? null,
        heron: visitors.heron ? heronAt(visitors.heron, width) : null,
        deer: visitors.deer ? deerAt(visitors.deer, width, groundOf, slow.winter) : null,
        farDeer: visitors.fardeer ? farDeerAt(visitors.fardeer, width, slow.winter) : NONE,
        ducks: visitors.ducks ? ducksAt(visitors.ducks, width, slow.days.day) : NONE,
        flies: visitors.dragonflies
          ? dragonfliesAt(visitors.dragonflies, width, bankLife.perches())
          : NONE,
        butterflies: visitors.butterflies
          ? butterfliesAt(visitors.butterflies, width, bankLife.spots())
          : NONE,
        geese: visitors.geese ? geeseAt(visitors.geese, width) : NONE,
        light: slow.animalLight,
      });
      nearView.update({
        heron: null,
        deer: null,
        ducks: NONE,
        flies: visitors.nearfly
          ? nearDragonflyAt(visitors.nearfly, width, foreground.perches(), lift)
          : NONE,
        butterflies: visitors.nearwings
          ? nearButterfliesAt(visitors.nearwings, foreground.spots())
          : NONE,
        light: slow.animalLight,
      });
      fallView.update({
        t,
        width,
        top: current.top,
        wind: weather.wind,
        counts: visitors.flurry ? withFlurry(slow.counts, visitors.flurry) : slow.counts,
        tint: slow.lightTint,
        flies: slow.flies,
        reduced,
      });
      if (water.due(dt)) water.reflect();
    },
    onSettings(settings) {
      reduced = settings.reducedMotion === true;
    },
    // A choice made in Settings applies at once: the windows going on are weighed again.
    onOption(id, value) {
      if (id !== 'animals') return;
      odds = oddsOf(value);
      weights.clear();
    },
    // After a jump of the clock: read the world now, so no visitor is weighed by the weather of before the jump.
    resume() {
      relight();
    },
    setVisible(value) {
      if (value) {
        relight(); // the light may have moved while nobody looked
        water.reflect();
      }
    },
    pointer() {},
    // A click on the water in window mode skips a pebble there (DEC-226); in desktop mode a double click on the bare
    // desktop does (Windows, DEC-188).
    click: skip,
    drop: skip,
    status: () => {
      const snapshot = host.world.now();
      return {
        line: statusLine(snapshot),
        diagnostics: `lake, ${statusLine(snapshot).toLowerCase()}`,
      };
    },
    menuItems: () => [], // no scene actions: the tray has the host's items
    onMenu() {},
    serialize: () => ({}), // no record, no state
    dispose() {
      hazeFill.destroy();
      for (const fill of Object.values(shadowFills)) fill.destroy();
      water.dispose();
      root.destroy({ children: true }); // the sprites; the textures are freed below
      lightView.dispose();
      shadows.dispose();
      treeView.dispose();
      bankLife.dispose();
      foreground.dispose();
      winter.dispose();
      skyView.dispose();
      waterLife.dispose();
      animalView.dispose();
      nearView.dispose();
      pebbleView.dispose();
      fallView.dispose();
    },
    debug: {
      layers: () => LAYERS.slice(),
      fit: () => ({ ...current }),
      land: () => land,
      redraws: () => redraws,
      year: () => ({
        pending: treeView.pending(),
        textures: treeView.textures(),
        land: landSteps,
        tufts: bankLife.count(),
        winter: winter.debug(),
        looks: trees.map(({ steps }) => steps),
      }),
      light: () => ({
        ...lightView.debug(),
        tod: light.tod,
        tints: light.tints,
        grade: light.grade,
      }),
      shade: () => shadows.debug(),
      water: () => water.debug(),
      pebble: () => ({ throws: throws.length, ...pebbleView.debug() }),
      weather: () => ({
        sky: skyView.debug(),
        fall: fallView.debug(),
        surface: waterLife.debug(),
        counts: slow.counts,
        mist: slow.mist,
        animals: animalView.debug(),
        visitors: Object.fromEntries(Object.entries(visitors).map(([k, v]) => [k, v !== null])),
        kinds: VISITORS.map((v) => v.name),
        odds,
        reduced,
      }),
      trees: () =>
        trees.map(({ tree, stand }) => ({
          species: tree.species,
          anchor: tree.anchor,
          x: stand.x,
          y: stand.y,
          skew: stand.skew.x,
        })),
    },
  };
}
