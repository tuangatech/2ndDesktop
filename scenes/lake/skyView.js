// The sky's weather of the lake (DESIGN.md 4.3): the clouds that drift, the banks of fog and the morning mist, and the flock
// that crosses. The numbers come from the pure rules (`game/life.js`); this file only puts sprites where they say. A cloud,
// a bank of fog and a bird are a few pictures drawn once and used for many sprites. Nothing here reads the clock: `update`
// is given the seconds.
import { Container, Sprite } from 'pixi.js';
import { rasterize } from '../../shared/picture/raster.js';
import {
  birdPicture,
  cloudPicture,
  fogPicture,
  meteorHeadPicture,
  meteorTailPicture,
} from './art/weather.js';
import { CLOUD_KINDS, cloudsAt } from './game/life.js';
import { createPool } from './pool.js';

/** The banks of fog: where each stands (design y), how tall it is stretched and how much of the weather's amount it shows. */
const FOGS = [
  { y: 400, scale: 1.7, k: 0.9, phase: 0 }, // a cap on the foot of the ranges
  { y: 650, scale: 1.2, k: 0.85, phase: 2.1 }, // over the far forest
  { y: 728, scale: 0.8, k: 0.9, phase: 4.2 }, // low on the water, in front of the far shore
];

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

  // The shooting star: two sprites of two pictures drawn once, a tail (a long thin wedge that fades toward its end) turned and
  // stretched from the head to the end of the tail, and a head (a point of light). They stand in the layer of the stars, in a box
  // the water leaves out of the reflection (`apart`).
  const tailPic = meteorTailPicture();
  const meteorBox = new Container();
  meteorBox.visible = false;
  const meteorTail = new Sprite(texture(tailPic));
  meteorTail.anchor.set(0.5, 1); // the head is at the foot of the picture
  const meteorHead = new Sprite(texture(meteorHeadPicture()));
  meteorHead.anchor.set(0.5);
  meteorBox.addChild(meteorTail, meteorHead);
  layers.stars.addChild(meteorBox);
  function putMeteor(m) {
    const length = Math.hypot(m.x - m.tx, m.y - m.ty);
    meteorTail.visible = length > 1;
    meteorTail.position.set(m.x, m.y);
    meteorTail.rotation = Math.atan2(m.tx - m.x, m.y - m.ty); // the picture's up turned to point at the end of the tail
    meteorTail.height = length;
    meteorTail.width = tailPic.width * m.size;
    meteorTail.alpha = m.alpha;
    meteorHead.position.set(m.x, m.y);
    meteorHead.scale.set(m.size);
    meteorHead.alpha = m.alpha;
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
    /** What the water leaves out of the reflection: the shooting star (the sky is mirrored, a streak is not). */
    apart: () => [meteorBox],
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
      meteorBox.visible = streak !== null && streak.alpha > 0.01;
      if (meteorBox.visible) putMeteor(streak);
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
      meteor: meteorBox.visible,
    }),
    dispose() {
      meteorBox.destroy({ children: true });
      for (const t of textures) t.destroy(true);
    },
  };
}
