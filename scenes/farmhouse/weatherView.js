// What the scene draws for the sky, the weather and the light (scenes/farmhouse/DESIGN.md section 5, items 1, 2, 10 and 11):
// stars, sun and moon, clouds that drift (and give way to the pointer), banks of fog, rain, snow, leaves and petals, and
// the grade over everything. The numbers come from the pure rules (game/sky.js); this file only puts sprites where they
// say. Every position is a function of the clock (R1): a drop's place comes from its index and the time, so nothing is
// added up from frame to frame and a pause or a jump of the clock makes no difference. Only the clouds' give-way to the
// pointer is eased with the frame time, which is cosmetic and does not touch the clock.
import { Container, Graphics, Sprite } from 'pixi.js';
import { KIND, fallAt } from './game/falling.js';
import { unit } from './game/hash.js';
import { CLOUDS, blend, cloudStrengths, fogAt, gradeAt, lightningDim } from './game/sky.js';
import { DESIGN } from './layout.js';
import {
  LEAF_COLOURS,
  PETAL_COLOURS,
  cloudPicture,
  flakePicture,
  fogPicture,
  leafPicture,
  moonPicture,
  petalPicture,
  rainPicture,
  starsPicture,
  sunPicture,
  vignettePicture,
} from './art/weather.js';
import { hexNumber } from './art/draw.js';
import { rasterize, spriteOf } from './art/raster.js';

const W = DESIGN.width;
const H = DESIGN.height;
/** The most of each falling thing the scene ever has (the caps of `fallingAt`). */
const POOL = { rain: 420, snow: 360, leaves: 36, petals: 50 };

const mod = (v, m) => ((v % m) + m) % m;

/**
 * @param {{renderer: import('pixi.js').Renderer, layers: Record<string, Container>, seed: number}} options
 */
