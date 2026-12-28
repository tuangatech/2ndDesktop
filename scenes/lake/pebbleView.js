// The stone of the skipping pebble and the drops it throws up (`game/pebble.js` says where; its rings are the water's,
// `waterLife.js`). They are in front of everything, as the stone is thrown from the viewer's side, and have a light of their
// own: the land's night tint would hide them.
import { Container, Sprite } from 'pixi.js';
import { rasterize } from '../../shared/picture/raster.js';
import { STONE_FRAMES, dropPicture, pebblePicture } from './art/weather.js';
import { createPool } from './pool.js';

/** The pictures are drawn at three texture pixels a unit; these bring a sprite of size 1 (near the viewer) to its units. */
const STONE = 0.38;
const DROP = 0.4;

/**
 * @param {object} args
 * @param {import('pixi.js').Renderer} args.renderer
 * @param {Container} args.layer  the `falling` layer, the front one
 */
export function createPebbleView({ renderer, layer }) {
  const stoneTextures = Array.from({ length: STONE_FRAMES }, (_, i) =>
    rasterize(pebblePicture(i), renderer),
  );
  const dropTexture = rasterize(dropPicture(), renderer);
  const root = new Container();
  layer.addChild(root);
  const centred = (texture) => {
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    return sprite;
  };
  const drops = createPool(root, () => centred(dropTexture));
  const reflections = createPool(root, () => centred(stoneTextures[0]));
  const stones = createPool(root, () => centred(stoneTextures[0]));
  const frameOf = (spin) => stoneTextures[Math.floor(spin * STONE_FRAMES) % STONE_FRAMES];

  return {
    /**
     * @param {object[]} nowStones  `{x, y, water, size, tilt, spin}`
     * @param {object[]} nowDrops  `{x, y, size, alpha}`
     * @param {number} tint  the colour they are lit with
     */
    update(nowStones, nowDrops, tint) {
      root.tint = tint;
      drops.show(nowDrops.length, (sprite, i) => {
        const d = nowDrops[i];
        sprite.position.set(d.x, d.y);
        sprite.scale.set(d.size * DROP);
        sprite.alpha = d.alpha;
      });
      // the stone's reflection, upside down and faint, under it on the water
      reflections.show(nowStones.length, (sprite, i) => {
        const s = nowStones[i];
        sprite.texture = frameOf(s.spin);
        sprite.position.set(s.x, s.water);
        sprite.scale.set(s.size * STONE, -s.size * STONE);
        sprite.rotation = -s.tilt;
        sprite.alpha = 0.25;
      });
      stones.show(nowStones.length, (sprite, i) => {
        const s = nowStones[i];
        sprite.texture = frameOf(s.spin);
        sprite.position.set(s.x, s.y);
        sprite.scale.set(s.size * STONE);
        sprite.rotation = s.tilt;
      });
    },
    debug: () => ({ stones: stones.shown(), drops: drops.shown() }),
    dispose() {
      for (const texture of stoneTextures) texture.destroy(true);
      dropTexture.destroy(true);
    },
  };
}
