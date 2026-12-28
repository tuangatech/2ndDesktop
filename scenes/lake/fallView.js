// What falls on the lake and what glows over its banks (DESIGN.md 4.3): rain, snow, the petals of the dogwoods, the autumn
// leaves, and the fireflies of the summer nights. The counts come from the weather and the season, the places from the clock
// (`game/life.js`, `shared/falling.js`): a drop's place is a function of its number and the clock, so nothing is added up from
// frame to frame. The pools grow only as far as the weather asks. Nothing here reads the clock.
import { Container, Sprite } from 'pixi.js';
import { rasterize } from '../../shared/picture/raster.js';
import {
  FALLING_LEAVES,
  LEAF_COLOURS,
  PETAL_COLOURS,
  fireflyPicture,
  flakePicture,
  leafPicture,
  petalPicture,
  rainPicture,
} from './art/weather.js';
import {
  FIREFLIES,
  KIND,
  POOL,
  fireflyAt,
  skyFallAt,
  treeFallAt,
  treeLeavesAt,
} from './game/life.js';
import { createPool } from './pool.js';

/**
 * @param {object} args
 * @param {import('pixi.js').Renderer} args.renderer
 * @param {Container} args.layer  the `falling` layer
 */
export function createFallView({ renderer, layer }) {
  const textures = [];
  const texture = (picture) => {
    const t = rasterize(picture, renderer);
    textures.push(t);
    return t;
  };
  const rainTexture = texture(rainPicture());
  const flakeTexture = texture(flakePicture());
  // every shape in every colour: 3 and 4 have no common factor, so twelve in a row are all different
  const leafTextures = Array.from({ length: FALLING_LEAVES.length * LEAF_COLOURS.length }, (_, k) =>
    texture(
      leafPicture(LEAF_COLOURS[k % LEAF_COLOURS.length], FALLING_LEAVES[k % FALLING_LEAVES.length]),
    ),
  );
  const petalTextures = PETAL_COLOURS.map((c) => texture(petalPicture(c)));
  const glowTexture = texture(fireflyPicture());

  // The falling things take the colour of the light (the scene tints this container); the fireflies keep their own glow.
  const weather = new Container();
  layer.addChild(weather);
  const rain = createPool(weather, () => new Sprite(rainTexture));
  const snow = createPool(weather, () => new Sprite(flakeTexture));
  // a sprite shows whichever leaf is its turn in the air, so it takes that leaf's picture each frame
  const leaves = createPool(weather, () => new Sprite(leafTextures[0]));
  const petals = createPool(weather, () => new Sprite(petalTextures[0]));
  const flies = createPool(layer, () => {
    const sprite = new Sprite(glowTexture);
    sprite.blendMode = 'add';
    return sprite;
  });

  return {
    /**
     * @param {object} frame
     * @param {number} frame.t  seconds on the clock
     * @param {number} frame.width  the screen's width in design units
     * @param {number} frame.top  the units the screen shows above the design
     * @param {number} frame.wind  0 to 1
     * @param {{rain: number, snow: number, leaves: number, petals: number}} frame.counts  `fallingOf`
     * @param {number} frame.tint  the colour of the light (`hazeTint`)
     * @param {number} frame.flies  0 to 1 of the fireflies (`firefliesAt`)
     * @param {boolean} frame.reduced
     */
    update({ t, width, top, wind, counts, tint, flies: glowing, reduced }) {
      weather.tint = tint;
      rain.show(Math.min(counts.rain, POOL.rain), (sprite, i) => {
        const p = skyFallAt(KIND.rain, i, t, wind, width, top);
        sprite.position.set(p.x, p.y);
        sprite.rotation = -Math.atan(p.slope);
        sprite.scale.set(0.7 + p.u3 * 0.5);
        sprite.alpha = 0.4 + p.u2 * 0.35;
      });
      snow.show(Math.min(counts.snow, POOL.snow), (sprite, i) => {
        const p = skyFallAt(KIND.snow, i, t, wind, width, top);
        sprite.position.set(p.x, p.y);
        sprite.scale.set(0.4 + p.u3 * 0.7);
        sprite.alpha = 0.6 + p.u2 * 0.4;
      });
      for (const [pool, pictures, count, kind, most, grow] of [
        [leaves, leafTextures, counts.leaves, KIND.leaves, POOL.leaves, 0.8],
        [petals, petalTextures, counts.petals, KIND.petals, POOL.petals, 0.7],
      ]) {
        const air = treeLeavesAt(kind, count, t, wind);
        pool.show(Math.min(air.length, most), (sprite, i) => {
          const { id, age } = air[i];
          const p = treeFallAt(kind, id, age, wind, width);
          // `u2` is free here (a fall that happens once does not use it), so it picks the shape and colour
          sprite.texture = pictures[Math.floor(p.u2 * pictures.length)];
          sprite.position.set(p.x, p.y);
          sprite.rotation = age * (0.45 + p.u3 * 0.5) + id;
          sprite.scale.set(grow + p.u3 * 0.7);
          sprite.alpha = 0.9 * p.alpha;
        });
      }
      flies.show(Math.round(FIREFLIES * glowing), (sprite, i) => {
        const p = fireflyAt(i, t, width, reduced);
        sprite.position.set(p.x, p.y);
        sprite.alpha = p.alpha;
      });
    },
    debug: () => ({
      rain: rain.shown(),
      snow: snow.shown(),
      leaves: leaves.shown(),
      petals: petals.shown(),
      flies: flies.shown(),
      made: rain.made() + snow.made() + leaves.made() + petals.made() + flies.made(),
    }),
    /** The textures of the falling things are drawn at the start but a sprite takes one only when the weather first asks for it (DEC-162): freed here. */
    dispose() {
      for (const t of textures) t.destroy(true);
    },
  };
}
