// The winter and the litter of the banks, drawn over the water's edge (the layer `litter`, in front of the banks and not in the
// reflection): the rim of ice along each shore with its floes, the fallen leaves lying on the banks and the ones floating near
// the shore. The still things are redrawn when a step of the snow, the ice or the litter moves, or when the screen's width does;
// the floes and the floating leaves drift (`driftAt`: a slow wander, a bob and a turn, a function of the clock) and are drawn
// again on every frame while they show. A few hundred small polygons, no textures. Nothing here reads the clock: `look` and
// `drift` are given the numbers.
import { Graphics } from 'pixi.js';
import { hexNumber } from '../../shared/colour.js';
import { lerp, smooth, unit } from '../../shared/math.js';
import { bankTopAt } from './art/landscape.js';
import { floesOf } from './art/snow.js';
import { litterOf } from './art/litter.js';
import { driftAt } from './game/life.js';
import { LITTER_COLOURS, SNOW } from './art/palette.js';
import { DESIGN, WATERLINE, bankPlace, bankScale } from './layout.js';

/** The product of two colours (numbers), channel by channel: a multiply blend. */
const times = (a, b) =>
  [16, 8, 0].reduce(
    (out, shift) =>
      out | (Math.round((((a >> shift) & 255) * ((b >> shift) & 255)) / 255) << shift),
    0,
  );

/** How often, in seconds, the floes and the floating leaves are drawn again. */
const DRIFT_EVERY = 0.25;

/** The two shores: each bank's seed, its own distance from its edge to its tip (`reach`) and the line of its bank. */
const SHORES = [
  { side: 'left', seed: 5101, reach: 700, from: -60 },
  { side: 'right', seed: 5103, reach: 760, from: 1160 },
];

/**
 * @param {object} args
 * @param {import('pixi.js').Container} args.layer
 * @param {ReturnType<typeof import('./art/landscape.js').landscape>} args.land
 */
