// The animals of the shore on the screen (DESIGN.md 4.3, step 4a): the heron, the deer and the ducks. The numbers come from
// `game/animals.js` (where each stands, how big, in which pose, how visible); this file puts sprites there, each with a pale
// reflection hanging under its feet when it is at the water. They lie over the banks and the water (the `litter` layer) and are
// not reflected by the lake's own mirror, so the small copy under each stands for it. Nothing here reads the clock.
import { Container, Sprite } from 'pixi.js';
import { rasterize } from '../../shared/picture/raster.js';
import { clamp01 } from '../../shared/math.js';
import { deerPicture, duckPicture, heronPicture } from './art/animals.js';
import { WATERLINE } from './layout.js';

const HERON_POSES = ['stand', 'dip', 'fly0', 'fly1', 'fly2'];
const DEER_POSES = ['stand', 'drink', 'walk0', 'walk1'];
const DUCK_KINDS = ['drake', 'hen', 'duckling'];
/** How strong the copy under an animal's feet is, against the animal itself. */
const MIRROR = 0.3;

/**
 * @param {object} args
 * @param {import('pixi.js').Renderer} args.renderer
 * @param {Container} args.layer  the layer the animals stand in (`litter`)
 */
export function createAnimalView({ renderer, layer }) {
  const textures = [];
  const texture = (picture) => {
    const t = rasterize(picture, renderer);
    textures.push(t);
    return t;
  };
  const heron = Object.fromEntries(HERON_POSES.map((p) => [p, texture(heronPicture(p))]));
  const deer = Object.fromEntries(DEER_POSES.map((p) => [p, texture(deerPicture(p))]));
  const ducks = Object.fromEntries(DUCK_KINDS.map((k) => [k, texture(duckPicture(k))]));

  const box = new Container(); // tinted with the light of the moment
  layer.addChild(box);

  /** A body and its reflection, both anchored at the feet. */
  const pair = () => {
    const mirror = new Sprite();
    const body = new Sprite();
    for (const s of [mirror, body]) s.anchor.set(0.5, 1);
    box.addChild(mirror, body);
    return { body, mirror, hide: () => (body.visible = mirror.visible = false) };
  };
  const heronPair = pair();
  const deerPair = pair();
  const duckPairs = [];
  const ducksPool = {
    shown: 0,
    show(list) {
      while (duckPairs.length < list.length) duckPairs.push(pair());
      list.forEach((d, i) => put(duckPairs[i], ducks[d.kind], d, 1));
      for (let i = list.length; i < ducksPool.shown; i++) duckPairs[i].hide();
      ducksPool.shown = list.length;
    },
  };
  heronPair.hide();
  deerPair.hide();

  /** Puts a pair where an animal says: `a` is `{x, y, size, flip, alpha}`; `mirrored` is how much of the reflection shows. */
  function put({ body, mirror }, tex, a, mirrored) {
    body.visible = true;
    body.texture = tex;
    body.position.set(a.x, a.y);
    body.scale.set(a.flip ? -a.size : a.size, a.size);
    body.alpha = a.alpha;
    mirror.visible = mirrored > 0.01;
    if (mirror.visible) {
      mirror.texture = tex;
      mirror.position.set(a.x, a.y);
      mirror.scale.set(a.flip ? -a.size : a.size, -a.size);
      mirror.alpha = a.alpha * MIRROR * mirrored;
    }
  }

  return {
    /**
     * @param {object} frame
     * @param {object|null} frame.heron  `heronAt`
     * @param {object|null} frame.deer  `deerAt`
     * @param {object[]} frame.ducks  `ducksAt`
     * @param {number} frame.tint  the colour of the light, a hex number
     * @param {number} frame.dim  0 to 1: how much of its light an animal keeps
     */
    update({ heron: h, deer: d, ducks: list, tint, dim }) {
      box.tint = tint;
      box.alpha = dim;
      if (h) put(heronPair, heron[h.pose], h, h.flying > 0.02 ? 0 : 1);
      else heronPair.hide();
      // a deer on the grass has no reflection; it grows as the deer comes to the water
      if (d) put(deerPair, deer[d.pose], d, clamp01((d.y - (WATERLINE - 14)) / 12));
      else deerPair.hide();
      ducksPool.show(list);
    },
    debug: () => {
      const at = ({ body }) =>
        body.visible
          ? { x: body.x, y: body.y, alpha: body.alpha, flipped: body.scale.x < 0 }
          : null;
      return {
        heron: at(heronPair),
        deer: at(deerPair),
        ducks: ducksPool.shown,
        first: ducksPool.shown ? at(duckPairs[0]) : null,
      };
    },
    dispose() {
      for (const t of textures) t.destroy(true);
    },
  };
}
