// The animals of the shore on the screen (DESIGN.md 4.3, scenes/lake/CAST.md): the heron, the deer, the ducks, the dragonflies,
// the butterflies, the geese and the fish are 3D
// bodies (`animal3d/`) that `game/animals.js` tells where to stand and how to move; this file keeps one body for each animal on
// the screen, poses them every frame, and gives each a reflection hanging under it. They lie over the banks and the water (the
// `litter` layer), which the lake's own mirror does not reflect. Nothing here reads the clock.
import { Container } from 'pixi.js';
import { createAnimal3D } from './animal3d/Animal3D.js';
import { deerPose, deerShape } from './animal3d/deer.js';
import { butterflyPose, butterflyShape } from './animal3d/butterfly.js';
import { dragonflyParts } from './animal3d/dragonfly.js';
import { duckPose, duckShape } from './animal3d/duck.js';
import { fishPose, fishShape } from './animal3d/fish.js';
import { goosePose, gooseShape } from './animal3d/goose.js';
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
  /** A dragonfly: its solid body and its see-through wings, posed together. */
  const shapes = {}; // the rest shapes, made once for each species
  const dragonfly = (species) => {
    const [body, wings] = (shapes[species] ??= dragonflyParts(species));
    const parts = [
      createAnimal3D({ shape: body.shape, pose: body.pose, parent: box }),
      createAnimal3D({ shape: wings.shape, pose: wings.pose, parent: box, glass: wings.glass }),
    ];
    return {
      box: {
        get visible() {
          return parts[0].box.visible;
        },
        set visible(v) {
          for (const part of parts) part.box.visible = v;
        },
      },
      update(frame, light) {
        parts[0].update(frame, light);
        parts[1].update({ ...frame, alpha: (frame.alpha ?? 1) * wings.alpha }, light);
      },
      destroy() {
        for (const part of parts) part.destroy();
      },
    };
  };
  const pools = { hen: [], drake: [], duckling: [] };
  const flies = { blue: [], red: [] };
  const flutterers = { monarch: [], sulphur: [] };
  const flock = []; // the geese: one body each, made when first needed
  const herd = []; // the does of the far shore
  const fishes = {
    bass: slot(() => createAnimal3D({ shape: fishShape('bass'), pose: fishPose, parent: box })),
    trout: slot(() => createAnimal3D({ shape: fishShape('trout'), pose: fishPose, parent: box })),
  };
  let swimming = null;
  let shown = 0;
  let does = 0;
  let flying = 0;
  let lastFly = null;
  let last = { heron: null, deer: null, first: null };

  return {
    /**
     * @param {object} frame
     * @param {object|null} [frame.fish]  `fishAt().fish`: a bass or a trout leaping or rising
     * @param {object|null} frame.heron  `heronAt`
     * @param {object|null} frame.deer  `deerAt`
     * @param {object[]} [frame.farDeer]  `farDeerAt`
     * @param {object[]} frame.ducks  `ducksAt`
     * @param {object[]} [frame.flies]  `dragonfliesAt`
     * @param {object[]} [frame.butterflies]  `butterfliesAt`
     * @param {object[]} [frame.geese]  `geeseAt`
     * @param {{dir: number[], sun: number[], fill: number[]}} frame.light  `animalLight`
     */
    update({
      fish = null,
      heron: h,
      deer: d,
      farDeer = [],
      ducks,
      flies: insects = [],
      butterflies = [],
      geese = [],
      light,
    }) {
      for (const [kind, body] of Object.entries(fishes)) {
        if (fish?.kind === kind) body.show(kind, fish, light);
        else body.hide();
      }
      swimming = fish?.kind ?? null;
      if (h) heron.show('h', h, light);
      else heron.hide();
      if (d) deer.show(`${Math.round(d.winter * 2) / 2}:${d.buck ? 'b' : 'd'}`, d, light);
      else deer.hide();
      farDeer.forEach((doe, i) => {
        herd[i] ??= slot((k) =>
          createAnimal3D({ shape: deerShape(Number(k), false), pose: deerPose, parent: box }),
        );
        herd[i].show(`${Math.round(doe.winter * 2) / 2}`, doe, light);
      });
      for (let i = farDeer.length; i < herd.length; i++) herd[i].hide();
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
      does = farDeer.length;
      const usedFlies = { blue: 0, red: 0 };
      for (const fly of insects) {
        const pool = flies[fly.species];
        if (usedFlies[fly.species] >= pool.length) {
          pool.push(slot(() => dragonfly(fly.species)));
        }
        pool[usedFlies[fly.species]++].show(fly.species, fly, light);
      }
      for (const species of Object.keys(flies)) {
        for (let i = usedFlies[species]; i < flies[species].length; i++) flies[species][i].hide();
      }
      const usedWings = { monarch: 0, sulphur: 0 };
      for (const b of butterflies) {
        const pool = flutterers[b.species];
        if (usedWings[b.species] >= pool.length) {
          pool.push(
            slot(() =>
              createAnimal3D({
                shape: butterflyShape(b.species),
                pose: butterflyPose,
                parent: box,
                soft: 0.8,
              }),
            ),
          );
        }
        pool[usedWings[b.species]++].show(b.species, b, light);
      }
      for (const species of Object.keys(flutterers)) {
        for (let i = usedWings[species]; i < flutterers[species].length; i++) {
          flutterers[species][i].hide();
        }
      }
      geese.forEach((g, i) => {
        if (i >= flock.length) {
          flock.push(
            slot(() => createAnimal3D({ shape: gooseShape(), pose: goosePose, parent: box })),
          );
        }
        flock[i].show('goose', g, light);
      });
      for (let i = geese.length; i < flock.length; i++) flock[i].hide();
      flying = insects.length + butterflies.length + geese.length;
      lastFly = insects[0] ?? butterflies[0] ?? geese[0] ?? null;
      last = { heron: h, deer: d, first: ducks[0] ?? null };
    },
    debug: () => {
      const at = (f) =>
        f ? { x: f.x, y: f.y, alpha: f.alpha, heading: f.heading, scale: f.scale } : null;
      return {
        heron: at(last.heron),
        deer: at(last.deer),
        ducks: shown,
        farDeer: does,
        first: at(last.first),
        flies: flying,
        fish: swimming,
        fly: at(lastFly),
      };
    },
    dispose() {
      heron.destroy();
      deer.destroy();
      for (const f of Object.values(fishes)) f.destroy();
      for (const pool of [
        ...Object.values(pools),
        ...Object.values(flies),
        ...Object.values(flutterers),
        flock,
        herd,
      ]) {
        for (const p of pool) p.destroy();
      }
      box.destroy({ children: true });
    },
  };
}
