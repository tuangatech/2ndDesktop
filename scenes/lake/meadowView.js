// The far shore's meadow, painted on the forest layer's graphics (`art/meadow.js`): the ground (shade under the trees and light
// toward the water, the swells, the patches and the blades) before the dark edge of the shore, and the fringe and the gravel
// after it, so the fringe breaks that line. It lies in the forest layer, so the lake's mirror carries it.
import { hexNumber, mix } from '../../shared/colour.js';
import { FAR_SHORE } from './layout.js';
import { FROM, SWELLS, TO, swellAt } from './art/meadow.js';

/** How far apart, in design units, the points of a swell's line are. */
const STEP = 15;

/**
 * @param {import('pixi.js').Graphics} g  the forest layer's graphics
 * @param {'ground'|'edge'} part  `ground` goes before the dark edge of the shore, `edge` after it
 * @param {object} args
 * @param {ReturnType<import('./art/meadow.js').meadowOf>} args.meadow
 * @param {{foothills: string, farForest: string[]}} args.colours  the land's colours of the season
 * @param {number} args.snow  0 to 1: how much snow lies
 * @param {number} args.middle  where the middle of the design is on the screen
 * @param {number} args.width  the screen's width in design units
 */
export function paintMeadow(g, part, { meadow, colours, snow, middle, width }) {
  const seen = (x) => x > -40 && x < width + 40;
  const shade = hexNumber(mix(colours.farForest[2], '#16231d', 0.45));
  // the light is warm in the growing season and white under snow
  const warm = mix(colours.foothills, '#f4f0b4', 0.6 * (1 - snow));
  const lit = hexNumber(warm);
  if (part === 'ground') {
    // shade under the trees, light toward the water
    for (let i = 0; i < 8; i++) {
      const k = i / 7;
      g.rect(FROM + middle - 200, FAR_SHORE - 36 + i * 4.5, TO - FROM + 400, 4.6).fill({
        color: k < 0.5 ? shade : lit,
        alpha: k < 0.5 ? 0.2 * (1 - k * 2) : 0.24 * (k * 2 - 1),
      });
    }
    for (const swell of SWELLS) {
      const line = [];
      for (let x = FROM; x <= TO; x += STEP) line.push(x + middle, swellAt(swell, x));
      g.poly([...line, TO + middle, FAR_SHORE - 2, FROM + middle, FAR_SHORE - 2]).fill({
        color: swell.light ? lit : shade,
        alpha: swell.alpha,
      });
    }
    for (const p of meadow.patches) {
      if (!seen(p.x + middle)) continue;
      g.ellipse(p.x + middle, p.y, p.rx, p.ry).fill({
        color: p.light ? lit : shade,
        alpha: p.light ? 0.2 : 0.13,
      });
    }
    const tones = [
      hexNumber(mix(colours.foothills, colours.farForest[0], 0.55)),
      hexNumber(mix(colours.foothills, '#e2eaa8', 0.4 * (1 - snow))),
    ];
    for (const b of meadow.blades) {
      const x = b.x + middle;
      if (!seen(x)) continue;
      g.poly([x - 0.55, b.y, x + 0.55, b.y, x + b.lean, b.y - b.h]).fill(tones[b.tone]);
    }
    return;
  }
  // after the dark edge: the fringe of grass along the water, and strips of pale gravel (under snow, none)
  const edge = hexNumber(mix(colours.farForest[2], '#1c2a26', 0.55));
  for (const f of meadow.fringe) {
    const x = f.x + middle;
    if (!seen(x)) continue;
    g.poly([
      x - 0.7,
      FAR_SHORE - 1.5,
      x + 0.7,
      FAR_SHORE - 1.5,
      x + f.lean,
      FAR_SHORE - 1.5 - f.h,
    ]).fill(edge);
  }
  if (snow > 0.95) return;
  for (const s of meadow.gravel) {
    const x = s.x + middle;
    if (!seen(x)) continue;
    g.ellipse(x, FAR_SHORE - 1.6, s.rx, 1.1).fill({ color: 0xcfc8ab, alpha: 0.55 * (1 - snow) });
  }
}
