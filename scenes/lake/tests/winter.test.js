import { describe, expect, it } from 'vitest';
import { makeRng } from '../../../shared/rng.js';
import { SNOW, SUMMER_NOON, landColours } from '../art/palette.js';
import { landscape } from '../art/landscape.js';
import { litterOf } from '../art/litter.js';
import { floesOf, shiftPath, snowCaps, snowLevel, snowUnder } from '../art/snow.js';
import { TREES, crownPicture, trunkPicture, treePictures } from '../art/trees.js';
import { WINTER_STEPS, fromWinterSteps, winterAt, winterSteps } from '../game/winter.js';
import { dayWord, statusLine, weatherWord } from '../game/words.js';

describe('the snow and the ice', () => {
  it('lies from the cover the world holds, white by half a cover, with the ice forming later', () => {
    expect(winterAt({ snowCover: 0 })).toEqual({ snow: 0, ice: 0 });
    expect(winterAt({ snowCover: 0.5 }).snow).toBeGreaterThan(0.85);
    expect(winterAt({ snowCover: 1 })).toEqual({ snow: 1, ice: 1 });
    expect(winterAt({ snowCover: 0.1 }).ice).toBe(0);
    expect(winterAt({ snowCover: 0.3 }).ice).toBeLessThan(winterAt({ snowCover: 0.3 }).snow);
    let last = 0;
    for (let c = 0; c <= 1.0001; c += 0.02) {
      const { snow, ice } = winterAt({ snowCover: c });
      expect(snow).toBeGreaterThanOrEqual(last);
      last = snow;
      expect(ice).toBeLessThanOrEqual(1);
    }
  });

  it('is drawn in whole steps', () => {
    expect(winterSteps({ snow: 1, ice: 0.5 })).toEqual({
      snow: WINTER_STEPS,
      ice: WINTER_STEPS / 2,
    });
    expect(fromWinterSteps(WINTER_STEPS)).toBe(1);
  });

  it('whitens the banks and the low hills, and leaves the summer land alone', () => {
    const luma = (hex) =>
      parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);
    const bare = landColours({ grow: 0, turn: 0, leaf: 0, c: 1, snow: 0 });
    const white = landColours({ grow: 0, turn: 0, leaf: 0, c: 1, snow: 1 });
    expect(luma(white.bank)).toBeGreaterThan(luma(bare.bank) + 150);
    expect(luma(white.bankLip)).toBeGreaterThan(luma(white.bank));
    expect(luma(white.foothills)).toBeGreaterThan(luma(bare.foothills));
    const summer = landColours({ grow: 1, turn: 0, leaf: 1, c: 1 });
    expect(summer.nearRidge).toBe(SUMMER_NOON.nearRidge);
    expect(summer.farForest).toEqual(SUMMER_NOON.farForest);
    expect(white.snowCap).toBe(SNOW.cap);
  });
});

describe('the snow on the ranges, the boughs and the floes', () => {
  const land = landscape();

  it('caps the peaks first and reaches lower with more snow, in plain finite polygons', () => {
    expect(snowCaps(land.range, 0, 1)).toEqual([]);
    expect(snowLevel(1)).toBeGreaterThan(snowLevel(0.5));
    const area = (caps) => caps.reduce((a, c) => a + c.length, 0);
    const some = snowCaps(land.range, 0.3, 23);
    const more = snowCaps(land.range, 1, 23);
    expect(some.length).toBeGreaterThan(0);
    expect(area(more)).toBeGreaterThan(area(some));
    for (const cap of more) {
      expect(cap.every(Number.isFinite)).toBe(true);
      expect(cap.length % 2).toBe(0);
    }
    expect(snowCaps(land.range, 0.6, 23)).toEqual(snowCaps(land.range, 0.6, 23));
  });

  it('moves a path text up by whole commands', () => {
    expect(shiftPath('M0 0Q1 -2 3.5 4L5 6Z', -2)).toBe('M0 -2Q1 -4 3.5 2L5 4Z');
    expect(shiftPath('M10 20C1 2 3 4 5 6Z', 1)).toBe('M10 21C1 3 3 5 5 7Z');
  });

  it('makes a white copy of every tree, moved up, from the tree own shapes', () => {
    for (const tree of TREES.filter((t) => t.species !== 'shrub').slice(0, 14)) {
      const picture =
        tree.species.startsWith('spruce') || tree.species === 'pine'
          ? treePictures(tree.species, tree.seed)[0]
          : trunkPicture(tree.species, tree.seed);
      const snow = snowUnder(picture, 2, 1.5);
      expect(snow.ops.length).toBeGreaterThan(0);
      expect(snow.y).toBeLessThan(picture.y);
      expect(snow.height).toBeGreaterThan(picture.height);
      for (const op of snow.ops) expect(op.fill ?? op.stroke).toBe(SNOW.bright);
      for (const op of snow.ops.filter((o) => o.t === 'path')) {
        expect(op.d).not.toMatch(/NaN|undefined/);
        expect(op.d).toMatch(/^[MLQCZ0-9 .\-e]+$/);
      }
    }
    expect(crownPicture('dogwood', 41, 1).ops.length).toBeGreaterThan(0);
  });

  it('has floes that appear one by one as the ice forms, near the shore', () => {
    const floes = floesOf(5101, 700);
    expect(floes.length).toBeGreaterThanOrEqual(12);
    expect(floesOf(5101, 700)).toEqual(floes);
    for (const f of floes) {
      expect(f.dy).toBeGreaterThan(5);
      expect(f.dy).toBeLessThan(140);
      expect(f.rx).toBeGreaterThan(f.ry);
      expect(f.order).toBeGreaterThanOrEqual(0);
      expect(f.order).toBeLessThan(1.01);
    }
    expect(new Set(floes.map((f) => f.order)).size).toBe(floes.length);
  });
});

