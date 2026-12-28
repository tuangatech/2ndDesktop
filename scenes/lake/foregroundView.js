// The near reeds (DEC-209): a few big dark clumps of cattails and tall grass in the bottom right corner, in front of everything,
// so the water has a near edge and the picture has three depths (the mountains, the far shore and the bank, and these). One
// sprite each from a few textures drawn once (`art/bank.js`, `frontPicture`); they are held to the right edge, they stand with
// their feet below the bottom edge of the picture, and they take the season's colour of the reeds, much darker than the bank's
// own. They stand over the water only, where no desktop icon is, and a taskbar covers their feet. They are not in the reflection.
// The wind leans them, slowly. Nothing here reads the clock: `sway` is given the time.
import { Sprite } from 'pixi.js';
import { mix } from '../../shared/colour.js';
import { rasterize } from '../../shared/picture/raster.js';
import { bladeTint, frontPicture, frontStems } from './art/bank.js';
import { tuftColour } from './art/palette.js';
import { swayAt } from './game/life.js';
import { DESIGN, place } from './layout.js';

const RESOLUTION = 1.5;
/** How much the near reeds lean in the wind compared with a tree: a clump this big is heavy and slow. */
const SWAY = 1.4;
/** How far below the bottom edge of the design the feet stand. */
const BELOW = 14;
/** How dark they are against the colour of the reeds on the bank (a mix toward a deep green-black). */
const DARK = 0.62;

/**
 * The clumps, from the left: `[x, kind, variant, scale, flipped]`, x in the design (the right edge is 1920). Taller toward the
 * corner, with a lower clump of tall grass between two of cattails.
 */
export const CLUMPS = Object.freeze([
  [1585, 'reed', 6, 0.76, true],
  [1640, 'tall', 2, 0.92, false],
  [1700, 'reed', 5, 0.88, true],
  [1740, 'tall', 2, 1.08, false],
  [1790, 'reed', 1, 1.1, true],
  [1836, 'reed', 3, 1.25, false],
  [1880, 'tall', 4, 1.15, true],
  [1920, 'reed', 2, 1.2, false],
  [1960, 'reed', 4, 1.35, true],
]);

/**
 * @param {object} args
 * @param {import('pixi.js').Renderer} args.renderer
 * @param {import('pixi.js').Container} args.layer  the foreground layer
 */
export function createForeground({ renderer, layer }) {
  const textures = new Map(); // key -> { texture, picture }
  const items = CLUMPS.map(([x, kind, variant, scale, flip]) => {
    const key = `${kind}:${variant}`;
    if (!textures.has(key)) {
      const picture = frontPicture(kind, variant);
      textures.set(key, { texture: rasterize(picture, renderer), picture });
    }
    const { texture, picture } = textures.get(key);
    const sprite = new Sprite(texture);
    sprite.anchor.set(-picture.x / picture.width, -picture.y / picture.height);
    const s = scale / RESOLUTION;
    sprite.scale.set(flip ? -s : s, s);
    sprite.position.y = DESIGN.height + BELOW;
    layer.addChild(sprite);
    return { sprite, x, kind, variant, scale, flip };
  });
  let perches = [];

  return {
    /** Holds every clump to the right edge of a screen `width` units wide. */
    layout(width) {
      for (const item of items) item.sprite.position.x = place('right', item.x, width);
      // the tips of the tallest cattails of every clump, in design units, where a dragonfly perches
      perches = items
        .filter((item) => item.kind === 'reed')
        .flatMap((item) =>
          frontStems(item.kind, item.variant)
            .filter((stem) => stem.head)
            .map((stem) => ({
              side: 'right',
              x: item.sprite.position.x + (item.flip ? -1 : 1) * (stem.x + stem.lean) * item.scale,
              y: DESIGN.height + BELOW - stem.h * item.scale * 0.97,
            })),
        );
    },
    /** The tips of the cattails of the near reeds (`{side, x, y}`), for the dragonfly of the corner to perch on. */
    perches: () => perches,
    /** The season: the reeds' colour, darkened (`grow`, `turn`: 0 to 1, as the bank's tufts). */
    look({ grow, turn }) {
      const tint = bladeTint(mix(tuftColour('reed', { grow, turn }), '#0d140a', DARK));
      for (const item of items) item.sprite.tint = tint;
    },
    /** The wind: every clump leans a little, each in its own phase (nothing at all with reduced motion). */
    sway(t, wind, reduced) {
      items.forEach((item, i) => {
        item.sprite.skew.x = swayAt(t, i + 40, wind, reduced) * SWAY;
      });
    },
    count: () => items.length,
    textures: () => textures.size,
    dispose() {
      for (const { texture } of textures.values()) texture.destroy(true);
      textures.clear();
    },
  };
}
