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
import { bankTopAt } from './art/landscape.js';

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
    const item = { tree, stand, leafy, sprite: null, key: null, steps: null, base: 0 };
    if (leafy) {
      if (hasWood(tree.species)) {
        const trunk = trunkPicture(tree.species, tree.seed);
        const key = `${tree.species}:${tree.seed}:trunk`;
        stand.addChild(
          spriteOf(
            trunk,
            hold(key, () => rasterize(trunk, renderer)),
          ),
        );
      }
      paint(item, looks[i]);
    } else {
      const [picture] = treePictures(tree.species, tree.seed);
      const key = `${tree.species}:${tree.seed}`;
      stand.addChild(
        spriteOf(
          picture,
          hold(key, () => rasterize(picture, renderer)),
        ),
      );
    }
    layers[tree.layer].addChild(stand);
    const left = tree.anchor === 'left';
    const bank = tree.behind
      ? left
        ? land.leftBack
        : land.rightBack
      : left
        ? land.left
        : land.right;
    item.base = bankTopAt(bank, tree.x) + tree.sink;
    return item;
  });

  /** Shows a crown in a look (steps): a texture painted for it, or none when no leaf is there. */
  function paint(item, steps) {
    const { species, seed } = item.tree;
    const key = steps.leaf === 0 ? null : `${species}:${seed}:${steps.leaf}:${steps.colour}`;
    const old = item.key;
    item.key = key;
    item.steps = steps;
    if (key) {
      const { leaf, colour } = fromSteps(steps);
      const texture = hold(key, () =>
        rasterize(crownPicture(species, seed, leaf, treeColours(species, colour)), renderer),
      );
      if (item.sprite) item.sprite.texture = texture;
      else {
        item.sprite = spriteOf(crownBox(species, seed), texture);
        item.stand.addChild(item.sprite);
      }
    }
    if (item.sprite) item.sprite.visible = key !== null;
    if (old) release(old);
  }

  let wanted = looks;
  const differs = (item, i) =>
    item.leafy && (item.steps.leaf !== wanted[i].leaf || item.steps.colour !== wanted[i].colour);

  return {
    trees,
    /** Sets the look of every tree (steps). */
    look(next) {
      wanted = next;
    },
    /** Paints at most one crown whose look is not the wanted one; true when it painted. */
    pump() {
      const i = trees.findIndex(differs);
      if (i < 0) return false;
      paint(trees[i], wanted[i]);
      return true;
    },
    /** How many crowns still differ from the look wanted. */
    pending: () => trees.filter(differs).length,
    textures: () => counted.size,
    dispose() {
      for (const { texture } of counted.values()) texture.destroy(true);
      counted.clear();
    },
  };
}
