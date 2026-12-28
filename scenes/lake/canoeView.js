// The canoe on the screen (DESIGN.md 4.3, scenes/lake/CAST.md): a picture (`art/canoe.js`) put where `game/canoe.js` says, with its
// reflection hanging under it in rows that slide a little sideways, the wake behind the stern and the rings of the float. It lies in
// the `litter` layer, over the water and under the animals, which the lake's own mirror does not reflect (so the reflection is
// its own). Nothing here reads the clock: the time of the picture comes in.
import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { rasterize } from '../../shared/picture/raster.js';
import {
  CANOE_ANCHOR,
  CANOE_RESOLUTION,
  CANOE_SIZE,
  FLOAT,
  STERN,
  canoePicture,
} from './art/canoe.js';

/** The rows of the reflection: how many, and how tall each is (design units). The reflection fades out over its rows. */
const ROWS = 20;
const ROW = 1.6;

/**
 * @param {object} args
 * @param {import('pixi.js').Renderer} args.renderer
 * @param {Container} args.layer  the `litter` layer
 */
export function createCanoeView({ renderer, layer }) {
  const box = new Container();
  box.visible = false;
  layer.addChild(box);
  /** Made when the first canoe comes: most of the time there is none. */
  let made = null;

  function make() {
    const picture = canoePicture();
    const texture = rasterize(picture, renderer);
    const reflection = new Container();
    const unit = texture.width / CANOE_SIZE.width; // pixels for a design unit
    const above = CANOE_ANCHOR.y * CANOE_SIZE.height; // design units from the top of the picture to the water line
    const rows = [];
    const cuts = []; // the row textures: kept here, since a destroyed sprite no longer has its own
    for (let i = 0; i < ROWS; i++) {
      // the row `i` of the reflection shows the picture from `i * ROW` to `(i + 1) * ROW` units above the water line, upside down
      const top = Math.max(0, (above - (i + 1) * ROW) * unit);
      const frame = new Rectangle(
        0,
        Math.round(top),
        texture.width,
        Math.max(1, Math.round(ROW * unit)),
      );
      const cut = new Texture({ source: texture.source, frame });
      cuts.push(cut);
      const strip = new Sprite(cut);
      strip.anchor.set(0.5, 1);
      strip.scale.set(CANOE_SIZE.width / frame.width, -ROW / frame.height);
      strip.y = i * ROW;
      strip.alpha = 0.62 * (1 - i / ROWS) ** 1.6;
      reflection.addChild(strip);
      rows.push(strip);
    }
    const wake = new Graphics();
    const canoe = new Sprite(texture);
    canoe.anchor.set(CANOE_ANCHOR.x, CANOE_ANCHOR.y);
    canoe.width = CANOE_SIZE.width;
    canoe.height = CANOE_SIZE.height;
    const bobber = new Graphics();
    bobber.circle(0, 0, 0.8).fill(0xe8e2d6);
    bobber.arc(0, -0.2, 0.62, Math.PI, 0).fill(0xc4452f);
    box.addChild(reflection, wake, canoe, bobber);
    made = { texture, reflection, rows, cuts, wake, canoe, bobber, resolution: CANOE_RESOLUTION };
  }

  return {
    /**
     * @param {object} frame
     * @param {ReturnType<typeof import('./game/canoe.js').canoeAt> | null} frame.canoe
     * @param {number} frame.t  seconds, for the slide of the rows
     * @param {number} frame.tint  the light of the day (a number)
     */
    update({ canoe, t, tint }) {
      if (!canoe) {
        box.visible = false;
        return;
      }
      if (!made) make();
      const { reflection, rows, wake, canoe: sprite, bobber } = made;
      box.visible = true;
      box.alpha = canoe.alpha;
      box.position.set(canoe.x, canoe.y);
      box.scale.set(canoe.scale);
      sprite.scale.x = Math.abs(sprite.scale.x) * canoe.facing;
      sprite.rotation = canoe.roll;
      sprite.tint = tint;
      reflection.scale.x = canoe.facing;
      reflection.y = 0.4; // the reflection starts under the hull
      rows.forEach((strip, i) => {
        strip.tint = tint;
        strip.x = (Math.sin(i * 0.9 + t * 1.3) * 0.5 + Math.sin(i * 0.31 + t * 0.7) * 0.35) * 0.9;
      });
      const side = canoe.facing; // -1 left of the middle when mirrored: the stern is on the other side of the bow
      // the wake: three rings spreading and fading behind the stern
      wake.clear();
      for (let k = 0; k < 3; k++) {
        const phase = (t * 0.22 + k / 3) % 1;
        const rx = 4 + 20 * phase;
        wake
          .ellipse(side * (STERN.x + 6 + 14 * phase), 0.7, rx, 0.9 + 1.1 * phase)
          .stroke({ width: 0.35, color: 0xe9f2ec, alpha: 0.4 * (1 - phase) });
      }
      // the rings of the float: one at a time, spreading and fading
      const rx = 1.2 + 7 * canoe.ring;
      wake
        .ellipse(side * FLOAT.x, 0.3, rx, rx * 0.22)
        .stroke({ width: 0.3, color: 0xe9f2ec, alpha: 0.55 * (1 - canoe.ring) });
      wake.tint = tint;
      bobber.position.set(side * FLOAT.x, FLOAT.y);
      bobber.tint = tint;
    },
    /** Frees the textures (the sprites are destroyed with the scene's root). */
    dispose() {
      if (!made) return;
      for (const cut of made.cuts) cut.destroy(false);
      made.texture.destroy(true);
      made = null;
    },
  };
}
