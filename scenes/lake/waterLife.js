// What happens on the surface of the lake (DESIGN.md 4.3): the rings of the rain and the rings that a fish leaves (the fish itself is a 3D body, `animalView.js`),
// and the glints of the sun or the moon. They lie over the water's own picture (and under the banks); they are not reflected.
// The numbers come from `game/life.js`; this file puts sprites where they say. Nothing here reads the clock.
import { Container, Sprite } from 'pixi.js';
import { hexNumber, mix } from '../../shared/colour.js';
import { rasterize } from '../../shared/picture/raster.js';
import { glintPicture, ringPicture, roadPicture } from './art/weather.js';
import { GLINT_CAP, RING_CAP, glintAt } from './game/life.js';
import { PEBBLE_RINGS } from './game/pebble.js';
import { DESIGN, FAR_SHORE } from './layout.js';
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
  const boldRingTexture = texture(ringPicture(3.2));
  const glintTexture = texture(glintPicture());
  const roadTexture = texture(roadPicture());

  const surface = new Container(); // the rings: the colour of the water's light
  layer.addChild(surface);
  const rings = createPool(surface, () => new Sprite(ringTexture));
  // the road of light under the body: a soft column over the water, under the glints
  const road = new Sprite(roadTexture);
  road.anchor.set(0.5, 0);
  road.blendMode = 'add';
  road.y = FAR_SHORE;
  road.visible = false;
  layer.addChild(road);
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
     * @param {string} frame.tint  the colour of the water's light (the grade)
     * @param {{x: number, amount: number, low: number, colour: number}} frame.glint  where the sun (or moon) is on the screen,
     *   how much it glitters (0 to 1), how low it is (0 to 1, the golden hour: a longer, warmer road) and its colour
     * @param {boolean} frame.reduced
     */
    update({ t, rings: now, tint, glint, reduced }) {
      // the rings of a thrown pebble (`bright`) are lifted out of the night's tint
      const lifted = hexNumber(mix(tint, '#ffffff', 0.55));
      const plain = hexNumber(tint);
      rings.show(Math.min(now.length, RING_CAP + 8 + PEBBLE_RINGS), (sprite, i) => {
        const r = now[i];
        sprite.position.set(r.x, r.y);
        const k = (0.25 + 1.15 * r.age) * r.size;
        sprite.scale.set(k, k * (r.flat ?? 1));
        sprite.texture = r.bright ? boldRingTexture : ringTexture;
        sprite.tint = r.bright ? lifted : plain;
        sprite.alpha = Math.min(1, (1 - r.age) ** 1.5 * (r.bright ? 1 : 0.7));
      });
      const low = glint.low ?? 0;
      // the road: a faint one under a high sun, a warm one under a low sun; it breathes a little (not with reduced motion)
      road.visible = glint.amount > 0.01;
      road.x = glint.x;
      road.tint = glint.colour ?? 0xffffff;
      road.height = DESIGN.height - FAR_SHORE;
      road.alpha =
        glint.amount * (0.16 + 0.6 * low) * (reduced ? 1 : 0.92 + 0.08 * Math.sin(t * 0.7));
      sparkle.show(Math.round(GLINT_CAP * glint.amount * (0.55 + 0.45 * low)), (sprite, i) => {
        const g = glintAt(i, t, glint.x, reduced, low);
        sprite.position.set(g.x, g.y);
        sprite.scale.set(g.width, 1);
        sprite.tint = glint.colour ?? 0xffffff;
        sprite.alpha = Math.min(1, g.alpha * glint.amount);
      });
    },
    debug: () => ({
      rings: rings.shown(),
      glints: sparkle.shown(),
    }),
    dispose() {
      layer.removeChild(road);
      road.destroy();
      for (const t of textures) t.destroy(true);
    },
  };
}
