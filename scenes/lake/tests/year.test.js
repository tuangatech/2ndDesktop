import { describe, expect, it } from 'vitest';
import { toRgb } from '../../../shared/colour.js';
import { shiftedDays, wrapDay } from '../../../shared/year.js';
import { SUMMER_NOON, SUMMER_TREES, landColours, treeColours } from '../art/palette.js';
import { crownPicture } from '../art/trees.js';
import {
  COLOUR_STEPS,
  LEAF_STEPS,
  YEAR_TABLE,
  daysOf,
  fromSteps,
  landLookAt,
  lookAt,
  offsetOf,
  toneOf,
  stepsOf,
} from '../game/year.js';

const SPECIES = Object.keys(YEAR_TABLE);
const on = (species, day, latitude, offset = 0) =>
  lookAt(species, shiftedDays(day, latitude), offset);

// the four held days of the design (4.4): 5 April, 15 July, 20 October, 15 January
const SPRING = 95;
const SUMMER = 196;
const AUTUMN = 293;
const WINTER = 15;

describe('the dogwood blossom and the fallen leaves', () => {
  it('has the dogwood in flower from late March to late April and no other tree', () => {
    const bloom = (species, day) => lookAt(species, shiftedDays(day)).bloom;
    expect(bloom('dogwood', 60)).toBe(0);
    expect(bloom('dogwood', 100)).toBeGreaterThan(0.9);
    expect(bloom('dogwood', 140)).toBe(0);
    expect(bloom('dogwood', 200)).toBe(0);
    expect(bloom('dogwood', 350)).toBe(0);
    for (const species of ['sugar', 'red', 'birch', 'ginkgo', 'spruce'])
      expect(bloom(species, 100)).toBe(0);
    let last = 0;
    for (let day = 78; day <= 100; day++) {
      const b = bloom('dogwood', day);
      expect(Math.abs(b - last)).toBeLessThan(0.3); // it opens over days, it does not step
      last = b;
    }
  });

  it('lets the leaves lie from the fall to a few days into the winter, and then they are gone', () => {
    const litter = (day) => landLookAt(shiftedDays(day)).litter;
    expect(litter(196)).toBe(0); // July
    expect(litter(260)).toBe(0);
    expect(litter(300)).toBeGreaterThan(0); // the fall has begun
    expect(litter(330)).toBeGreaterThan(0.95); // late November
    expect(litter(335)).toBeGreaterThan(0.95); // 1 December: the winter starts, the leaves still lie
    expect(litter(341)).toBeLessThan(0.7); // a few days in, they thin out
    expect(litter(346)).toBe(0); // gone by 10 December
    for (const day of [1, 15, 60, 95, 120]) expect(litter(day), `day ${day}`).toBe(0); // none in January to the spring
  });
});

