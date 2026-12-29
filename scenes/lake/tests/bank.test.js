import { describe, expect, it } from 'vitest';
import { shiftedDays } from '../../../shared/year.js';
import {
  BLADE,
  FLOWERS,
  KINDS,
  clumpsOf,
  flowerPicture,
  reedHeadPicture,
  reedStems,
  reedTip,
  tuftPicture,
} from '../art/bank.js';
import { landscape } from '../art/landscape.js';
import { tuftColour } from '../art/palette.js';
import { landLookAt } from '../game/year.js';

describe('the tufts along the banks', () => {
  it('are the same for the same kind and variant, and differ between variants', () => {
    for (const kind of Object.keys(KINDS)) {
      expect(tuftPicture(kind, 1)).toEqual(tuftPicture(kind, 1));
      expect(tuftPicture(kind, 1)).not.toEqual(tuftPicture(kind, 2));
    }
  });

  it('grow taller from grass to tall grass to reeds, which are tinted by the season all over', () => {
    const height = (kind) => tuftPicture(kind, 0).height;
    expect(height('grass')).toBeLessThan(height('tall'));
    expect(height('tall')).toBeLessThan(height('reed'));
    // the brown heads are not in the tinted picture: a season's green would turn them near black
    expect(JSON.stringify(tuftPicture('reed', 0).ops)).not.toContain('#56361f');
    expect(tuftPicture('grass', 0).ops.every((op) => op.t === 'path' && op.fill === BLADE)).toBe(
      true,
    );
  });

  it('stand on the ground at x = 0, and keep their blades inside the picture', () => {
    for (const kind of Object.keys(KINDS)) {
      const p = tuftPicture(kind, 0);
      expect(p.x).toBeLessThan(0);
      expect(p.x + p.width).toBeGreaterThan(0);
      expect(p.y + p.height).toBeGreaterThanOrEqual(0);
    }
  });

  it('have flowers in four colours, on a stalk, each its own', () => {
    expect(FLOWERS).toHaveLength(4);
    for (let colour = 0; colour < FLOWERS.length; colour++) {
      const p = flowerPicture(colour, 0);
      expect(p.ops.some((op) => op.fill === FLOWERS[colour])).toBe(true);
      expect(p.ops[0].stroke).toBe(BLADE);
      expect(flowerPicture(colour, 0)).toEqual(p);
    }
  });
});

describe('where the clumps stand', () => {
  const reach = 690;
  const tipFrom = 560;
  const clumps = clumpsOf(4401, reach, tipFrom);

  it('are the same for a seed and do not go far past the tip of the bank', () => {
    expect(clumpsOf(4401, reach, tipFrom)).toEqual(clumps);
    expect(clumpsOf(4402, reach, tipFrom)).not.toEqual(clumps);
    expect(clumps.length).toBeGreaterThan(40);
    for (const c of clumps) {
      expect(c.x).toBeGreaterThan(-30);
      expect(c.x).toBeLessThan(reach + 80);
    }
  });

  it('hold every kind, with the reeds only at the tip by the water', () => {
    const kinds = new Set(clumps.map((c) => c.kind));
    for (const kind of ['grass', 'tall', 'reed', 'flower']) expect(kinds.has(kind)).toBe(true);
    for (const c of clumps.filter((c) => c.kind === 'reed'))
      expect(c.x).toBeGreaterThan(tipFrom - 40);
  });

  it('stand a few reeds in the shallows past the tip, their feet a little below the water line', () => {
    const wet = clumps.filter((c) => c.wet);
    expect(wet.length).toBeGreaterThan(2);
    for (const c of wet) {
      expect(c.kind).toBe('reed');
      expect(c.x).toBeGreaterThan(reach - 50);
      expect(c.drop).toBeGreaterThanOrEqual(4);
      expect(c.drop).toBeLessThanOrEqual(12);
    }
    expect(clumps.filter((c) => c.kind === 'reed' && !c.wet).length).toBeGreaterThan(3);
  });

  it('put a drift of flowers of one colour together, and leave the bank open between drifts', () => {
    const flowers = clumps.filter((c) => c.kind === 'flower').sort((a, b) => a.x - b.x);
    let same = 0;
    for (let i = 1; i < flowers.length; i++)
      if (flowers[i].colour === flowers[i - 1].colour) same++;
    expect(same).toBeGreaterThan(flowers.length * 0.4);
    // here and there: flowers cover a part of the bank, not all of it
    const bare = Math.floor(reach / 40) - new Set(flowers.map((f) => Math.floor(f.x / 40))).size;
    expect(bare).toBeGreaterThan(3);
  });

  it('stand on the face of the bank, and the sprigs dot all of it', () => {
    for (const c of clumps) {
      expect(c.drop).toBeGreaterThanOrEqual(0);
      expect(c.drop).toBeLessThan(25);
    }
    expect(clumps.filter((c) => c.kind === 'sprig').length).toBeGreaterThan(20);
    for (let i = 1; i < clumps.length; i++)
      expect(clumps[i].drop).toBeGreaterThanOrEqual(clumps[i - 1].drop);
  });
});

