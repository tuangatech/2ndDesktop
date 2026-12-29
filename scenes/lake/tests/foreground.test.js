import { Container } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import {
  MAX_LIFT,
  bankPicture,
  cattailPicture,
  cattailTips,
  cornerLook,
  cornerSpots,
  flowerPlan,
  flowersPicture,
  liftOf,
  onCorner,
  reedLeavesPicture,
  seedsPicture,
  snowPicture,
} from '../art/corner.js';
import { bladeTint } from '../art/bank.js';
import { createForeground } from '../foregroundView.js';
import { NEARFLY } from '../game/animals.js';
import { planThrow, waterAt } from '../game/pebble.js';
import { DESIGN } from '../layout.js';
import { LAYERS } from '../index.js';

// The near corner (DEC-209, DEC-235): cattails behind a bank with flowers, bottom right, in front of everything.
describe('the near corner', () => {
  const pictures = () => [
    ...[0, 1].flatMap((group) => [reedLeavesPicture(group), cattailPicture(group)]),
    bankPicture(),
    flowersPicture(false),
    flowersPicture(true),
    seedsPicture(),
    snowPicture(),
  ];

  it('is a layer of its own in front of the litter and the animals, behind the falling things', () => {
    expect(LAYERS.indexOf('foreground')).toBe(LAYERS.indexOf('litter') + 1);
    expect(LAYERS.indexOf('foreground')).toBeLessThan(LAYERS.indexOf('falling'));
  });

  it('keeps to the right corner: a quarter of the width, and the lower half of the screen', () => {
    for (const p of pictures()) {
      expect(p.x).toBeGreaterThanOrEqual(DESIGN.width * 0.75);
      expect(p.y).toBeGreaterThan(DESIGN.height / 2);
    }
  });

  it('draws the same pictures every time', () => {
    expect(pictures()).toEqual(pictures());
  });

  it('keeps every flower above a taskbar, on its stem and below the tips of the cattails', () => {
    const highest = Math.min(...cattailTips().map((t) => t.y));
    for (const f of flowerPlan()) {
      expect(f.y).toBeLessThan(DESIGN.height - 48); // the Windows taskbar at 100%
      expect(f.y).toBeGreaterThan(highest);
      expect(Math.abs(f.x - f.footX)).toBeLessThanOrEqual(13);
      expect(f.foot).toBeGreaterThan(f.y);
    }
  });

  it('gives the dragonfly a tip to perch on at every cattail', () => {
    const tips = cattailTips();
    expect(tips.length).toBeGreaterThanOrEqual(4);
    for (const tip of tips) {
      expect(tip.x).toBeLessThan(DESIGN.width);
      expect(tip.y).toBeLessThan(NEARFLY.hi + 10);
      expect(tip.y).toBeGreaterThan(DESIGN.height * 0.55);
    }
  });

  it('has flowers in summer, dry heads in autumn and winter, and snow only when it lies', () => {
    const summer = cornerLook({ grow: 1, turn: 0 });
    expect(summer).toMatchObject({ flowers: 1, seeds: 0, snow: 0 });
    const autumn = cornerLook({ grow: 1, turn: 1 });
    expect(autumn).toMatchObject({ flowers: 0, seeds: 1 });
    const winter = cornerLook({ grow: 0, turn: 0, snow: 1 });
    expect(winter).toMatchObject({ flowers: 0, seeds: 1, snow: 1 });
    expect(new Set([summer.reed, autumn.reed]).size).toBe(2);
    expect(new Set([summer.bank, autumn.bank, winter.bank]).size).toBe(3);
  });

  it('keeps the flowers of high summer for after the blossom of spring', () => {
    expect(cornerLook({ grow: 1, turn: 0, bloom: 1 })).toMatchObject({ flowers: 1, summer: 0 });
    expect(cornerLook({ grow: 1, turn: 0, bloom: 0 })).toMatchObject({ flowers: 1, summer: 1 });
  });

  it('offers the heads of the open flowers to the butterflies, on the screen only', () => {
    const summer = cornerSpots({ flowers: 1, summer: 1 });
    const spring = cornerSpots({ flowers: 1, summer: 0 });
    expect(spring.length).toBeGreaterThan(5);
    expect(summer.length).toBeGreaterThan(spring.length);
    expect(cornerSpots({ flowers: 0, summer: 0 })).toEqual([]);
    for (const spot of summer) expect(spot.x).toBeLessThan(1895);
  });

  it('is lifted over a taskbar or a Dock, never more than its ground is deep', () => {
    expect(liftOf(0, 1)).toBe(0);
    expect(liftOf(48, 1)).toBe(48);
    expect(liftOf(72, 1.5)).toBe(48); // CSS pixels become design units
    expect(liftOf(400, 1)).toBe(MAX_LIFT);
    expect(liftOf(undefined, 1)).toBe(0);
    expect(liftOf(48, 0)).toBe(0);
  });

  it('takes no stone on its bank or among its flowers, wherever the screen and the lift put it', () => {
    for (const [width, lift] of [
      [1440, 0],
      [1920, 0],
      [2520, 140],
    ]) {
      const dx = width - DESIGN.width;
      const on = (x, y) => onCorner(x + dx, y - lift, width, lift);
      for (const f of flowerPlan()) expect(on(f.x, f.y)).toBe(true);
      expect(on(1760, 1010)).toBe(true); // in the grass
      expect(on(1900, 1070)).toBe(true);
      expect(on(1760, 700)).toBe(false); // the water behind the cattails
      expect(on(1500, 1060)).toBe(false); // the water left of the bank
      expect(on(900, 850)).toBe(false);
    }
  });

  it('lets no skip of a stone land on it either', () => {
    for (const [width, lift] of [
      [1440, 0],
      [1920, 48],
    ]) {
      const blocked = (x, y) => onCorner(x, y, width, lift);
      let throws = 0;
      for (let x = 0; x <= width; x += 16)
        for (let y = 750; y <= 1074; y += 12) {
          if (!waterAt(x, y, width, 1200) || blocked(x, y)) continue;
          throws++;
          const plan = planThrow({ x, y, width, bankFrom: 1200, number: 0, blocked });
          expect(plan.legs.some((leg) => blocked(leg.to.x, leg.to.y))).toBe(false);
        }
      expect(throws).toBeGreaterThan(1000);
    }
  });

  it('stands its cattails up by the lift, for the dragonfly too', () => {
    const corner = createForeground({ renderer: null, layer: new Container() });
    corner.layout(1920, 0);
    const low = corner.perches();
    corner.layout(2520, 48);
    expect(corner.perches()).toEqual(low.map((p) => ({ ...p, x: p.x + 600, y: p.y - 48 })));
  });

  it('tints only darken: every channel is held to 255', () => {
    expect(bladeTint('#ffffff')).toBe(0xffffff);
    expect((bladeTint('#0d140a') >> 16) & 255).toBeLessThan(30);
  });
});
