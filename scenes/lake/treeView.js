// The trees of the lake on the banks (DESIGN.md sections 4.2 and 7). A conifer is one picture and a leafy tree a trunk and a crown,
// the textures painted once and shared by the trees of the same species and seed. A crown follows the year: when its look (how
// many of its leaves are there and what colour they are, in steps: `game/year.js`) moves a step it is painted again, **one tree in a
// frame**, and the texture it leaves is freed (a texture some other tree still shows is kept: they are counted). A crown with no
// leaves is not shown (the bare trunk and limbs stand). Nothing here reads the clock: `look(i, steps)` is given the numbers.
import { Container } from 'pixi.js';
import { rasterize, spriteOf } from '../../shared/picture/raster.js';
import { treeColours } from './art/palette.js';
import { TREES, crownBox, crownPicture, hasWood, treePictures, trunkPicture } from './art/trees.js';
import { CONIFERS } from './art/conifers.js';
import { fromSteps } from './game/year.js';
import { snowUnder } from './art/snow.js';
import { bankTopAt } from './art/landscape.js';
import { hazeOf, hazePicture } from './art/haze.js';
import { RIM_OFFSET, silhouetteOf } from './art/rim.js';
import { rimSide } from './game/shade.js';

/** The snow's copy of a tree is painted at this share of the tree's own resolution: a rim of white two units wide needs no more. */
const SNOW_RESOLUTION = 0.45;

/**
 * @param {object} args
 * @param {import('pixi.js').Renderer} args.renderer
 * @param {Record<string, Container>} args.layers  the layers by name (`trees-back`, `trees-front`)
 * @param {ReturnType<typeof import('./art/landscape.js').landscape>} args.land  the banks the trees stand on
 * @param {{leaf: number, colour: number}[]} args.looks  the first look of every tree, in steps (`stepsOf`)
 */