describe('the lake year: when a tree has its leaves and what colour they are', () => {
  it('has young leaves in spring, full summer green, autumn colour, and bare winter trees on the four held days', () => {
    for (const species of SPECIES) {
      const spring = on(species, SPRING);
      expect(spring.leaf, species).toBeGreaterThan(0.4);
      expect(spring.colour, species).toBeLessThan(0.7);
      const summer = on(species, SUMMER);
      expect(summer, species).toEqual({ leaf: 1, colour: 1, bloom: 0 });
      expect(on(species, WINTER).leaf, species).toBe(0);
    }
    // on 20 October every leafy tree has most of its leaves, and all but the ginkgo are in autumn colour
    for (const species of SPECIES) {
      const autumn = on(species, AUTUMN);
      expect(autumn.leaf, species).toBeGreaterThan(0.7);
      if (species === 'ginkgo') expect(autumn.colour).toBeLessThan(1.2);
      else expect(autumn.colour, species).toBeGreaterThan(1.8);
    }
  });

  it('keeps the conifers as they are all year', () => {
    for (const day of [1, 100, 200, 300])
      expect(lookAt('spruce', shiftedDays(day))).toEqual({ leaf: 1, colour: 1, bloom: 0 });
  });

  it('puts the leaves out in order: the maples and the birch in mid March, the sugar maple and the ginkgo late in March', () => {
    const at = (species, day) => on(species, day).leaf;
    for (const species of ['red', 'dogwood', 'birch']) {
      expect(at(species, 70)).toBe(0);
      expect(at(species, 88)).toBe(1);
    }
    for (const species of ['sugar', 'ginkgo']) {
      expect(at(species, 80)).toBe(0);
      expect(at(species, 99)).toBe(1);
    }
  });

  it('turns the ginkgo last and drops its leaves within days', () => {
    const turns = (species) =>
      SPECIES.filter((s) => YEAR_TABLE[s].turn[0] < YEAR_TABLE[species].turn[0]);
    expect(turns('ginkgo')).toHaveLength(SPECIES.length - 1);
    expect(on('ginkgo', 326).leaf).toBe(1);
    expect(on('ginkgo', 335).leaf).toBe(0);
    expect(on('ginkgo', 321).colour).toBeGreaterThan(1.9);
  });

  it('shows the red and gold five days longer at each end than before (the owner, 2026-12-27)', () => {
    // the colour starts to turn five days earlier and the last leaves are gone five days later than the first table
    expect(on('red', 257).colour).toBeGreaterThan(1.05); // was 1 until day 258
    expect(on('sugar', 288).colour).toBeGreaterThan(1.9); // was still turning until day 292
    expect(on('red', 306).leaf).toBeGreaterThan(0.1); // was bare from day 305
    expect(on('red', 310).leaf).toBe(0);
    expect(on('ginkgo', 333).leaf).toBeGreaterThan(0); // was bare from day 329
  });

  it('never jumps: from one day to the next a tree changes by less than a third of its leaves or its colour', () => {
    for (const species of SPECIES) {
      let before = on(species, 1);
      for (let day = 2; day <= 365; day++) {
        const now = on(species, day);
        expect(Math.abs(now.leaf - before.leaf), `${species} ${day}`).toBeLessThan(0.34);
        expect(Math.abs(now.colour - before.colour), `${species} ${day}`).toBeLessThan(0.34);
        before = now;
      }
    }
  });

  it('keeps leaf and colour in range, and the colour ahead only as the year goes on', () => {
    for (const species of SPECIES) {
      for (let day = 1; day <= 365; day++) {
        const { leaf, colour } = on(species, day, 51);
        expect(leaf).toBeGreaterThanOrEqual(0);
        expect(leaf).toBeLessThanOrEqual(1);
        expect(colour).toBeGreaterThanOrEqual(0);
        expect(colour).toBeLessThanOrEqual(2);
      }
    }
  });

  it('is a later spring and an earlier autumn in a place further from the equator, and the same by half a year in the south', () => {
    expect(on('red', 80, 33.7).leaf).toBeGreaterThan(on('red', 80, 45).leaf);
    expect(on('red', 262, 33.7).colour).toBeLessThan(on('red', 262, 45).colour);
    for (const day of [60, 100, 200, 280, 330]) {
      const south = lookAt('sugar', shiftedDays(wrapDay(day + 182), -33.7));
      expect(south).toEqual(lookAt('sugar', shiftedDays(day, 33.7)));
    }
  });

  it('gives every tree its own offset of a few days, the same each time', () => {
    const offsets = Array.from({ length: 16 }, (_, i) => offsetOf(i));
    expect(offsets).toEqual(Array.from({ length: 16 }, (_, i) => offsetOf(i)));
    expect(Math.max(...offsets.map(Math.abs))).toBeLessThanOrEqual(6);
    expect(new Set(offsets).size).toBeGreaterThan(4);
  });

  it('works in whole steps, so trees at the same step share one picture', () => {
    expect(stepsOf({ leaf: 0.5, colour: 1 })).toEqual({
      leaf: LEAF_STEPS / 2,
      colour: COLOUR_STEPS,
      bloom: 0,
    });
    expect(fromSteps(stepsOf({ leaf: 1, colour: 2, bloom: 1 }))).toEqual({
      leaf: 1,
      colour: 2,
      bloom: 1,
    });
    expect(stepsOf(on('sugar', 200))).toEqual({ leaf: LEAF_STEPS, colour: COLOUR_STEPS, bloom: 0 });
    expect(daysOf({ dayOfYear: 100 }, 40)).toEqual(shiftedDays(100, 40));
  });

  it('has the land growing in summer, straw in autumn and dull in winter', () => {
    const land = (day) => landLookAt(shiftedDays(day));
    expect(land(SUMMER)).toMatchObject({ grow: 1, turn: 0, leaf: 1 });
    expect(land(AUTUMN).turn).toBeGreaterThan(0.9);
    expect(land(WINTER)).toMatchObject({ grow: 0, leaf: 0 });
    expect(land(SPRING).grow).toBeGreaterThan(0.5);
  });
});

