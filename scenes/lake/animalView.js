// The animals of the shore on the screen (DESIGN.md 4.3, docs/scenes/lake-cast.md): the heron, the deer and the ducks are 3D
// bodies (`animal3d/`) that `game/animals.js` tells where to stand and how to move; this file keeps one body for each animal on
// the screen, poses them every frame, and gives each a reflection hanging under it. They lie over the banks and the water (the
// `litter` layer), which the lake's own mirror does not reflect. Nothing here reads the clock.
import { Container } from 'pixi.js';
import { createAnimal3D } from './animal3d/Animal3D.js';
import { deerPose, deerShape } from './animal3d/deer.js';
import { duckPose, duckShape } from './animal3d/duck.js';
import { heronPose, heronShape } from './animal3d/heron.js';

/**
 * @param {object} args
 * @param {Container} args.layer  the layer the animals stand in (`litter`)
 */
export function createAnimalView({ layer }) {
  const box = new Container();
  layer.addChild(box);

  /** A body that is made when it is first needed and kept hidden when it is not. */
  const slot = (make) => {
    let body = null;
    let key = null;
    return {
      show(k, frame, light) {
        if (key !== k) {
          body?.destroy();
          body = make(k);
          key = k;
        }
        body.box.visible = true;
        body.update(frame, light);
      },
      hide() {
        if (body) body.box.visible = false;
      },
      destroy() {
        body?.destroy();
        body = null;
      },
      visible: () => !!body && body.box.visible,
    };
  };
  const heron = slot(() => createAnimal3D({ shape: heronShape(), pose: heronPose, parent: box }));
  const deer = slot((k) => {
    const [winter, buck] = k.split(':');
    return createAnimal3D({
      shape: deerShape(Number(winter), buck === 'b'),
      pose: deerPose,
      parent: box,
    });
  });
  const pools = { hen: [], drake: [], duckling: [] };
  let shown = 0;
  let last = { heron: null, deer: null, first: null };

  return {
    /**
     * @param {object} frame
     * @param {object|null} frame.heron  `heronAt`
     * @param {object|null} frame.deer  `deerAt`
     * @param {object[]} frame.ducks  `ducksAt`
     * @param {{dir: number[], sun: number[], fill: number[]}} frame.light  `animalLight`
     */
    update({ heron: h, deer: d, ducks, light }) {
      if (h) heron.show('h', h, light);
      else heron.hide();
      if (d) deer.show(`${Math.round(d.winter * 2) / 2}:${d.buck ? 'b' : 'd'}`, d, light);
      else deer.hide();
      const used = { hen: 0, drake: 0, duckling: 0 };
      for (const duck of ducks) {
        const pool = pools[duck.kind];
        if (used[duck.kind] >= pool.length) {
          pool.push(
            slot(() =>
              createAnimal3D({ shape: duckShape(duck.kind), pose: duckPose, parent: box }),
            ),
          );
        }
        pool[used[duck.kind]++].show(duck.kind, duck, light);
      }
      for (const kind of Object.keys(pools)) {
        for (let i = used[kind]; i < pools[kind].length; i++) pools[kind][i].hide();
      }
      shown = ducks.length;
      last = { heron: h, deer: d, first: ducks[0] ?? null };
    },
    debug: () => {
      const at = (f) =>
        f ? { x: f.x, y: f.y, alpha: f.alpha, heading: f.heading, scale: f.scale } : null;
      return { heron: at(last.heron), deer: at(last.deer), ducks: shown, first: at(last.first) };
    },
    dispose() {
      heron.destroy();
      deer.destroy();
      for (const pool of Object.values(pools)) for (const p of pool) p.destroy();
      box.destroy({ children: true });
    },
  };
}
