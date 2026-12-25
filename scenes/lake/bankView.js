// The life along the banks (`art/bank.js`): tufts of grass, tall grass, reeds and flowers standing on the front banks, one sprite
// each (about a hundred and fifty, from a few shared textures). The season only tints them and shows the flowers: nothing is
// painted again. Nothing here reads the clock: `look` is given the numbers of the land's year.
import { Sprite } from 'pixi.js';
import { toRgb } from '../../shared/colour.js';
import { rasterize } from '../../shared/picture/raster.js';
import { BLADE, KINDS, clumpsOf, flowerPicture, tuftPicture } from './art/bank.js';
import { bankTopAt } from './art/landscape.js';
import { tuftColour } from './art/palette.js';
import { swayAt } from './game/life.js';
import { DESIGN, WATERLINE, bankPlace, bankScale } from './layout.js';

const RESOLUTION = 1.5;
/** How much more each kind of tuft leans in the wind than a tree does (a shear: the thin, tall ones lean most). */
const SWAY = { sprig: 1.6, grass: 2, tall: 2.6, reed: 3, flower: 1.6 };
/** The kinds of tuft that stand low (not mirrored in the water). */
const LOW = new Set(['sprig', 'grass', 'flower']);
/** The grass and flowers stand a little smaller beside the smaller trees. */
const TUFT_SIZE = 0.85;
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
  let perches = []; // the tops of the reeds
  let spots = []; // the tops of the flowers that are open and of the tall grass, where a butterfly lands
  let k = 1; // how much the banks are shrunk on this screen (`bankScale`)
  /** A tuft's size: its own, times the banks' (flowers also rise with the bloom). */
  const apply = ({ sprite, scale, flip, rise }) =>
    sprite.scale.set((flip ? -scale : scale) * k, scale * k * rise);
  for (const { side, seed, reach, tipFrom } of BANKS) {
    const bank = side === 'left' ? land.left : land.right;
    for (const c of clumpsOf(seed, reach, tipFrom)) {
      const x = side === 'left' ? c.x : DESIGN.width - c.x; // the bank's own distance from its edge, in the design
      const wet = c.wet === true; // a reed in the shallows: its foot is in the water, below the water line
      const top = wet ? WATERLINE : bankTopAt(bank, x);
      if (!wet && top > WATERLINE - 8) continue; // not in the water
      const drop = wet ? c.drop : Math.min(c.drop, Math.max(0, (WATERLINE - top) * 0.55)); // on the face, never below the bank
      const flower = c.kind === 'flower';
      const key = flower ? `flower:${c.colour}:${c.variant}` : `${c.kind}:${c.variant}`;
      const { texture, box } = textureOf(key, () =>
        flower ? flowerPicture(c.colour, c.variant) : tuftPicture(c.kind, c.variant),
      );
      const sprite = new Sprite(texture);
      sprite.anchor.set(-box.x / box.width, -box.y / box.height);
      const s = c.scale / RESOLUTION; // a flower is drawn small already
      sprite.scale.set(c.flip ? -s : s, s);
      sprite.position.y = wet ? top + drop : top + 2 + drop;
      layer.addChild(sprite);
      items.push({
        sprite,
        side,
        x,
        kind: flower ? 'flower' : c.kind,
        scale: s,
        flip: c.flip,
        rise: 1,
      });
    }
  }

  /** Where the dragonflies and the butterflies can stand: just under the top of a reed, a flower or a tuft of tall grass. */
  function refresh() {
    const top = ({ sprite, side }, flower = false) => ({
      side,
      x: sprite.position.x,
      y: sprite.position.y - sprite.height * (flower ? 0.88 : 0.92),
      flower,
    });
    perches = items.filter((item) => item.kind === 'reed').map((item) => top(item));
    spots = items
      .filter(
        (item) =>
          (item.kind === 'flower' && item.sprite.visible && item.sprite.alpha > 0.6) ||
          item.kind === 'tall',
      )
      .map((item) => top(item, item.kind === 'flower'));
  }

  return {
    /** Puts every tuft where it stands on a screen `width` units wide. */
    layout(width) {
      k = bankScale(width) * TUFT_SIZE;
      for (const item of items) {
        item.sprite.position.x = bankPlace(item.side, item.x, width);
        apply(item);
      }
      refresh();
    },
    /** The tops of the reeds on the screen (design units), for the dragonflies to perch on. */
    perches: () => perches,
    /** The tops of the open flowers (`flower`) and of the tall grass, for the butterflies to land on. */
    spots: () => spots,
    /** The season: the grass tints, the flowers' bloom (0 to 1). */
    look({ grow, turn, bloom, snow = 0 }) {
      for (const kind of Object.keys(KINDS)) {
        const tint = tintFor(tuftColour(kind, { grow, turn }));
        for (const item of items) if (item.kind === kind) item.sprite.tint = tint;
      }
      // snow covers the low grass; the tall grass and the reeds stand out of it
      for (const item of items)
        if (item.kind === 'sprig' || item.kind === 'grass') item.sprite.alpha = 1 - snow * 0.92;
      for (const item of items) {
        if (item.kind !== 'flower') continue;
        item.sprite.visible = bloom > 0.03;
        item.sprite.alpha = Math.min(1, bloom * 2);
        item.rise = 0.25 + 0.75 * bloom;
        apply(item);
      }
      refresh();
    },
    /** The wind: every tuft leans a little, each in its own phase (nothing at all with reduced motion). */
    sway(t, wind, reduced) {
      items.forEach((item, i) => {
        item.sprite.skew.x = swayAt(t, i, wind, reduced) * SWAY[item.kind];
      });
    },
    /** The tufts that stand too low to be seen in the water: the small grass and the flowers (the tall grass and reeds are not). */
    low: () => items.filter((item) => LOW.has(item.kind)).map((item) => item.sprite),
    count: () => items.length,
    textures: () => textures.size,
    dispose() {
      for (const texture of textures.values()) texture.destroy(true);
      textures.clear();
    },
  };
}