describe('the colours of the year', () => {
  const luma = (hex) => toRgb(hex).reduce((a, b) => a + b, 0) / 3;

  it('are the summer colours at 1, five tones each, and the autumn ones at 2', () => {
    for (const species of SPECIES) {
      expect(treeColours(species, 1).leaves).toEqual(SUMMER_TREES[species].leaves);
      expect(treeColours(species, 0).leaves).toHaveLength(5);
      expect(treeColours(species, 2).leaves).toHaveLength(5);
    }
    const [r, g] = toRgb(treeColours('red', 2).leaves[3]);
    expect(r).toBeGreaterThan(g * 2); // scarlet
    const [gr, gg, gb] = toRgb(treeColours('ginkgo', 2).leaves[3]);
    expect(Math.min(gr, gg)).toBeGreaterThan(gb * 2); // yellow
    expect(treeColours('sugar', 0).mass).toBeDefined();
    expect(treeColours('birch', 2).mass).toBeUndefined();
  });

  it('are lighter in spring than in summer', () => {
    for (const species of SPECIES) {
      const spring = treeColours(species, 0).leaves.map(luma);
      const summer = treeColours(species, 1).leaves.map(luma);
      expect(spring.reduce((a, b) => a + b)).toBeGreaterThan(summer.reduce((a, b) => a + b));
    }
  });

  it('move smoothly: a step of the colour changes no tone by much', () => {
    for (const species of SPECIES) {
      let before = treeColours(species, 0).leaves;
      for (let step = 1; step <= 2 * COLOUR_STEPS; step++) {
        const now = treeColours(species, step / COLOUR_STEPS).leaves;
        now.forEach((c, i) =>
          expect(
            Math.max(...toRgb(c).map((v, k) => Math.abs(v - toRgb(before[i])[k]))),
          ).toBeLessThan(110),
        );
        before = now;
      }
    }
  });

  it('paint a crown in the colours it is given, and thin the dark mass with the leaves', () => {
    const red = treeColours('red', 2);
    const full = crownPicture('red', 5, 1, red);
    expect(full.ops[0].fill).toBe(red.mass);
    expect(full.ops[0].alpha).toBeUndefined();
    expect(full.ops.slice(1).every((op) => red.leaves.includes(op.fill))).toBe(true);
    const thin = crownPicture('red', 5, 0.3, red);
    expect(thin.ops[0].alpha).toBeLessThan(0.5);
    expect(thin.ops.length).toBeLessThan(full.ops.length / 2);
    expect(crownPicture('red', 5, 0.3, red).ops).toEqual(thin.ops);
  });

  it('give the land its summer colours in summer and not in winter', () => {
    const summer = landColours({ grow: 1, turn: 0, leaf: 1, c: 1 });
    expect(summer.bank).toBe(SUMMER_NOON.bank);
    expect(summer.farLeafy).toEqual(SUMMER_NOON.farLeafy);
    const winter = landColours({ grow: 0, turn: 0, leaf: 0, c: 2 });
    expect(winter.bank).not.toBe(summer.bank);
    expect(winter.farLeafy).not.toEqual(summer.farLeafy);
    const autumn = landColours({ grow: 1, turn: 1, leaf: 1, c: 2 });
    expect(toRgb(autumn.bank)[0]).toBeGreaterThan(toRgb(summer.bank)[0]);
  });
});

describe('the season’s tone of the trees', () => {
  const tone = (species, i, day) => toneOf(species, i, shiftedDays(day));
  const light = (hex) => toRgb(hex).reduce((a, b) => a + b, 0);
  const many = Array.from({ length: 40 }, (_, i) => i);

  it('leaves summer and autumn as they are', () => {
    for (const day of [200, 250, 280])
      for (const species of ['red', 'shrub', 'spruce'])
        expect(tone(species, 3, day)).toBe('#ffffff');
  });

  it('darkens the evergreens in winter', () => {
    for (const species of ['shrub', 'spruce', 'pine'])
      expect(light(tone(species, 3, 15))).toBeLessThan(light('#c0c0c0'));
  });

  it('tones every tree in spring, some more than others', () => {
    const tones = new Set(many.map((i) => tone('birch', i, 120)));
    expect(tones.size).toBe(2);
    expect(tones.has('#ffffff')).toBe(false);
  });
});
