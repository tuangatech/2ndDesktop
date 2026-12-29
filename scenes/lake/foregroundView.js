// The near corner (DEC-209, DEC-235): cattails behind a tufted bank with flowers, in the bottom right corner in front of
// everything, so the water has a near edge and the picture has three depths (the mountains, the far shore and the bank, and
// this). The pictures are drawn once (`art/corner.js`); they are held to the right edge, lifted over a taskbar or a Dock, and
// not in the reflection. The season tints the greens and changes the flowers for dry heads and snow. The wind leans the
// cattails, slowly. Nothing here reads the clock: `sway` is given the time.
import { Sprite } from 'pixi.js';
import { rasterize } from '../../shared/picture/raster.js';
import {
  FOOT,
  REED_GROUPS,
  bankPicture,
  cattailPicture,
  cattailTips,
  cornerLook,
  cornerSpots,
  flowersPicture,
  reedLeavesPicture,
  seedsPicture,
  snowPicture,
} from './art/corner.js';
import { swayAt } from './game/life.js';
import { DESIGN } from './layout.js';

/** How much the cattails lean in the wind compared with a tree: clumps this big are heavy and slow. */
const SWAY = 1.4;

/** Where a group of cattails leans from. */
const REED_FOOT = 1850;

/** The parts, back to front: `group` is a group of cattails that leans; `shows` the field of `cornerLook` that fades it. */
const PARTS = [
  ...Array.from({ length: REED_GROUPS }, (_, group) => [
    { make: () => reedLeavesPicture(group), foot: REED_FOOT, group, tint: 'reed' },
    { make: () => cattailPicture(group), foot: REED_FOOT, group },
  ]).flat(),
  { make: bankPicture, foot: DESIGN.width, tint: 'bank' },
  { make: () => flowersPicture(false), foot: DESIGN.width, shows: 'flowers' },
  { make: () => flowersPicture(true), foot: DESIGN.width, shows: 'summer' },
  { make: seedsPicture, foot: DESIGN.width, shows: 'seeds' },
  { make: snowPicture, foot: DESIGN.width, shows: 'snow' },
];

/**
 * @param {object} args
 * @param {import('pixi.js').Renderer} args.renderer
 * @param {import('pixi.js').Container} args.layer  the foreground layer
 */
export function createForeground({ renderer, layer }) {
  const items = PARTS.map((part) => {
    const sprite = new Sprite();
    sprite.visible = false;
    layer.addChild(sprite);
    return { ...part, sprite, texture: null };
  });
  /** A picture is painted when it is first seen: a summer never paints the snow. */
  const painted = (item) => {
    if (item.texture) return;
    const picture = item.make();
    item.texture = rasterize(picture, renderer);
    item.sprite.texture = item.texture;
    item.sprite.anchor.set(
      (item.foot - picture.x) / picture.width,
      (FOOT - picture.y) / picture.height,
    );
    item.sprite.scale.set(picture.width / picture.pixelWidth);
  };
  const tips = cattailTips();
  let perches = [];
  let open = []; // the heads of the flowers that are out, in the design
  let spots = []; // and where they are on this screen
  let dx = 0;
  let up = 0;
  const place = () => {
    spots = open.map(({ x, y }) => ({ side: 'right', x: x + dx, y: y - up, flower: true }));
  };

  return {
    /** Holds the corner to the right edge of a screen `width` units wide, `lift` units up from its bottom (`liftOf`). */
    layout(width, lift = 0) {
      dx = width - DESIGN.width;
      up = lift;
      for (const item of items) item.sprite.position.set(item.foot + dx, FOOT - lift);
      perches = tips.map(({ x, y }) => ({ side: 'right', x: x + dx, y: y - lift }));
      place();
    },
    /** The tips of the cattails (`{side, x, y}`), for the dragonfly of the corner to perch on. */
    perches: () => perches,
    /** The heads of the open flowers, for the butterflies of the corner to land on. */
    spots: () => spots,
    /** The season (`grow`, `turn`, `bloom`, `snow`: 0 to 1). */
    look(season) {
      const look = cornerLook(season);
      for (const item of items) {
        const alpha = item.shows ? look[item.shows] : 1;
        item.sprite.visible = alpha > 0.02;
        item.sprite.alpha = alpha;
        if (item.tint) item.sprite.tint = look[item.tint];
        if (item.sprite.visible) painted(item);
      }
      open = cornerSpots(look);
      place();
    },
    /** The wind: every clump leans a little, each in its own phase (nothing at all with reduced motion). */
    sway(t, wind, reduced) {
      for (const item of items) {
        if (item.group === undefined) continue;
        item.sprite.skew.x = swayAt(t, item.group + 40, wind, reduced) * SWAY;
      }
    },
    textures: () => items.filter((item) => item.texture).length,
    dispose() {
      for (const item of items) {
        item.texture?.destroy(true);
        item.texture = null;
      }
    },
  };
}
