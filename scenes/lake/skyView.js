// The sky's weather of the lake (DESIGN.md 4.3): the clouds that drift, the banks of fog and the morning mist, and the flock
// that crosses. The numbers come from the pure rules (`game/life.js`); this file only puts sprites where they say. A cloud,
// a bank of fog and a bird are a few pictures drawn once and used for many sprites. Nothing here reads the clock: `update`
// is given the seconds.
import { Graphics, Sprite } from 'pixi.js';
import { lerp } from '../../shared/math.js';
import { rasterize } from '../../shared/picture/raster.js';
import { birdPicture, cloudPicture, fogPicture } from './art/weather.js';
import { CLOUD_KINDS, cloudsAt } from './game/life.js';
import { createPool } from './pool.js';

/** The banks of fog: where each stands (design y), how tall it is stretched and how much of the weather's amount it shows. */
const FOGS = [
  { y: 400, scale: 1.7, k: 0.9, phase: 0 }, // a cap on the foot of the ranges
  { y: 650, scale: 1.2, k: 0.85, phase: 2.1 }, // over the far forest
  { y: 728, scale: 0.8, k: 0.9, phase: 4.2 }, // low on the water, in front of the far shore
];

/** The shooting star: the tail is this many short strokes, fainter and thinner toward its end; the head is a point of light. */
const METEOR_STROKES = 10;

/**
 * @param {object} args
 * @param {import('pixi.js').Renderer} args.renderer
 * @param {Record<string, import('pixi.js').Container>} args.layers  `clouds`, `mist` and `stars` (the shooting star)
 * @param {import('pixi.js').Container} args.over  a container over the water, where the low fog lies
 */
export function createSkyView({ renderer, layers, over }) {
  const textures = [];
  const texture = (picture) => {
    const t = rasterize(picture, renderer);
    textures.push(t);
    return t;
  };

  // The clouds: nine sprites of two pictures, made when the cover first asks for them.
  const cloudPics = Array.from({ length: CLOUD_KINDS }, (_, k) => cloudPicture(k));
  const cloudTextures = cloudPics.map((p) => texture(p));
  const clouds = Array.from({ length: 9 }, (_, i) => {
    const kind = i % CLOUD_KINDS;
    const sprite = new Sprite(cloudTextures[kind]);
    sprite.anchor.set(0.5);
    sprite.visible = false;
    layers.clouds.addChild(sprite);
    return { sprite, picture: cloudPics[kind] };
  });

  // The flock: up to nine birds in the sky, drawn behind the mountains (in front of the clouds).
  const birdTextures = [0, 1, 2].map((p) => texture(birdPicture(p)));
  const flock = createPool(layers.clouds, (i) => new Sprite(birdTextures[1 + (i % 2)]));

  // The shooting star: one Graphics in the layer of the stars, drawn again while a streak is going on.
  const meteor = new Graphics();
  meteor.visible = false;
  layers.stars.addChild(meteor);
  function drawMeteor(m) {
    meteor.clear();
    for (let i = 0; i < METEOR_STROKES; i++) {
      const a = i / METEOR_STROKES; // 0 at the end of the tail, up to 1 at the head
      const b = (i + 1) / METEOR_STROKES;
      meteor
        .moveTo(lerp(m.tx, m.x, a), lerp(m.ty, m.y, a))
        .lineTo(lerp(m.tx, m.x, b), lerp(m.ty, m.y, b))
        .stroke({
          width: (0.5 + 2.2 * b) * m.size,
          color: i < METEOR_STROKES - 3 ? 0xb9cff5 : 0xeef4ff,
          alpha: m.alpha * b * b,
          cap: 'round',
        });
    }
    meteor.circle(m.x, m.y, 4.5 * m.size).fill({ color: 0xcfe0ff, alpha: 0.22 * m.alpha });
    meteor.circle(m.x, m.y, 1.9 * m.size).fill({ color: 0xffffff, alpha: m.alpha });
  }

  // The fog: one long picture shared by the banks.
  const fogPic = fogPicture();
  const fogTexture = texture(fogPic);
  const fogs = FOGS.map((spec, i) => {
    const sprite = new Sprite(fogTexture);
    sprite.anchor.set(0.5);
    sprite.width = fogPic.width;
    sprite.height = fogPic.height * spec.scale;
    sprite.y = spec.y;
    sprite.visible = false;
    (i === 2 ? over : layers.mist).addChild(sprite);
    return { ...spec, sprite };
  });

  return {
    /**
     * @param {object} frame
     * @param {number} frame.t  seconds on the clock
     * @param {number} frame.width  the screen's width in design units
     * @param {object} frame.weather  `host.world.now().weather`
     * @param {{cap: number, mid: number, low: number}} frame.mist  `mistAt`
     * @param {number} frame.tint  the colour of the clouds and the fog in this light (`hazeTint`)
     * @param {number} frame.dim  how much of the day's light the clouds keep, 0 to 1 (a cloud is dimmer at night)
     * @param {boolean} frame.reduced
     * @param {ReturnType<typeof import('./game/life.js').flockAt>|null} frame.birds
     * @param {ReturnType<typeof import('./game/meteor.js').meteorAt>|null} frame.meteor  the shooting star going on, or null
     */
    update({ t, width, weather, mist, tint, dim, reduced, birds, meteor: streak = null }) {
      layers.clouds.tint = tint;
      layers.mist.tint = tint;
      const now = cloudsAt(weather, t, width, reduced);
      clouds.forEach((c, i) => {
        const at = now[i];
        c.sprite.visible = at.alpha > 0;
        if (!c.sprite.visible) return;
        c.sprite.position.set(at.x, at.y);
        c.sprite.width = c.picture.width * at.scale;
        c.sprite.height = c.picture.height * at.scale;
        c.sprite.alpha = at.alpha * dim;
      });
      const amounts = [mist.cap, mist.mid, mist.low];
      fogs.forEach((f, i) => {
        f.sprite.visible = amounts[i] > 0.02;
        if (!f.sprite.visible) return;
        f.sprite.alpha = Math.min(1, amounts[i] * f.k);
        f.sprite.tint = tint;
        f.sprite.x = width / 2 + (reduced ? 0 : Math.sin(t / 55 + f.phase) * 150);
      });
      meteor.visible = streak !== null && streak.alpha > 0.01;
      if (meteor.visible) drawMeteor(streak);
      flock.show(birds ? birds.length : 0, (sprite, i) => {
        const bird = birds[i];
        sprite.texture = birdTextures[bird.wing < 0.33 ? 0 : bird.wing < 0.66 ? 1 : 2];
        sprite.position.set(bird.x, bird.y);
        sprite.scale.set(bird.size);
      });
    },
    debug: () => ({
      clouds: clouds.filter((c) => c.sprite.visible).length,
      fog: fogs.map((f) => (f.sprite.visible ? +f.sprite.alpha.toFixed(2) : 0)),
      birds: flock.shown(),
      meteor: meteor.visible,
    }),
    dispose() {
      meteor.destroy();
      for (const t of textures) t.destroy(true);
    },
  };
}
