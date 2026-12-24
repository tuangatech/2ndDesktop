// The life along the banks (`art/bank.js`): tufts of grass, tall grass, reeds and flowers standing on the front banks, one sprite
// each (about a hundred and fifty, from a few shared textures). The season only tints them and shows the flowers: nothing is
// painted again. Nothing here reads the clock: `look` is given the numbers of the land's year.
import { Sprite } from 'pixi.js';
import { toRgb } from '../../shared/colour.js';
import { rasterize } from '../../shared/picture/raster.js';
import { BLADE, KINDS, clumpsOf, flowerPicture, tuftPicture } from './art/bank.js';
import { bankTopAt } from './art/landscape.js';
import { tuftColour } from './art/palette.js';
import { DESIGN, WATERLINE, place } from './layout.js';

const RESOLUTION = 1.5;
/** Where each bank's reeds begin, from its edge, and how far the bank reaches. */
const BANKS = [
  { side: 'left', seed: 4401, reach: 690, tipFrom: 560 },
  { side: 'right', seed: 4403, reach: 750, tipFrom: 630 },
];

/** The tint that turns the pale blade colour into `colour` (a tint only darkens, so each channel is held to 255). */
const tintFor = (colour) => {
  const base = toRgb(BLADE);
  const [r, g, b] = toRgb(colour).map((v, i) => Math.min(255, Math.round((v * 255) / base[i])));
  return (r << 16) | (g << 8) | b;
};

/**
 * @param {object} args
 * @param {import('pixi.js').Renderer} args.renderer
 * @param {import('pixi.js').Container} args.layer  the banks' layer: the tufts go over the bank's polygon
 * @param {ReturnType<typeof import('./art/landscape.js').landscape>} args.land
 */
export function createBankLife({ renderer, layer, land }) {
  const textures = new Map(); // key -> texture
  const boxes = new Map(); // key -> the picture's box, for the anchor
  const textureOf = (key, make) => {
    if (!textures.has(key)) {
      const picture = make();
      textures.set(key, rasterize(picture, renderer));
      boxes.set(key, picture);
    }
    return { texture: textures.get(key), box: boxes.get(key) };
  };

  const items = [];
  for (const { side, seed, reach, tipFrom } of BANKS) {
    const bank = side === 'left' ? land.left : land.right;
    for (const c of clumpsOf(seed, reach, tipFrom)) {
      const x = side === 'left' ? c.x : DESIGN.width - c.x; // the bank's own distance from its edge, in the design
      const top = bankTopAt(bank, x);
      if (top > WATERLINE - 8) continue; // not in the water
      const drop = Math.min(c.drop, Math.max(0, (WATERLINE - top) * 0.55)); // on the face, never below the bank
      const flower = c.kind === 'flower';
      const key = flower ? `flower:${c.colour}:${c.variant}` : `${c.kind}:${c.variant}`;
      const { texture, box } = textureOf(key, () =>
        flower ? flowerPicture(c.colour, c.variant) : tuftPicture(c.kind, c.variant),
      );
      const sprite = new Sprite(texture);
      sprite.anchor.set(-box.x / box.width, -box.y / box.height);
      const s = c.scale / RESOLUTION; // a flower is drawn small already
      sprite.scale.set(c.flip ? -s : s, s);
      sprite.position.y = top + 2 + drop;
      layer.addChild(sprite);
      items.push({ sprite, side, x, kind: flower ? 'flower' : c.kind, scale: s });
    }
  }

  return {
    /** Puts every tuft where it stands on a screen `width` units wide. */
    layout(width) {
      for (const { sprite, side, x } of items) sprite.position.x = place(side, x, width);
    },
    /** The season: the grass tints, the flowers' bloom (0 to 1). */
    look({ grow, turn, bloom }) {
      for (const kind of Object.keys(KINDS)) {
        const tint = tintFor(tuftColour(kind, { grow, turn }));
        for (const item of items) if (item.kind === kind) item.sprite.tint = tint;
      }
      const flowers = items.filter((i) => i.kind === 'flower');
      for (const { sprite, scale } of flowers) {
        sprite.visible = bloom > 0.03;
        sprite.alpha = Math.min(1, bloom * 2);
        sprite.scale.y = scale * (0.25 + 0.75 * bloom);
      }
    },
    count: () => items.length,
    textures: () => textures.size,
    dispose() {
      for (const texture of textures.values()) texture.destroy(true);
      textures.clear();
    },
  };
}
