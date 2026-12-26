// What the scene draws for the small things of rules R16 to R18 (scenes/farmhouse/DESIGN.md, DEC-64, DEC-75): the owl on the
// barn's roof or a tree, the weathervane on the roof, and the breath of the horses and cows in the cold. The numbers come from the
// pure rules (game/extras.js); this file only puts shapes where they say. Everything is a function of the clock (R1).
import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { BACK_TREES } from './art/trees.js';
import { HERD } from './game/animals.js';
import {
  PLUME,
  breathAmount,
  owlAt,
  plumeAt,
  puffProgress,
  vaneHeading,
  vaneWidth,
} from './game/extras.js';
import { HORSE_LIFT } from './game/gait.js';
import { DESIGN } from './layout.js';

/** Where the nose is, in an animal's own picture (nose to the right, the origin at the hooves). */
const NOSE = { horse: [86, -108 - HORSE_LIFT], cow: [68, -62] };
/**
 * Where the owl sits (DEC-75), as the middle of its body. On the barn: the right slope of the roof, in the barn's own space
 * (the roof's edge is at y = -157 there). On a tree: a limb of its crown, in design units.
 */
const ROOF_PERCH = [170, -166];
const treePerch = (id) => {
  const tree = BACK_TREES.find((t) => t.id === id);
  return [tree.x + 34 * tree.scale, tree.base - 104 * tree.scale];
};
const TREE_PERCHES = { oak: treePerch('oak'), maple: treePerch('maple') };
/** The top of the barn's roof, where the weathervane stands (the barn's own space). */
const VANE_BASE = [125, -176];
const EYES = 0xffe98a;

/**
 * @param {{layers: Record<string, Container>, barnBox: Container, fieldY: (depth: number) => number}} options
 */