export function createTrees({ renderer, layers, land, looks }) {
  const counted = new Map(); // key -> { texture, count }: the textures in use, each freed when its last tree lets go
  const hold = (key, make) => {
    let entry = counted.get(key);
    if (!entry) counted.set(key, (entry = { texture: make(), count: 0 }));
    entry.count++;
    return entry.texture;
  };
  const release = (key) => {
    const entry = counted.get(key);
    if (!entry || --entry.count > 0) return;
    entry.texture.destroy(true);
    counted.delete(key);
  };

  const trees = TREES.map((tree, i) => {
    const stand = new Container();
    stand.label = `tree-${tree.species}`;
    // a tree may be mirrored (`flip`), stretched in height (`stretch`), leaning (`lean`) or toned (`shade`, a tint): the same picture, another tree
    stand.scale.set(tree.scale * (tree.flip ? -1 : 1), tree.scale * (tree.stretch ?? 1));
    if (tree.shade) stand.tint = tree.shade;
    if (tree.lean) stand.rotation = tree.lean;
    const leafy = !CONIFERS[tree.species];
    const haze = Math.round(hazeOf(tree) * 100); // in hundredths: part of a texture's key
    const item = {
      tree,
      stand,
      leafy,
      haze,
      sprite: null,
      key: null,
      steps: null,
      base: 0,
      snow: null,
    };
    item.tone = 0xffffff;
    if (leafy) {
      if (hasWood(tree.species)) {
        const trunk = hazePicture(trunkPicture(tree.species, tree.seed), haze / 100);
        const key = `${tree.species}:${tree.seed}:trunk:${haze}`;
        stand.addChild(
          spriteOf(
            trunk,
            hold(key, () => rasterize(trunk, renderer)),
          ),
        );
      }
      paint(item, looks[i]);
    } else {
      const picture = hazePicture(treePictures(tree.species, tree.seed)[0], haze / 100);
      const key = `${tree.species}:${tree.seed}:${haze}`;
      item.sprite = spriteOf(
        picture,
        hold(key, () => rasterize(picture, renderer)),
      );
      stand.addChild(item.sprite);
    }
    layers[tree.layer].addChild(stand);
    const bank = tree.behind ? land.rightBack : land.right;
    item.base = bankTopAt(bank, tree.x) + tree.sink;
    return item;
  });

  /** Shows a crown in a look (steps): a texture painted for it, or none when no leaf is there. */
  function paint(item, steps) {
    const { species, seed } = item.tree;
    const key =
      steps.leaf === 0
        ? null
        : `${species}:${seed}:${steps.leaf}:${steps.colour}:${steps.bloom ?? 0}:${item.haze}`;
    const old = item.key;
    item.key = key;
    item.steps = steps;
    if (key) {
      const { leaf, colour, bloom } = fromSteps(steps);
      const texture = hold(key, () =>
        rasterize(
          hazePicture(
            crownPicture(species, seed, leaf, treeColours(species, colour), bloom),
            item.haze / 100,
          ),
          renderer,
        ),
      );
      if (item.sprite) item.sprite.texture = texture;
      else {
        item.sprite = spriteOf(crownBox(species, seed), texture);
        item.sprite.tint = item.tone;
        item.stand.addChild(item.sprite);
      }
    }
    if (item.sprite) item.sprite.visible = key !== null;
    if (old) release(old);
  }

  // The snow on the boughs and the tiers: a white copy of a tree's wood (or of a conifer) behind it, moved up a little (`art/snow.js`),
  // made when the snow comes and freed when it goes, one tree in a frame like the crowns.
  let snowWanted = 0;
  const snowKey = (tree) => `${tree.species}:${tree.seed}:snow`;
  const snowed = (item) => !!item.snow;
  const snowable = (item) => item.tree.species !== 'shrub';
  const lays = (item) => snowable(item) && snowWanted > 0.04;
  function setSnow(item) {
    const { tree, stand } = item;
    if (lays(item)) {
      if (!item.snow) {
        const picture = item.leafy
          ? trunkPicture(tree.species, tree.seed)
          : treePictures(tree.species, tree.seed)[0];
        const under = snowUnder(
          picture,
          item.leafy ? 2.2 : 4.6,
          (picture.pixelWidth / picture.width) * SNOW_RESOLUTION,
        );
        const key = snowKey(tree);
        item.snow = spriteOf(
          under,
          hold(key, () => rasterize(under, renderer)),
        );
        stand.addChildAt(item.snow, 0);
      }
      item.snow.alpha = Math.min(1, snowWanted * 1.25);
    } else if (item.snow) {
      item.snow.destroy();
      item.snow = null;
      release(snowKey(tree));
    }
  }

  // The rim of a low sun: a flat copy of a tree's silhouette behind it, a few units toward the sun, in the sun's warm colour
  // (`art/rim.js`). Made when the golden hour comes and freed when it goes, one tree in a frame like the snow.
  let rimWanted = 0;
  let rimColour = 0xffe2b0;
  let rimSun = 0; // the sun's x on the screen
  const rimable = (item) => !item.tree.behind && (!item.leafy || item.key !== null);
  const rimKey = (item) => {
    if (rimWanted <= 0.03 || !rimable(item)) return null;
    const { species, seed } = item.tree;
    return item.leafy ? `rim:${species}:${seed}:${item.steps.leaf}` : `rim:${species}:${seed}`;
  };
  const rimDiffers = (item) => (item.rim?.key ?? null) !== rimKey(item);
  function setRim(item) {
    const { species, seed } = item.tree;
    const key = rimKey(item);
    if (item.rim) {
      item.rim.sprite.destroy();
      release(item.rim.key);
      item.rim = null;
    }
    if (!key) return;
    const picture = silhouetteOf(
      item.leafy
        ? crownPicture(species, seed, fromSteps(item.steps).leaf)
        : treePictures(species, seed)[0],
    );
    const sprite = spriteOf(
      picture,
      hold(key, () => rasterize(picture, renderer)),
    );
    item.stand.addChildAt(sprite, 0);
    item.rim = { key, sprite, x0: picture.x };
  }
  /** Moves every rim to its side of its tree, in the sun's colour and the strength asked. */
  function placeRims() {
    for (const item of trees) {
      if (!item.rim) continue;
      const { sprite, x0 } = item.rim;
      const { stand } = item;
      const side = rimSide(rimSun, stand.x);
      sprite.x = x0 + (side * RIM_OFFSET) / (stand.scale.x || 1); // in the tree's own units, flipped with it
      sprite.tint = rimColour;
      sprite.alpha = rimWanted;
    }
  }

  let wanted = looks;
  const differs = (item, i) =>
    item.leafy &&
    (item.steps.leaf !== wanted[i].leaf ||
      item.steps.colour !== wanted[i].colour ||
      (item.steps.bloom ?? 0) !== (wanted[i].bloom ?? 0));

  return {
    trees,
    /** Sets the look of every tree (steps). */
    look(next) {
      wanted = next;
    },
    /** The season's tone of every tree's leaves or needles (a tint, `toneOf`): not of its trunk, not of the snow on it. */
    tone(colours) {
      trees.forEach((item, i) => {
        item.tone = colours[i];
        if (item.sprite) item.sprite.tint = item.tone;
      });
    },
    /** How much snow lies on the boughs and the conifers (0 to 1); `now` lays it on every tree at once (the first look). */
    snow(amount, now = false) {
      snowWanted = amount;
      if (now)
        for (const item of trees) if (snowable(item) && lays(item) !== snowed(item)) setSnow(item);
    },
    /** The rim light of a low sun: its strength (0 to 1), its colour (a number) and the sun's x on the screen; `now` makes every rim at once. */
    rim(strength, colour, sunX, now = false) {
      rimWanted = strength;
      rimColour = colour;
      rimSun = sunX;
      if (now) for (const item of trees) if (rimDiffers(item)) setRim(item);
      placeRims();
    },
    /** Paints at most one crown whose look is not the wanted one, or lays or lifts the snow of one tree; true when it did. */
    pump() {
      const i = trees.findIndex(differs);
      if (i >= 0) {
        paint(trees[i], wanted[i]);
        return true;
      }
      const j = trees.findIndex((item) => snowable(item) && lays(item) !== snowed(item));
      if (j >= 0) {
        setSnow(trees[j]);
        return true;
      }
      const r = trees.findIndex(rimDiffers);
      if (r >= 0) {
        setRim(trees[r]);
        placeRims();
        return true;
      }
      for (const item of trees) if (item.snow) item.snow.alpha = Math.min(1, snowWanted * 1.25);
      return false;
    },
    /** How many trees still differ from the look (crowns) or the snow wanted. */
    pending: () =>
      trees.filter(differs).length +
      trees.filter((item) => snowable(item) && lays(item) !== snowed(item)).length +
      trees.filter(rimDiffers).length,
    textures: () => counted.size,
    dispose() {
      for (const { texture } of counted.values()) texture.destroy(true);
      counted.clear();
    },
  };
}
