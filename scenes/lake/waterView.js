// The lake's water (DESIGN.md section 7, plan v0.4 step 1c): the land is drawn upside down into a texture half the size of
// the screen, cut into rows of `ROW` units that slide a little (`game/water.js`), and a gradient of deeper water over them
// fades the reflection toward the viewer. The reflection is made from the land layers themselves, so no picture of the whole
// land exists: the layers are drawn into the texture with a mirrored transform, about once a second (the light moves slowly).
import { Container, Graphics, Matrix, Rectangle, RenderTexture, Sprite, Texture } from 'pixi.js';
import { hexNumber } from '../../shared/colour.js';
import { makePicture } from '../../shared/picture/paint.js';
import { rasterize, spriteOf } from '../../shared/picture/raster.js';
import {
  AMPLITUDE,
  MARGIN,
  ROW,
  REFLECT_EVERY,
  rowCount,
  rowShift,
  streaksOf,
} from './game/water.js';
import { DESIGN, FAR_SHORE, WATERLINE, bankPlace } from './layout.js';

/** How strong the reflection is (the rest is the water's own colour). */
const REFLECTION = 0.9;
/** A reflection is darker and a little bluer than the land itself (the water takes some of the light): a multiply on it. */
const REFLECTION_TINT = 0xd0dbe0;
/** How much smaller than the screen the reflection is drawn: a third, so it is softer than the land it shows. */
const REFLECTION_SCALE = 3;
/** Where the near banks end toward the water, in the design (their tips): the dark line under them runs from the edge to here. */
const LEFT_TIP = 700;
const RIGHT_TIP = 1160;

/**
 * @param {object} args
 * @param {import('pixi.js').Renderer} args.renderer
 * @param {Container[]} args.far  the layers of the far shore and beyond: mirrored about the far shore (`FAR_SHORE`)
 * @param {Container[]} args.near  the layers of the banks and the trees: mirrored about the water line (`WATERLINE`); the
 *   layers in neither list (the water itself, the falling things) are left out
 * @param {Container} args.layer  where the water goes
 * @param {{waterFar: string, waterDeep: string}} args.colours
 * @param {() => import('pixi.js').Container[]} [args.apart]  what stands over the sky and is not mirrored (the shooting star)
 * @param {() => import('pixi.js').Container[]} [args.low]  the low things of the near layers (grass, flowers) that stand
 *   too low to show in the water: they are left out of the reflection (only what rises high is mirrored)
 */
