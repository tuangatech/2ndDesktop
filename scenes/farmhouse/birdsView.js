// What the scene draws for the two birds of rule R23 (scenes/farmhouse/DESIGN.md, DEC-80): two robins or two blue jays, each a body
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
  // Two birds for each kind, made once (the textures are shared): a flight is two of one kind, so they are found by kind and place.
  const birds = new Map(
    KINDS.map((kind) => {
      const parts = birdParts(kind);
      const bodyTexture = rasterize(parts.body, renderer);
      const wingTexture = rasterize(parts.wing, renderer);
      const make = () => {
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
        return { box, far, near };
      };
      return [kind, [make(), make()]];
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
      for (const [, pair] of birds) for (const view of pair) view.box.visible = false;
      for (const [i, b] of flying.entries()) {
        const view = birds.get(b.kind)[i];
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
      kinds: [...birds].flatMap(([k, pair]) => pair.filter((v) => v.box.visible).map(() => k)),
    }),
  };
}
