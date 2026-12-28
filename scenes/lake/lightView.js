// What the light of the lake (`game/light.js`) draws: the sky gradient, the stars, the sun and the moon. The sky is a picture
// four units wide stretched over the width, drawn again when its look has moved a step (`skyKey`: a few steps an hour); the
// stars are sprites of one dot, placed again when the width changes and each dimming and brightening a little at its own rate
// (`animate`); the sun and the moon are two sprites each (a glow and a disc) that only move, fade and tint, and the sun has a
// fan of rays that breathe when it is low. Nothing here reads the clock: `apply(light)` and `animate(t)` are given the
// numbers.
import { Container, Graphics, Sprite } from 'pixi.js';
import { hexNumber } from '../../shared/colour.js';
import { makePicture } from '../../shared/picture/paint.js';
import { rasterize, spriteOf } from '../../shared/picture/raster.js';
import {
  horizonGlow,
  moonDisc,
  moonHalo,
  rayPicture,
  starDot,
  starField,
  sunDisc,
  sunHalo,
} from './art/sky.js';
import { rayAt, rayFan, raysStrength, twinkleAt } from './game/sparkle.js';
import { FAR_SHORE, place } from './layout.js';

/** Where the haze of the sky is, as a share of the way down to the far shore (the far range hides all below it). */
const HAZE = 560 / FAR_SHORE;
/** The stars fill the sky down to here (the mountains cover the rest). */
const STARS_TO = 540;
/** A star's colour by its tint number: white, cool, warm. */
const STAR_TINTS = [0xf4f1e4, 0xcfdcff, 0xffe0b0];

/** The sky's gradient as a picture, from the top of the design to the far shore. */
function skyPicture({ top, mid, low, horizon }) {
  return makePicture({ y: 0, width: 4, height: FAR_SHORE, resolution: 1 }, [
    {
      t: 'rect',
      x: 0,
      y: 0,
      w: 4,
      h: FAR_SHORE,
      fill: {
        y0: 0,
        y1: FAR_SHORE,
        stops: [
          [0, top, 1],
          [0.45 * HAZE, mid, 1],
          [0.78 * HAZE, low, 1],
          [HAZE, horizon, 1],
          [1, horizon, 1],
        ],
      },
    },
  ]);
}

/**
 * @param {object} args
 * @param {import('pixi.js').Renderer} args.renderer
 * @param {Record<string, Container>} args.layers  the scene's layers by name (`sky`, `stars`, `sun-moon`)
 * @param {ReturnType<typeof import('./game/light.js').lightAt>} args.light  the first light: the sky is drawn for it at once
 */