export function createWinter({ layer, land }) {
  const ice = new Graphics();
  const ground = new Graphics();
  const afloat = new Graphics();
  const floating = new Graphics(); // the floes, over the rim of ice
  layer.addChild(ground, afloat, ice, floating);
  const shores = SHORES.map((s, n) => ({
    ...s,
    n,
    bank: s.side === 'left' ? land.left : land.right,
    floes: floesOf(s.seed, s.reach),
    leaves: litterOf(s.seed + 1, s.side, s.reach),
  }));
  let width = DESIGN.width;
  let state = { snow: 0, ice: 0, litter: 0, tint: 0xffffff };
  let shade = 0xffffff; // the light's grade over the banks (the night), which the layer of the animals does not give
  let wander = { t: 0, wind: 0, reduced: false }; // the clock, the wind and the setting `drift` was last given
  /** Where a bank's own distance from its edge is on the screen. */
  const placeAt = (side, x) => bankPlace(side, side === 'left' ? x : DESIGN.width - x, width);

  function draw() {
    ice.clear();
    ground.clear();
    const k = bankScale(width);
    for (const shore of shores) {
      const { side, bank, reach } = shore;
      // the ice: a rim along the water line, thickest in the middle of the bank, tapering at the tip
      if (state.ice > 0.02) {
        const t = state.ice;
        const xs = [];
        for (let x = 0; x <= reach + 30; x += 20) xs.push(x);
        const thick = (x) =>
          t *
          (9 + 5 * unit(shore.seed, Math.round(x / 20))) *
          smooth(Math.min(1, (reach + 30 - x) / 120)) *
          k;
        const at = (x) => bankPlace(side, side === 'left' ? x : DESIGN.width - x, width);
        for (const [grow, colour, alpha] of [
          [5, SNOW.iceEdge, 0.7],
          [0, SNOW.ice, 0.97],
        ]) {
          const top = xs.map((x) => [at(x), WATERLINE - 1]);
          const low = xs.map((x) => [at(x), WATERLINE - 1 + thick(x) + grow * t * k]).reverse();
          ice.poly([...top, ...low].flat()).fill({ color: hexNumber(colour), alpha });
        }
      }
      // the leaves that lie on the bank's face (the floating ones are in `drawMoving`)
      for (const leaf of shore.leaves) {
        if (leaf.water || leaf.order > state.litter) continue;
        const x = bankPlace(side, side === 'left' ? leaf.x : DESIGN.width - leaf.x, width);
        const top = bankTopAt(bank, side === 'left' ? leaf.x : DESIGN.width - leaf.x);
        const y = top + 3 + Math.min(leaf.drop, Math.max(0, (WATERLINE - top) * 0.6));
        if (top > WATERLINE - 6) continue;
        ground
          .poly(leafPoints(x, y, leaf.size * k, leaf.turn))
          .fill(hexNumber(LITTER_COLOURS[leaf.tone]));
      }
    }
    ground.alpha = 1 - state.snow * 0.97;
    ground.tint = times(state.tint, shade);
    drawMoving();
  }

  /** The four corners of a leaf of `size` at (x, y), turned by `turn`. */
  function leafPoints(x, y, size, turn) {
    const w = size * 1.25;
    const h = size * 0.55;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    return [
      [-w, 0],
      [0, -h],
      [w, 0],
      [0, h],
    ].flatMap(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
  }

  /** The floes and the floating leaves, where the clock puts them: they drift a little and the leaves bob and turn. */
  function drawMoving() {
    afloat.clear();
    floating.clear();
    const k = bankScale(width);
    const { t, wind, reduced } = wander;
    for (const shore of shores) {
      const { side } = shore;
      if (state.ice > 0.02) {
        shore.floes.forEach((f, i) => {
          if (f.order > state.ice) return;
          const d = driftAt('floe', shore.n * 100 + i, t, wind, reduced);
          floating
            .ellipse(
              placeAt(side, f.x) + d.dx * k,
              WATERLINE + f.dy * k + d.dy,
              f.rx * k * lerp(0.5, 1, state.ice),
              f.ry * k,
            )
            .fill({ color: hexNumber(SNOW.floe), alpha: 0.92 });
        });
      }
      if (state.ice < 0.98) {
        shore.leaves.forEach((leaf, i) => {
          if (!leaf.water || leaf.order > state.litter) return;
          const d = driftAt('leaf', shore.n * 1000 + i, t, wind, reduced);
          afloat
            .poly(
              leafPoints(
                placeAt(side, leaf.x) + d.dx * k,
                WATERLINE + leaf.drop * k + d.dy,
                leaf.size * k,
                leaf.turn + d.turn,
              ),
            )
            .fill(hexNumber(LITTER_COLOURS[leaf.tone]));
        });
      }
    }
    afloat.alpha = (1 - state.ice) * 0.95;
    afloat.tint = times(state.tint, shade);
  }

  return {
    /** Draws for a screen `w` units wide. */
    layout(w) {
      width = w;
      draw();
    },
    /** The drift of the floes and the floating leaves at `t` seconds on the clock (nothing with reduced motion). */
    drift(t, wind, reduced) {
      // The drift is slow (a fraction of a unit a second): four drawings a second show no step, and a Graphics made again on
      // every frame costs more than it is worth (memory and time, measured).
      if (Math.abs(t - wander.t) < DRIFT_EVERY && reduced === wander.reduced) return;
      wander = { t, wind, reduced };
      if (state.ice > 0.02 || (state.litter > 0 && state.ice < 0.98)) drawMoving();
    },
    /** The grade of the light (a number): the leaves, the ice and the floes are in the light of the banks, dark at night. */
    grade(next) {
      shade = next;
      ground.tint = afloat.tint = times(state.tint, shade);
      ice.tint = floating.tint = shade;
    },
    /** The snow, the ice, the amount of litter (0 to 1) and the tint of the leaves (a number). */
    look(next) {
      state = { ...state, ...next };
      draw();
    },
    debug: () => ({ ...state, shade, leaves: shores.reduce((a, s) => a + s.leaves.length, 0) }),
    dispose() {
      ice.destroy();
      ground.destroy();
      afloat.destroy();
      floating.destroy();
    },
  };
}
