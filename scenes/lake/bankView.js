// The life along the banks (`art/bank.js`): tufts of grass, tall grass, reeds and flowers standing on the front banks, one sprite
// each (about a hundred and fifty, from a few shared textures). The season only tints them and shows the flowers: nothing is
// painted again. Nothing here reads the clock: `look` is given the numbers of the land's year.
import { Sprite } from 'pixi.js';
import { rasterize } from '../../shared/picture/raster.js';
import {
  KINDS,
  bladeTint,
  clumpsOf,
  flowerPicture,
  reedHeadPicture,
  reedTip,
  tuftPicture,
} from './art/bank.js';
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
/** Where the bank's reeds begin, from its edge, and how far the bank reaches (the lake has one bank, DEC-201). */
const BANKS = [{ side: 'right', seed: 4403, reach: 750, tipFrom: 630 }];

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
  const apply = ({ sprite, head, scale, flip, rise }) => {
    sprite.scale.set((flip ? -scale : scale) * k, scale * k * rise);
    head?.scale.set(sprite.scale.x, sprite.scale.y);
  };
  for (const { side, seed, reach, tipFrom } of BANKS) {
    const bank = land.right;
    for (const c of clumpsOf(seed, reach, tipFrom)) {
      const x = DESIGN.width - c.x; // the bank's own distance from its edge, in the design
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
      let head;
      if (c.kind === 'reed') {
        const top = textureOf(`head:${c.variant}`, () => reedHeadPicture(c.variant));
        head = new Sprite(top.texture);
        head.anchor.set(-top.box.x / top.box.width, -top.box.y / top.box.height);
        head.scale.set(sprite.scale.x, sprite.scale.y);
        head.position.y = sprite.position.y;
        layer.addChild(head);
      }
      items.push({
        sprite,
        head,
        variant: c.variant,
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
    // on a reed they stand on the tip of the tallest head (the texture is RESOLUTION times the picture's units)
    perches = items
      .filter((item) => item.kind === 'reed')
      .map(({ sprite, side, variant }) => {
        const tip = reedTip(variant);
        return {
          side,
          x: sprite.position.x + tip.x * sprite.scale.x * RESOLUTION,
          y: sprite.position.y + tip.y * sprite.scale.y * RESOLUTION,
          flower: false,
        };
      });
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
        if (item.head) item.head.position.x = item.sprite.position.x;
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
        const tint = bladeTint(tuftColour(kind, { grow, turn }));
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
        if (item.head) item.head.skew.x = item.sprite.skew.x;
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