describe('the dogwood blossom', () => {
  it('adds flowers to the dogwood only, and changes nothing without them', () => {
    const none = crownPicture('dogwood', 41, 1, undefined, 0);
    expect(crownPicture('dogwood', 41, 1)).toEqual(none);
    const half = crownPicture('dogwood', 41, 1, undefined, 0.5);
    const full = crownPicture('dogwood', 41, 1, undefined, 1);
    expect(half.ops.length).toBeGreaterThan(none.ops.length);
    expect(full.ops.length).toBeGreaterThan(half.ops.length);
    expect(full.ops.slice(0, none.ops.length)).toEqual(none.ops); // the leaves are the same under the flowers
    expect(crownPicture('dogwood', 41, 1, undefined, 1)).toEqual(full);
    expect(crownPicture('sugar', 11, 1, undefined, 1)).toEqual(crownPicture('sugar', 11, 1));
  });
});

describe('the fallen leaves', () => {
  it('lie under the trees on each bank and float near the shore, the same for a seed', () => {
    for (const [side, reach] of [
      ['left', 700],
      ['right', 760],
    ]) {
      const leaves = litterOf(5102, side, reach);
      expect(litterOf(5102, side, reach)).toEqual(leaves);
      expect(leaves.length).toBeGreaterThan(100);
      expect(leaves.some((l) => l.water)).toBe(true);
      expect(leaves.some((l) => !l.water)).toBe(true);
      for (const l of leaves) {
        expect(l.x).toBeGreaterThanOrEqual(0);
        expect(l.x).toBeLessThanOrEqual(reach + 60);
        expect(l.size).toBeGreaterThan(2);
        expect(l.tone).toBeGreaterThanOrEqual(0);
        expect(l.tone).toBeLessThan(4);
      }
      for (let i = 1; i < leaves.length; i++)
        expect(leaves[i].drop).toBeGreaterThanOrEqual(leaves[i - 1].drop);
    }
    expect(litterOf(5103, 'left', 700)).not.toEqual(litterOf(5102, 'left', 700));
    expect(makeRng(1).next()).toBeTypeOf('number');
  });
});

describe('the status line', () => {
  const world = (over = {}) => ({
    season: { name: 'autumn' },
    daylight: { phase: 'golden' },
    local: { hour: 18 },
    weather: { kind: 'rain', precipitation: 0.2 },
    snowCover: 0,
    ...over,
  });

  it('says the season, the time of day and the weather in a few words', () => {
    expect(statusLine(world())).toBe('Lake: autumn evening, light rain');
    expect(statusLine(world({ weather: { kind: 'rain', precipitation: 0.8 } }))).toBe(
      'Lake: autumn evening, rain',
    );
    expect(
      statusLine(
        world({
          season: { name: 'winter' },
          daylight: { phase: 'night' },
          weather: { kind: 'clear' },
          snowCover: 0.6,
        }),
      ),
    ).toBe('Lake: winter night, clear, snow lying');
    expect(
      statusLine(world({ weather: { kind: 'snow', precipitation: 0.3 }, snowCover: 0.6 })),
    ).toBe('Lake: autumn evening, light snow');
  });

  it('has a word for every phase and every kind of weather', () => {
    for (const phase of ['night', 'dawn', 'golden', 'day', 'dusk'])
      expect(dayWord(phase, 9)).toMatch(/^[a-z]+$/);
    expect(dayWord('day', 9)).toBe('morning');
    expect(dayWord('day', 14)).toBe('afternoon');
    for (const kind of ['clear', 'partly', 'cloudy', 'fog', 'drizzle', 'rain', 'snow', 'storm'])
      expect(weatherWord({ kind, precipitation: 0.1 })).toMatch(/^[a-z ]+$/);
  });
});
