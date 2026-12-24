// What happens on the surface of the lake (DESIGN.md 4.3): the rings of the rain, the fish that jumps and the rings it leaves,
// and the glints of the sun or the moon. They lie over the water's own picture (and under the banks); they are not reflected.
// The numbers come from `game/life.js`; this file puts sprites where they say. Nothing here reads the clock.
import { Container, Sprite } from 'pixi.js';
import { rasterize } from '../../shared/picture/raster.js';
import { fishPicture, glintPicture, ringPicture } from './art/weather.js';
import { GLINT_CAP, RING_CAP, glintAt } from './game/life.js';
import { createPool } from './pool.js';

/**
 * @param {object} args
 * @param {import('pixi.js').Renderer} args.renderer
 * @param {Container} args.layer  the `water` layer: the rings and the glints go over the water's own picture
 */
export function createWaterLife({ renderer, layer }) {
  const textures = [];
  const texture = (picture) => {
    const t = rasterize(picture, renderer);
    textures.push(t);
    return t;
  };
  const ringTexture = texture(ringPicture());
  const glintTexture = texture(glintPicture());
  const fishTexture = texture(fishPicture());

  const surface = new Container(); // rings and the fish: the colour of the water's light
  layer.addChild(surface);
  const rings = createPool(surface, () => new Sprite(ringTexture));
  const fish = new Sprite(fishTexture);
  fish.anchor.set(0.5);
  fish.visible = false;
  surface.addChild(fish);
  const sparkle = createPool(layer, () => {
    const sprite = new Sprite(glintTexture);
    sprite.blendMode = 'add';
    return sprite;
  });

  return {
    /**
     * @param {object} frame
     * @param {number} frame.t  seconds on the clock
     * @param {object[]} frame.rings  the rings to show (`rainRings`, `fishAt().rings`): `{x, y, age, size}`
     * @param {{x: number, y: number, angle: number, size: number, flip: boolean}|null} frame.fish
     * @param {number} frame.tint  the colour of the water's light (the grade)
     * @param {{x: number, amount: number}} frame.glint  where the sun (or moon) is on the screen and how much it glitters, 0 to 1
     * @param {boolean} frame.reduced
     */
    update({ t, rings: now, fish: jumping, tint, glint, reduced }) {
      surface.tint = tint;
      rings.show(Math.min(now.length, RING_CAP + 8), (sprite, i) => {
        const r = now[i];
        sprite.position.set(r.x, r.y);
        const k = (0.25 + 1.15 * r.age) * r.size;
        sprite.scale.set(k);
        sprite.alpha = (1 - r.age) ** 1.5 * 0.7;
      });
      fish.visible = jumping !== null;
      if (jumping) {
        fish.position.set(jumping.x, jumping.y);
        fish.rotation = jumping.angle;
        fish.scale.set(jumping.size * (jumping.flip ? -1 : 1), jumping.size);
      }
      sparkle.show(Math.round(GLINT_CAP * glint.amount), (sprite, i) => {
        const g = glintAt(i, t, glint.x, reduced);
        sprite.position.set(g.x, g.y);
        sprite.scale.set(g.width, 1);
        sprite.alpha = g.alpha * glint.amount;
      });
    },
    debug: () => ({
      rings: rings.shown(),
      fish: fish.visible,
      glints: sparkle.shown(),
    }),
    dispose() {
      for (const t of textures) t.destroy(true);
    },
  };
}
