// A pool of sprites that grows to the most the weather has asked for so far and keeps that many: a dry, calm day makes none of
// the few hundred sprites of rain and snow (DEC-162). The sprites are put where the clock says on every frame, so nothing is
// added up from one frame to the next.
import { Container } from 'pixi.js';

/**
 * @param {Container} parent
 * @param {(i: number) => import('pixi.js').Sprite} make  makes the sprite of number `i` (its texture is the scene's)
 */
export function createPool(parent, make) {
  const box = new Container();
  parent.addChild(box);
  const sprites = [];
  let shown = 0;
  return {
    box,
    /** Shows `count` sprites, each put by `put(sprite, i)`, and hides the ones shown last frame that are not wanted now. */
    show(count, put) {
      while (sprites.length < count) {
        const sprite = make(sprites.length);
        sprite.anchor.set(0.5);
        box.addChild(sprite);
        sprites.push(sprite);
      }
      for (let i = 0; i < count; i++) {
        sprites[i].visible = true;
        put(sprites[i], i);
      }
      for (let i = count; i < shown; i++) sprites[i].visible = false;
      shown = count;
    },
    shown: () => shown,
    made: () => sprites.length,
  };
}
