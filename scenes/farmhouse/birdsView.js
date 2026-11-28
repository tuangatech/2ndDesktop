// What the scene draws for the two birds of rule R23 (docs/scenes/farmhouse.md, DEC-80): a robin and a blue jay, each a body
// and two wings (the far one darker) that turn about the shoulder. The numbers come from the pure rule (game/birds.js); this
// file only puts sprites where it says. Everything is a function of the clock (R1).
import { Container, Sprite } from 'pixi.js';
import { birdParts } from './art/birds.js';
import { rasterize } from './art/raster.js';
import { KINDS, birdsAt } from './game/birds.js';

/** A little larger than drawn: a bird this small is hard to find on a big screen. */
const SIZE = 1.25;

/** The wing's turn about the shoulder: from up and back (-0.5) to down and back (-2.0). */
const WING_MID = -1.25;
const WING_SWING = 0.75;

/**
 * @param {{renderer: import('pixi.js').Renderer, layers: Record<string, Container>}} options
 */
export function createBirdsView({ renderer, layers }) {
  const part = (picture, texture) => {
    const sprite = new Sprite(texture);
    sprite.position.set(picture.x, picture.y);
    sprite.width = picture.width;
    sprite.height = picture.height;
    return sprite;
  };
  const root = new Container();
  root.visible = false;
  layers.weather.addChild(root);
  // One bird for each kind, made once; which one is in front changes from flight to flight, so a bird is found by its kind.
  const birds = new Map(
    KINDS.map((kind) => {
      const parts = birdParts(kind);
      const bodyTexture = rasterize(parts.body, renderer);
      const wingTexture = rasterize(parts.wing, renderer);
      const box = new Container();
      const far = new Container();
      far.position.set(parts.shoulder[0] - 1.5, parts.shoulder[1] - 0.5);
      far.addChild(part(parts.wing, wingTexture));
      far.tint = 0x9aa0b0;
      const near = new Container();
      near.position.set(parts.shoulder[0], parts.shoulder[1]);
      near.addChild(part(parts.wing, wingTexture));
      box.addChild(far, part(parts.body, bodyTexture), near);
      box.visible = false;
      root.addChild(box);
      return [kind, { box, far, near }];
    }),
  );
  const seen = { amount: 0, shown: 0 };
  return {
    /**
     * @param {object} frame
     * @param {number} frame.ms
     * @param {number} frame.seed
     * @param {number} frame.nightness
     * @param {object} frame.weather  `slow.weather`
     */
    update({ ms, seed, nightness, weather }) {
      const { amount, birds: flying } = birdsAt(ms, { seed, nightness, weather });
      root.visible = amount > 0.01 && flying.length > 0;
      root.alpha = amount;
      for (const [, view] of birds) view.box.visible = false;
      for (const b of flying) {
        const view = birds.get(b.kind);
        view.box.visible = true;
        view.box.position.set(b.x, b.y);
        view.box.scale.set(b.facing * SIZE, SIZE);
        view.box.rotation = b.tilt;
        view.near.rotation = WING_MID - WING_SWING * b.wing;
        view.far.rotation = WING_MID - WING_SWING * 0.85 * b.wing + 0.15; // the far wing a little behind the near one
      }
      seen.amount = amount;
      seen.shown = flying.length;
    },
    /** What the tests and the debug page can look at. */
    debug: () => ({
      amount: seen.amount,
      shown: seen.shown,
      kinds: [...birds].filter(([, v]) => v.box.visible).map(([k]) => k),
    }),
  };
}