export function createLightView({ renderer, layers, light }) {
  const stars = starField();
  const starsBox = new Container();
  const dot = rasterize(starDot(), renderer);
  const starSprites = stars.map((s) => {
    const sprite = new Sprite(dot);
    sprite.anchor.set(0.5);
    sprite.scale.set(s.r / 12); // the dot is 3 units in radius at 4 pixels a unit
    sprite.tint = STAR_TINTS[s.c];
    sprite.alpha = s.a;
    starsBox.addChild(sprite);
    return sprite;
  });
  layers.stars.addChild(starsBox);

  const aboveSky = new Graphics(); // what the screen shows above the design (a portrait window): the top colour
  const picture = skyPicture(light.sky);
  let skyKeyNow = light.key;
  const sky = spriteOf(picture, rasterize(picture, renderer));
  let skyTexture = sky.texture;
  aboveSky.tint = hexNumber(light.sky.top);
  layers.sky.addChild(aboveSky, sky);

  const body = (halo, disc) => {
    const box = new Container();
    const textures = [rasterize(halo, renderer), rasterize(disc, renderer)];
    const sprites = [spriteOf(halo, textures[0]), spriteOf(disc, textures[1])];
    box.addChild(...sprites);
    layers['sun-moon'].addChild(box);
    return { box, sprites, textures };
  };
  // the glow of a low sun along the horizon, under the sun's own glow
  const dawnPicture = horizonGlow();
  const dawnTexture = rasterize(dawnPicture, renderer);
  const dawn = new Container(); // the sprite keeps its own offset from the picture; the box is put at the sun
  dawn.addChild(spriteOf(dawnPicture, dawnTexture));
  layers['sun-moon'].addChild(dawn);
  // the rays of the sun: a fan of long wedges turned and stretched from one picture, added to the sky; they show when it is low
  const rayArt = rayPicture();
  const rayTexture = rasterize(rayArt, renderer);
  const fan = rayFan();
  const rays = new Container();
  const rayBoxes = fan.map((ray) => {
    const box = new Container();
    const sprite = spriteOf(rayArt, rayTexture);
    sprite.blendMode = 'add';
    box.addChild(sprite);
    box.scale.set(ray.width, ray.length / 900);
    rays.addChild(box);
    return box;
  });
  layers['sun-moon'].addChild(rays);
  const sun = body(sunHalo(), sunDisc());
  const moon = body(moonHalo(), moonDisc());

  let width = 1920;
  let top = 0;
  let drawnStars = null;
  let last = light;
  let skyRedraws = 0;

  function drawStars() {
    if (drawnStars && drawnStars.width === width && drawnStars.top === top) return;
    drawnStars = { width, top };
    stars.forEach((s, i) =>
      starSprites[i].position.set(s.u * width, -top + s.v * (STARS_TO + top)),
    );
  }

  function placeBody(b, spec) {
    b.box.visible = spec.alpha > 0.01;
    if (!b.box.visible) return;
    b.box.position.set(place('centre', spec.x, width), spec.y);
    b.box.scale.set(spec.scale);
    b.box.alpha = spec.alpha;
  }

  return {
    /** The screen shows `width` units across and `top` above the design. */
    layout(w, t) {
      width = w;
      top = t;
      sky.width = width;
      aboveSky
        .clear()
        .rect(0, -top - 1, width, top + 1)
        .fill(0xffffff);
      drawStars();
      this.apply(last);
    },
    /** Shows a light (`lightAt`): the sky is drawn again only when its key has changed. */
    apply(light) {
      last = light;
      if (light.key !== skyKeyNow) {
        skyKeyNow = light.key;
        skyRedraws++;
        const next = skyPicture(light.sky);
        const texture = rasterize(next, renderer);
        sky.texture = texture;
        skyTexture.destroy(true);
        skyTexture = texture;
        aboveSky.tint = hexNumber(light.sky.top);
      }
      starsBox.alpha = light.stars;
      starsBox.visible = light.stars > 0.01;
      const strength = raysStrength(light.sun.alpha, light.glow);
      rays.visible = strength > 0.01;
      rays.alpha = strength;
      rays.position.set(place('centre', light.sun.x, width), light.sun.y);
      rays.tint = hexNumber(light.sun.tint);
      dawn.visible = light.glow > 0.02;
      if (dawn.visible) {
        dawn.position.set(place('centre', light.sun.x, width), FAR_SHORE - 380);
        dawn.alpha = light.glow;
      }
      placeBody(sun, light.sun);
      sun.sprites[1].tint = hexNumber(light.sun.tint);
      placeBody(moon, light.moon);
    },
    /** The sky's small motions at second `t`: each star dims and brightens, the rays of the sun turn and breathe. */
    animate(t, reduced = false) {
      if (starsBox.visible) {
        for (let i = 0; i < stars.length; i++) {
          starSprites[i].alpha = stars[i].a * twinkleAt(i, t, stars[i].r > 2, reduced);
        }
      }
      if (rays.visible) {
        fan.forEach((ray, i) => {
          const f = rayAt(ray, t, reduced);
          rayBoxes[i].rotation = f.angle;
          rayBoxes[i].alpha = f.alpha;
        });
      }
    },
    debug: () => ({
      key: skyKeyNow,
      skyRedraws,
      stars: starsBox.visible ? starsBox.alpha : 0,
      rays: rays.visible ? rays.alpha : 0,
      sun: sun.box.visible ? { x: sun.box.x, y: sun.box.y, alpha: sun.box.alpha } : null,
      moon: moon.box.visible ? { x: moon.box.x, y: moon.box.y, alpha: moon.box.alpha } : null,
    }),
    dispose() {
      skyTexture.destroy(true);
      dawnTexture.destroy(true);
      for (const t of [dot, rayTexture]) t.destroy(true);
      for (const b of [sun, moon]) for (const t of b.textures) t.destroy(true);
    },
  };
}