describe('the cattails of the bank', () => {
  it('have one to three heads of uneven heights, each with a spike, in their own picture', () => {
    for (const v of [0, 1, 2]) {
      const stems = reedStems(v);
      expect(stems.length).toBe(3 - v);
      for (let i = 1; i < stems.length; i++) expect(stems[i].h).toBeLessThan(stems[i - 1].h);
      const spikes = reedHeadPicture(v).ops.filter((op) => op.stroke);
      expect(spikes.length).toBe(stems.length);
    }
  });

  it('give a dragonfly the tip of the tallest head to stand on, above every leaf', () => {
    const numbers = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number);
    for (const v of [0, 1, 2]) {
      const tip = reedTip(v);
      const [x, y] = numbers(reedHeadPicture(v).ops.find((op) => op.stroke).d).slice(-2);
      expect(Math.abs(tip.x - x)).toBeLessThan(0.1);
      expect(Math.abs(tip.y - y)).toBeLessThan(0.1);
      const leaves = tuftPicture('reed', v).ops.flatMap((op) =>
        numbers(op.d).filter((_, i) => i % 2 === 1),
      );
      expect(tip.y).toBeLessThan(Math.min(...leaves));
    }
  });
});

describe('the size of the life along the banks', () => {
  it('keeps the reeds to about a fifth of a tree and the flowers small beside it', () => {
    // a tree of the lake stands 200 to 400 units high; a reed's tallest blade and a flower head are small beside that
    for (const v of [0, 1, 2]) {
      expect(-reedTip(v).y).toBeLessThan(70);
      expect(tuftPicture('tall', v).height).toBeLessThan(44);
      expect(flowerPicture(0, v).height).toBeLessThan(22);
      expect(flowerPicture(0, v).width).toBeLessThan(18);
    }
  });
});

describe('the tufts through the year', () => {
  const land = (day) => landLookAt(shiftedDays(day));

  it('bloom from late March, are at their best in May and gone by June, and not in winter', () => {
    expect(land(15).bloom).toBe(0);
    expect(land(70).bloom).toBe(0);
    expect(land(120).bloom).toBe(1);
    expect(land(196).bloom).toBe(0);
    expect(land(300).bloom).toBe(0);
  });

  it('are green in summer, straw in autumn, and the reeds stay straw all winter', () => {
    const summer = tuftColour('grass', { grow: 1, turn: 0 });
    const autumn = tuftColour('grass', { grow: 1, turn: 1 });
    expect(Number.parseInt(summer.slice(3, 5), 16)).toBeGreaterThan(
      Number.parseInt(summer.slice(1, 3), 16),
    );
    expect(Number.parseInt(autumn.slice(1, 3), 16)).toBeGreaterThan(
      Number.parseInt(autumn.slice(3, 5), 16) * 0.8,
    );
    expect(tuftColour('reed', { grow: 0, turn: 0 })).toBe(tuftColour('reed', { grow: 1, turn: 1 }));
    expect(tuftColour('reed', { grow: 1, turn: 0 })).not.toBe(
      tuftColour('reed', { grow: 1, turn: 1 }),
    );
  });
});

describe('the banks', () => {
  it('are uneven: they rise and dip along their length, not a straight slope', () => {
    const land = landscape();
    for (const bank of [land.right]) {
      const ys = bank.top.map(([, y]) => y);
      const turns = ys.slice(2).filter((y, i) => (y - ys[i + 1]) * (ys[i + 1] - ys[i]) < 0).length;
      expect(turns).toBeGreaterThan(5);
      expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(40);
    }
  });
});
