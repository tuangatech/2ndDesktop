// The shadows of the trees on the bank (`game/shade.js`; the owner, 2026-12-28): one soft dark oval at the foot of every tree of
// the front row, lying away from the sun, short under a high sun and a long streak in the golden hour, none at night or under
// cloud (the light takes them with it). One shared texture; the sprites only move, stretch and fade. Nothing here reads the
// clock: `look(light, ...)` is given the light.
import { Sprite } from 'pixi.js';
import { hexNumber, mix } from '../../shared/colour.js';
import { makePicture } from '../../shared/picture/paint.js';
import { rasterize } from '../../shared/picture/raster.js';
import { shadowAt } from './game/shade.js';

/** The oval's texture: 128 by 32 pixels, a soft edge all round. */
const OVAL = { w: 128, h: 32 };
/** The shadow's colour on grass, and on snow (a cool blue). */
const SHADE = '#1d2a1c';
const SNOW_SHADE = '#47557a';
/** How tall a shadow is on the screen, in units (the bank is seen from the side: a flat band). */
const THICKNESS = 20;
/** The smallest tree that casts one: a sapling's would be a speck. */
const SMALLEST = 70;

/**
 * @param {object} args
 * @param {import('pixi.js').Renderer} args.renderer
 * @param {import('pixi.js').Container} args.layer  the banks' layer: the shadows go over the bank, under its tufts
 * @param {Array<{tree: object, stand: import('pixi.js').Container, base: number}>} args.trees  the trees of `treeView.js`
 */
export function createShadows({ renderer, layer, trees }) {
  const picture = makePicture(
    { x: -OVAL.w / 2, y: -OVAL.h / 2, width: OVAL.w, height: OVAL.h, resolution: 1 },
    [{ t: 'glow', x: 0, y: 0, rx: OVAL.w / 2, ry: OVAL.h / 2, colour: '#ffffff', alpha: 1 }],
  );
  const texture = rasterize(picture, renderer);
  const casters = trees
    .filter((item) => !item.tree.behind)
    .map((item) => {
      const sprite = new Sprite(texture);
      sprite.anchor.set(0.5);
      sprite.visible = false;
      layer.addChildAt(sprite, 1);
      return { item, sprite };
    });
  let last = null;

  const place = (light, middle, snow) => {
    for (const { item, sprite } of casters) {
      const { stand } = item;
      const box = stand.getLocalBounds();
      const width = box.width * Math.abs(stand.scale.x);
      const height = box.height * Math.abs(stand.scale.y);
      const shadow = shadowAt(light.sun, middle, { width, height });
      sprite.visible = width >= SMALLEST && shadow.alpha > 0.01;
      if (!sprite.visible) continue;
      sprite.x = stand.x + shadow.shift;
      sprite.y = stand.y + 13; // a little below the foot, on the grass the bank's lip leaves
      sprite.scale.set((2 * shadow.rx) / OVAL.w, Math.min(THICKNESS, 7 + width * 0.06) / OVAL.h);
      sprite.alpha = shadow.alpha;
      sprite.tint = hexNumber(mix(SHADE, SNOW_SHADE, snow));
    }
  };

  return {
    /**
     * Places every shadow for a light: `sun` in screen units, `middle` the screen's middle, `snow` 0 to 1.
     * @param {{sun: {x: number, y: number, alpha: number}}} light
     */
    look(light, middle, snow) {
      last = { light, middle, snow };
      place(light, middle, snow);
    },
    /** The screen has moved the trees: place the shadows again for the last light. */
    layout() {
      if (last) place(last.light, last.middle, last.snow);
    },
    debug: () =>
      casters.map(({ sprite }) => (sprite.visible ? { x: sprite.x, a: sprite.alpha } : null)),
    dispose() {
      texture.destroy(true);
      for (const { sprite } of casters) sprite.destroy();
    },
  };
}
