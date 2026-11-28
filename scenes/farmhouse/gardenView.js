// What the scene draws for the garden of rule R24 (docs/scenes/farmhouse.md, DEC-81): a bed of tulips in front of the
// foundation bushes, left of the porch steps, and three holly bushes with red berries in winter. The numbers come from the pure rule
// (game/garden.js); this file only puts sprites where it says. Everything is a function of the clock (R1).
import { Container, Sprite } from 'pixi.js';
import {
  TULIP_COLOURS,
  hollyBerriesPicture,
  hollyPicture,
  hollySnowPicture,
  tulipFlowerPicture,
  tulipStemPicture,
} from './art/garden.js';
import { rasterize } from './art/raster.js';
import { unit } from './game/hash.js';

/** The tulips: about 30 units tall with the flower (the porch door is 60): the owner asked for smaller ones (DEC-81). */
const SIZE = 1.1;
/** The bed (design units, along the foot of the foundation, left of the porch steps) and how many tulips it holds. */
const BEDS = [{ from: 868, to: 1004, count: 12 }];
/** The holly bushes: where their foot is and how large. */
const HOLLIES = [
  { x: 902, y: 584, size: 1.1 },
  { x: 1150, y: 584, size: 1.2 },
  { x: 1246, y: 583, size: 1 },
];
const STEM_HEIGHT = 28;

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/**
 * @param {{renderer: import('pixi.js').Renderer, layers: Record<string, Container>, seed: number}} options
 */
export function createGardenView({ renderer, layers, seed }) {
  const root = new Container();
  layers.house.addChild(root);

  const bushPicture = hollyPicture();
  const bushTexture = rasterize(bushPicture, renderer);
  const berryPicture = hollyBerriesPicture();
  const berryTexture = rasterize(berryPicture, renderer);
  const capPicture = hollySnowPicture();
  const capTexture = rasterize(capPicture, renderer);
  const part = (picture, texture) => {
    const sprite = new Sprite(texture);
    sprite.position.set(picture.x, picture.y);
    sprite.width = picture.width;
    sprite.height = picture.height;
    return sprite;
  };
  const hollies = HOLLIES.map((spec) => {
    const box = new Container();
    box.position.set(spec.x, spec.y);
    box.scale.set(spec.size);
    const berries = part(berryPicture, berryTexture);
    const cap = part(capPicture, capTexture);
    box.addChild(part(bushPicture, bushTexture), cap, berries);
    root.addChild(box);
    return { berries, cap };
  });

  // The tulips (made after the hollies, so they stand in front of them): one stem picture for all, and a flower picture for each colour; made once, then placed by the date.
  const stemPicture = tulipStemPicture();
  const stemTexture = rasterize(stemPicture, renderer);
  const flowers = TULIP_COLOURS.map((_, colour) => {
    const picture = tulipFlowerPicture(colour);
    return { picture, texture: rasterize(picture, renderer) };
  });
  const tulips = BEDS.flatMap((bed, b) =>
    Array.from({ length: bed.count }, (_, k) => {
      const key = b * 100 + k;
      const spread = (bed.to - bed.from) / (bed.count - 1);
      const x = bed.from + k * spread + (unit(seed, 81, key, 1) - 0.5) * spread * 0.8;
      const y = 588 + unit(seed, 81, key, 2) * 7;
      const colour = Math.floor(unit(seed, 81, key, 3) * flowers.length);
      const scale = SIZE * (0.85 + unit(seed, 81, key, 4) * 0.3);
      const stem = part(stemPicture, stemTexture);
      const flower = part(flowers[colour].picture, flowers[colour].texture);
      const box = new Container();
      box.position.set(x, y);
      box.scale.set(scale);
      const stemBox = new Container(); // grows from the foot (the stem's own scale)
      stemBox.addChild(stem);
      // The flower sits inside a holder, which is what is moved and scaled (a sprite given its size by `part` would lose it).
      const holder = new Container();
      holder.addChild(flower);
      box.addChild(stemBox, holder);
      root.addChild(box);
      // Each flower opens a little before or after its neighbours.
      return { box, stemBox, holder, flower, late: unit(seed, 81, key, 5) * 0.3 };
    }),
  );
  const seen = { shoot: 0, bloom: 0, berries: 0 };
  return {
    /**
     * @param {{garden: {shoot: number, bloom: number, berries: number}, snowCover: number}} frame
     */
    update({ garden, snowCover }) {
      const lying = garden.shoot > 0.01;
      for (const t of tulips) {
        t.box.visible = lying;
        if (!lying) continue;
        t.stemBox.scale.y = Math.max(0.05, garden.shoot);
        const open = clamp01(garden.bloom * 1.3 - t.late);
        t.holder.visible = open > 0.02;
        t.holder.position.set(0, -STEM_HEIGHT * garden.shoot);
        t.holder.scale.set(0.4 + 0.6 * open);
        t.holder.alpha = Math.min(1, open * 4);
      }
      for (const h of hollies) {
        h.berries.visible = garden.berries > 0.02;
        h.berries.alpha = clamp01(garden.berries);
        h.cap.visible = snowCover > 0.05;
        h.cap.alpha = clamp01(snowCover * 1.2);
      }
      seen.shoot = garden.shoot;
      seen.bloom = garden.bloom;
      seen.berries = garden.berries;
    },
    /** What the tests and the debug page can look at. */
    debug: () => ({
      ...seen,
      tulips: tulips.filter((t) => t.box.visible).length,
      open: tulips.filter((t) => t.box.visible && t.holder.visible).length,
      berries: hollies.filter((h) => h.berries.visible).length,
      // How wide the widest open flower is on the stage (design units): a flower that has lost its scale shows here.
      flowerWidth: Math.max(
        0,
        ...tulips
          .filter((t) => t.box.visible && t.holder.visible)
          .map((t) => t.flower.width * t.holder.scale.x * t.box.scale.x),
      ),
    }),
  };
}