export function createWater({
  renderer,
  far,
  near,
  layer,
  colours,
  low = () => [],
  apart = () => [],
}) {
  const base = new Graphics();
  const strips = new Container();
  strips.alpha = REFLECTION;
  strips.tint = REFLECTION_TINT;
  const overlay = spriteOf(...overlayOf(colours, renderer));
  // The surface over the reflection: faint wind streaks, the bright line where the far shore meets the water and the dark wet
  // line under the near banks.
  const streaks = new Graphics();
  const edges = new Graphics();
  const lines = streaksOf(20261225, FAR_SHORE, DESIGN.height);
  layer.addChild(base, strips, overlay, streaks, edges);

  let built = null; // what the reflection was built for: { width, k }
  let target = null; // the reflection's render texture
  let rows = [];
  let textures = [];
  let reflections = 0;
  let since = 0;

  const free = () => {
    for (const s of rows) s.destroy({ children: false });
    for (const t of textures) t.destroy(false);
    rows = [];
    textures = [];
    target?.destroy(true);
    target = null;
  };

  /**
   * Builds the reflection and its rows for a screen `width` units wide at `scale` pixels a unit; does nothing when it already
   * has them. Returns true when it built them (the caller then draws the reflection).
   */
  function layout({ width, scale }) {
    const k = (scale * renderer.resolution) / REFLECTION_SCALE; // reflection pixels a unit: a third of the screen's
    if (built && built.width === width && built.k === k) return false;
    free();
    built = { width, k };
    base
      .clear()
      .rect(0, FAR_SHORE, width, DESIGN.height - FAR_SHORE)
      .fill(hexNumber(colours.waterFar));
    overlay.width = width;
    streaks.clear();
    for (const s of lines) {
      const x = s.x * width;
      streaks
        .ellipse(x, s.y, s.length / 2, s.thickness / 2)
        .fill({ color: hexNumber(colours.skyLow), alpha: s.alpha });
    }
    const left = bankPlace('left', LEFT_TIP, width);
    const right = bankPlace('right', RIGHT_TIP, width);
    edges
      .clear()
      .rect(0, FAR_SHORE - 0.4, width, 1.3)
      .fill({ color: hexNumber(colours.skyHorizon), alpha: 0.55 })
      .rect(0, WATERLINE, left, 2.5)
      .fill({ color: 0x1c2a26, alpha: 0.35 })
      .rect(right, WATERLINE, width - right, 2.5)
      .fill({ color: 0x1c2a26, alpha: 0.35 });
    // the shadow of a bank on the water: two fainter, deeper bands under the wet line
    for (const [from, to] of [
      [0, left],
      [right, width],
    ]) {
      edges
        .rect(from, WATERLINE + 2.5, to - from, 4.5)
        .fill({ color: 0x1c2a26, alpha: 0.16 })
        .rect(from, WATERLINE + 7, to - from, 8)
        .fill({ color: 0x1c2a26, alpha: 0.07 });
    }

    const deep = DESIGN.height - FAR_SHORE; // the reflection reaches from the far shore to the bottom
    const rowUnits = Math.max(ROW, Math.ceil(1 / k)); // never a row thinner than a pixel of the reflection
    const count = rowCount(deep, rowUnits);
    target = RenderTexture.create({
      width: Math.ceil((width + 2 * MARGIN) * k),
      height: Math.ceil(deep * k) + 1,
      resolution: 1,
    });
    const edge = (i) => Math.min(Math.round(i * rowUnits * k), target.height - 1);
    for (let i = 0; i < count; i++) {
      const y0 = edge(i);
      const y1 = i === count - 1 ? target.height - 1 : edge(i + 1);
      if (y1 <= y0) continue;
      const texture = new Texture({
        source: target.source,
        frame: new Rectangle(0, y0, target.width, y1 - y0),
      });
      const row = new Sprite(texture);
      row.scale.set(1 / k);
      row.y = FAR_SHORE + y0 / k;
      row.row = i;
      textures.push(texture);
      rows.push(row);
      strips.addChild(row);
    }
    rows.count = count;
    return true;
  }

  // The land, upside down. A thing is mirrored about the line where it stands: the far land about the far shore, the banks and
  // the trees about the water line, so each reflection starts at its own foot. The texture starts at the far shore: a design
  // point (x, y) mirrored about `axis` goes to ((x + MARGIN) k, (2 axis - y - FAR_SHORE) k).
  const mirror = new Matrix();
  function pass(layers, axis, clear) {
    mirror.set(built.k, 0, 0, -built.k, MARGIN * built.k, (2 * axis - FAR_SHORE) * built.k);
    layers.forEach((layer, i) => {
      renderer.render({ container: layer, target, transform: mirror, clear: clear && i === 0 });
    });
  }
  function reflect() {
    if (!built) return;
    since = 0;
    reflections++;
    const left = apart().filter((item) => item.visible);
    for (const item of left) item.visible = false;
    pass(far, FAR_SHORE, true);
    const hidden = low().filter((item) => item.visible);
    for (const item of hidden) item.visible = false;
    pass(near, WATERLINE, false);
    for (const item of hidden) item.visible = true;
    for (const item of left) item.visible = true;
  }

  return {
    layout,
    reflect,
    /** The grade of the light over the water's own colour (the reflection is graded in the layers it is drawn from). */
    tint(hex) {
      base.tint = overlay.tint = streaks.tint = edges.tint = hexNumber(hex);
    },
    /** `t`: seconds on the clock; `amp` how far the rows slide and `rate` how fast (the wind's, `rippleOf`). */
    shift(t, amp = AMPLITUDE, rate = 1) {
      for (const row of rows) row.x = -MARGIN + rowShift(row.row, rows.count, t * rate, amp);
      // the streaks drift slowly with the wind and show more when it blows
      streaks.x = Math.sin(t * 0.021 * rate) * 24;
      streaks.alpha = Math.min(1, 0.55 + 0.45 * (amp / AMPLITUDE));
    },
    /** Counts `dt` seconds; true when the reflection is due to be drawn again. */
    due(dt) {
      since += dt;
      return since >= REFLECT_EVERY;
    },
    debug: () => ({
      rows: rows.length,
      reflections,
      size: target ? [target.width, target.height] : null,
      offsets: rows.map((r) => r.x),
    }),
    dispose() {
      free();
      layer.removeChild(base, strips, overlay, streaks, edges);
      streaks.destroy();
      edges.destroy();
      base.destroy();
      strips.destroy();
      overlay.destroy({ texture: true, textureSource: true });
    },
  };
}

/** The deeper water over the reflection: clear at the far shore, a third of the way to opaque at the bottom. */
function overlayOf(colours, renderer) {
  const height = DESIGN.height - FAR_SHORE;
  const picture = makePicture({ y: FAR_SHORE, width: 4, height, resolution: 1 }, [
    {
      t: 'rect',
      x: 0,
      y: FAR_SHORE,
      w: 4,
      h: height,
      fill: {
        y0: FAR_SHORE,
        y1: DESIGN.height,
        stops: [
          [0, colours.waterDeep, 0.04],
          [0.1, colours.waterDeep, 0.26],
          [0.45, colours.waterDeep, 0.46],
          [1, colours.waterDeep, 0.56],
        ],
      },
    },
  ]);
  return [picture, rasterize(picture, renderer)];
}