export function createExtrasView({ layers, barnBox, fieldY }) {
  // The weathervane: a post and a ball (still) and an arrow that turns about the post (its width is the cosine of its angle).
  const vane = new Container();
  vane.addChild(new Graphics().rect(-1.1, -26, 2.2, 26).fill(0x3a332c));
  vane.addChild(new Graphics().circle(0, -27, 2.6).fill(0x3a332c));
  const arrow = new Graphics()
    .poly([
      -18, 0, -9, -4.5, -9, -1.5, 13, -1.5, 13, -5.5, 19, 0, 13, 5.5, 13, 1.5, -9, 1.5, -9, 4.5,
    ])
    .fill(0x3a332c);
  arrow.position.set(0, -20);
  vane.addChild(arrow);
  vane.position.set(VANE_BASE[0], VANE_BASE[1]);
  barnBox.addChild(vane);

  // The owl: a small brown body on its perch (under the grade) and its two eyes over the grade, so they glow at night.
  const owl = new Container();
  owl.addChild(new Graphics().ellipse(0, 0, 7.5, 9).fill(0x6e5b48));
  owl.addChild(new Graphics().poly([-6, -6, -4.5, -12, -1.5, -7]).fill(0x6e5b48));
  owl.addChild(new Graphics().poly([6, -6, 4.5, -12, 1.5, -7]).fill(0x6e5b48));
  owl.addChild(new Graphics().circle(0, -3, 6).fill(0xcdbb9a));
  owl.addChild(new Graphics().poly([-1.4, -0.8, 1.4, -0.8, 0, 2.6]).fill(0xd08a3a));
  owl.visible = false;
  layers.weather.addChild(owl);
  const eyes = new Container();
  const eyeL = new Graphics().ellipse(0, 0, 2.9, 2.9).fill(EYES);
  const eyeR = new Graphics().ellipse(0, 0, 2.9, 2.9).fill(EYES);
  eyeL.position.set(-2.8, 0);
  eyeR.position.set(2.8, 0);
  eyes.addChild(eyeL, eyeR);
  eyes.visible = false;
  layers.grade.addChild(eyes);

  // The breath: a plume for each horse and cow, out of step, of a few soft clouds that leave the nose one after the other,
  // drift the way the animal faces, rise, grow and thin out (DEC-154). A cloud is a few circles, each fainter and wider than
  // the one before, so that its edge is soft; they all share the one drawing.
  const cloud = new GraphicsContext();
  for (const [radius, alpha] of [
    [1, 0.2],
    [0.78, 0.26],
    [0.56, 0.32],
    [0.34, 0.4],
  ])
    cloud.circle(0, 0, radius * 9).fill({ color: 0xffffff, alpha });
  const breath = new Container();
  const puffs = HERD.map((spec, index) => {
    if (spec.kind === 'sheep') return null;
    const clouds = Array.from({ length: PLUME.clouds }, () => {
      const g = new Graphics(cloud);
      g.visible = false;
      breath.addChild(g);
      return g;
    });
    return { id: spec.id, kind: spec.kind, index, clouds };
  }).filter(Boolean);
  layers.weather.addChild(breath);

  let barnAt = [0, 0];
  let barnScale = 1;
  const seen = { owl: 0, perch: 'barn', vane: 0, breath: 0 };
  return {
    /** Puts the barn's small things where the barn is (design units, the barn's ground line at its left edge). */
    placeBarn(x, y, scale = 1) {
      barnAt = [x, y];
      barnScale = scale;
    },
    /**
     * @param {object} frame
     * @param {number} frame.ms
     * @param {object} frame.slow  `slowAt()`
     * @param {object} frame.parts  the wall clock now
     * @param {number} frame.dayIndex
     * @param {number} frame.seed
     * @param {{id: string, x: number, depth: number, scale: number, facing: string, alpha: number, pose: string}[]} frame.animals
     */
    update({ ms, slow, parts, dayIndex, seed, animals }) {
      const t = ms / 1000;
      const { weather } = slow;
      // The weathervane turns into the wind.
      const width = vaneWidth(vaneHeading(t, weather.wind));
      arrow.scale.x = width;
      seen.vane = width;
      // The owl.
      const o = owlAt(ms, {
        seed,
        dayIndex,
        minuteOfDay: parts.minuteOfDay,
        nightness: slow.nightness,
        weather,
        leaf: slow.season.leaf,
      });
      const [px, py] =
        o.perch === 'barn'
          ? [barnAt[0] + ROOF_PERCH[0] * barnScale, barnAt[1] + ROOF_PERCH[1] * barnScale]
          : TREE_PERCHES[o.perch];
      owl.position.set(px, py);
      eyes.position.set(px, py - 3);
      owl.visible = o.amount > 0.01;
      owl.alpha = o.amount;
      eyes.visible = owl.visible;
      eyes.alpha = o.amount;
      eyeL.scale.y = eyeR.scale.y = Math.max(0.08, 1 - o.blink);
      seen.owl = o.amount;
      seen.perch = o.perch;
      // The breath of the horses and cows when it is freezing: a puff from the nose that rises, spreads and fades.
      const cold = breathAmount(weather.temperature);
      let shown = 0;
      for (const p of puffs) {
        const a = animals.find((x) => x.id === p.id);
        const progress = puffProgress(t, p.index);
        const on =
          a &&
          cold > 0.02 &&
          progress !== null &&
          a.alpha > 0.5 &&
          a.pose !== 'graze' &&
          a.pose !== 'eat';
        for (const g of p.clouds) g.visible = false;
        if (!on) continue;
        // The way it faces on the screen: across, and a little up or down the page for the depth (a view from a low angle).
        const heading = a.heading ?? (a.facing === 'right' ? 0 : Math.PI);
        const across = Math.cos(heading);
        const down = Math.sin(heading) * 0.35;
        const [nx, ny] = NOSE[p.kind];
        const baseX = a.x * DESIGN.width + nx * across * a.scale;
        const baseY = fieldY(a.depth) + (ny + nx * down) * a.scale;
        const wide = p.kind === 'cow' ? 1.25 : 1;
        // Facing away from the viewer the muzzle is hidden by the head: the plume is fainter.
        const seen3 = Math.sin(heading) < -0.6 ? 0.45 : 1;
        p.clouds.forEach((g, k) => {
          const c = plumeAt(progress, k, p.index);
          if (!c) return;
          g.visible = true;
          g.position.set(
            baseX + (across * c.travel * wide + c.sway) * a.scale,
            baseY + (down * c.travel - c.rise) * a.scale,
          );
          g.scale.set(c.size * wide * a.scale);
          g.alpha = cold * c.density * a.alpha * seen3;
        });
        shown++;
      }
      seen.breath = shown;
    },
    debug: () => ({ ...seen }),
  };
}