export function createWeatherView({ renderer, layers, seed }) {
  const texture = (picture) => rasterize(picture, renderer);
  /** A sprite centred on its own point (the pictures of art/weather.js are drawn around their centre). */
  const centred = (picture, parent) => {
    const sprite = new Sprite(texture(picture));
    sprite.anchor.set(0.5);
    sprite.width = picture.width;
    sprite.height = picture.height;
    parent.addChild(sprite);
    return sprite;
  };

  // The sky layer: the stars, the sun, the moon and the nine clouds (the sky picture itself is put under them).
  const starsPic = starsPicture();
  const stars = spriteOf(starsPic, texture(starsPic));
  layers.sky.addChild(stars);
  const sun = centred(sunPicture(), layers.sky);
  const moon = centred(moonPicture(), layers.sky);
  const cloudPics = [cloudPicture(0), cloudPicture(1)];
  const cloudTextures = cloudPics.map((p) => texture(p));
  const clouds = Array.from({ length: CLOUDS }, (_, i) => {
    const pic = cloudPics[i % 2];
    const sprite = new Sprite(cloudTextures[i % 2]);
    sprite.anchor.set(0.5);
    const scale = 0.8 + unit(seed, i, 51) * 0.8;
    sprite.width = pic.width * scale;
    sprite.height = pic.height * scale;
    layers.sky.addChild(sprite);
    return {
      sprite,
      push: 0,
      y: 50 + unit(seed, i, 52) * 150,
      start: unit(seed, i, 53),
      speed: 3 + unit(seed, i, 54) * 6,
    };
  });

  // The weather layer: three banks of fog, then the falling things.
  const fogPic = fogPicture();
  const fogTexture = texture(fogPic);
  const fogs = [
    { y: 262, scale: 1.1, k: 1.0 },
    { y: 430, scale: 1.6, k: 0.85 },
    { y: 585, scale: 1.2, k: 0.9 },
  ].map((spec, i) => {
    const sprite = new Sprite(fogTexture);
    sprite.anchor.set(0.5);
    sprite.width = fogPic.width;
    sprite.height = fogPic.height * spec.scale;
    sprite.y = spec.y;
    sprite.visible = false;
    layers.weather.addChild(sprite);
    return { ...spec, sprite, phase: i * 2.1 };
  });
  // A pool per falling thing, in its own container so that the order of drawing stays fogs, rain, snow, leaves, petals
  // (and the birds and the owl the other views put on this layer stay above). A pool grows to the most the weather has
  // asked for so far and keeps that many; a dry, calm day makes none of the 866 sprites (DEC-162).
  const pool = (cap, make) => {
    const parent = new Container();
    layers.weather.addChild(parent);
    return { parent, cap, make, sprites: [], shown: 0 };
  };
  const rainPic = rainPicture();
  const flakePic = flakePicture();
  const rainTexture = texture(rainPic);
  const flakeTexture = texture(flakePic);
  const leafTextures = LEAF_COLOURS.map((c) => texture(leafPicture(c)));
  const petalTextures = PETAL_COLOURS.map((c) => texture(petalPicture(c)));
  const rain = pool(POOL.rain, () => new Sprite(rainTexture));
  const snow = pool(POOL.snow, () => new Sprite(flakeTexture));
  const leaves = pool(POOL.leaves, (i) => new Sprite(leafTextures[i % leafTextures.length]));
  const petals = pool(POOL.petals, (i) => new Sprite(petalTextures[i % petalTextures.length]));

  // The grade layer: the multiplied colour, a haze, the vignette. The lit windows are put over the grade by the scene so
  // that they stay bright at night.
  const multiplyLayer = new Graphics().rect(0, 0, W, H).fill(0xffffff);
  multiplyLayer.blendMode = 'multiply';
  const haze = new Graphics().rect(0, 0, W, H).fill(0xcfd6d4);
  haze.alpha = 0;
  const vignettePic = vignettePicture();
  const vignette = spriteOf(vignettePic, texture(vignettePic));
  layers.grade.addChildAt(multiplyLayer, 0);
  layers.grade.addChildAt(haze, 1);
  layers.grade.addChildAt(vignette, 2);

  /** A falling thing's place at a time: from its index and the clock only (shared/falling.js). */
  function fall(sprite, i, t, kind, wind) {
    const { x, y, slope, u2, u3 } = fallAt(seed, i, kind, t, wind);
    sprite.position.set(x, y);
    if (kind === KIND.rain) {
      sprite.rotation = -Math.atan(slope);
      sprite.scale.set(0.7 + u3 * 0.5);
      sprite.alpha = 0.3 + u2 * 0.3;
    } else if (kind === KIND.snow) {
      sprite.scale.set(0.4 + u3 * 0.7);
      sprite.alpha = 0.6 + u2 * 0.4;
    } else {
      sprite.rotation = t * (0.45 + u3 * 0.5) + i;
      sprite.scale.set(0.8 + u3 * 0.7);
      sprite.alpha = 0.9;
    }
  }
  /** Puts the first `count` of a pool where the clock says, and hides the ones shown last frame that are not wanted now. */
  const place = (pool, wanted, kind, t, wind) => {
    const count = Math.min(wanted, pool.cap);
    const { sprites } = pool;
    while (sprites.length < count) {
      const sprite = pool.make(sprites.length);
      sprite.anchor.set(0.5);
      pool.parent.addChild(sprite);
      sprites.push(sprite);
    }
    for (let i = 0; i < count; i++) {
      sprites[i].visible = true;
      fall(sprites[i], i, t, kind, wind);
    }
    for (let i = count; i < pool.shown; i++) sprites[i].visible = false;
    pool.shown = count;
  };
  const shownOf = (pool) => pool.sprites.filter((s) => s.visible).length;

  return {
    /**
     * @param {object} frame
     * @param {number} frame.ms  the clock
     * @param {number} frame.dt  seconds since the last frame, capped (only the clouds' give-way to the pointer uses it)
     * @param {object} frame.slow  `slowAt()`
     * @param {object} frame.tod  `timeOfDay()`
     * @param {object} frame.falling  `fallingAt()`
     * @param {{x: number, y: number}|null} frame.pointer  in design units
     */
    update({ ms, dt, slow, tod, falling, pointer }) {
      const t = ms / 1000;
      const { weather } = slow;
      const cloud = Math.max(0, Math.min(1, weather.cloud));
      // Stars, sun, moon.
      stars.alpha = tod.night * (1 - cloud) * 0.95;
      stars.visible = stars.alpha > 0.01;
      sun.visible = tod.sun !== null && (1 - cloud * 0.9) * (1 - tod.night) > 0.02;
      if (sun.visible) {
        sun.position.set(250 + tod.sun * (W - 500), 258 - Math.sin(Math.PI * tod.sun) * 205);
        sun.alpha = (1 - cloud * 0.9) * (1 - tod.night);
      }
      moon.visible = tod.moon !== null && tod.night * (1 - cloud * 0.85) > 0.02;
      if (moon.visible) {
        moon.position.set(250 + tod.moon * (W - 500), 258 - Math.sin(Math.PI * tod.moon) * 190);
        moon.alpha = tod.night * (1 - cloud * 0.85);
      }
      // Clouds: they drift with the wind and give way to the pointer.
      const strengths = cloudStrengths(weather);
      const grey = Math.min(
        1,
        weather.precipitation * 0.8 + weather.storminess * 0.4 + cloud * 0.25,
      );
      const tint = hexNumber(blend('#ffffff', '#8f989e', grey));
      const dayLight = 1 - tod.night * 0.85;
      const span = W + 700;
      clouds.forEach((c, i) => {
        const s = strengths[i];
        c.sprite.visible = s > 0.02;
        if (!c.sprite.visible) return;
        // The wind pushes the clouds as an offset (not a speed times the clock: that would move them a screen width a frame
        // whenever the wind changes, shared/falling.js).
        const baseX = mod(c.start * span + c.speed * t + weather.wind * 150, span) - 350;
        let want = 0;
        if (pointer) {
          const dx = baseX - pointer.x;
          const dy = c.y - pointer.y;
          const d = Math.hypot(dx, dy);
          if (d < 280) want = Math.sign(dx || 1) * (1 - d / 280) * 160;
        }
        c.push += (want - c.push) * Math.min(1, dt * 1.5);
        c.sprite.position.set(baseX + c.push, c.y);
        c.sprite.alpha = s * 0.92 * dayLight;
        c.sprite.tint = tint;
      });
      // Fog.
      const fog = fogAt(weather);
      const amounts = [fog.cap, fog.mid, fog.low];
      fogs.forEach((f, i) => {
        f.sprite.visible = amounts[i] > 0.02;
        if (!f.sprite.visible) return;
        f.sprite.alpha = Math.min(1, amounts[i] * f.k * 1.05);
        f.sprite.x = W / 2 + Math.sin(t / 55 + f.phase) * 150;
      });
      // Falling things.
      const wind = weather.wind;
      place(rain, falling.rain, KIND.rain, t, wind);
      place(snow, falling.snow, KIND.snow, t, wind);
      place(leaves, falling.leaves, KIND.leaves, t, wind);
      place(petals, falling.petals, KIND.petals, t, wind);
      // Grade.
      const dim = lightningDim(ms, weather, seed);
      const grade = gradeAt(tod, weather, dim);
      multiplyLayer.tint = hexNumber(grade.multiply);
      haze.alpha = grade.haze;
    },
    /**
     * The textures of the falling things are drawn at the start but a sprite takes one only when the weather first asks for
     * it, so the scene's `destroy({texture: true})` does not reach the ones no sprite holds yet (DEC-162). A texture
     * destroyed twice is harmless.
     */
    destroy() {
      for (const t of [rainTexture, flakeTexture, ...leafTextures, ...petalTextures])
        t.destroy(true);
    },
    debug: () => ({
      clouds: clouds.filter((c) => c.sprite.visible).length,
      fog: fogs.map((f) => (f.sprite.visible ? +f.sprite.alpha.toFixed(2) : 0)),
      rain: shownOf(rain),
      snow: shownOf(snow),
      leaves: shownOf(leaves),
      petals: shownOf(petals),
      made:
        rain.sprites.length + snow.sprites.length + leaves.sprites.length + petals.sprites.length,
      sun: sun.visible,
      moon: moon.visible,
      stars: stars.visible,
      grade: multiplyLayer.tint,
    }),
  };
}
