import { describe, expect, it } from 'vitest';
import species from '../data/species.json';
import { profiles } from '../view/fish3d/profiles.js';
import { skins } from '../view/fish3d/skins.js';
import { paletteFor } from '../view/palette.js';

describe('species data', () => {
  it('has the four species of the reef (DEC-120, DEC-179)', () => {
    expect(Object.keys(species).sort()).toEqual([
      'angelfish',
      'bluetang',
      'clownfish',
      'copperband',
    ]);
  });

  for (const [id, data] of Object.entries(species)) {
    describe(id, () => {
      it('has a shape and a skin', () => {
        expect(Object.keys(profiles)).toContain(id);
        expect(Object.keys(skins)).toContain(id);
      });

      it('has sane numbers', () => {
        expect(data.id).toBe(id);
        expect(data.mouth.x).toBeGreaterThan(0.3);
        expect(data.mouth.x).toBeLessThan(0.5);
        const [low, high] = data.depthRange;
        expect(low).toBeGreaterThanOrEqual(0.05);
        expect(high).toBeLessThanOrEqual(0.9);
        expect(high - low).toBeGreaterThan(0.4);
        expect(data.baseSpeed).toBeGreaterThan(10);
      });

      it('has a palette', () => {
        const keys = data.palette.accent ? ['accent', 'body', 'fin'] : ['body', 'fin'];
        expect(Object.keys(paletteFor(data, 1)).sort()).toEqual(keys);
      });
    });
  }

  it('the angelfish swims mid-water and slower than the clownfish, the blue tang is the quickest', () => {
    expect(species.angelfish.baseSpeed).toBeLessThan(species.clownfish.baseSpeed);
    expect(species.bluetang.baseSpeed).toBeGreaterThan(species.clownfish.baseSpeed);
    expect(species.angelfish.depthRange[0]).toBeGreaterThan(species.bluetang.depthRange[0]);
  });

  it('the full-colour species keep their hues: no hue shift, it is not tinted', () => {
    for (const id of ['clownfish', 'bluetang', 'copperband']) {
      expect(species[id].fixedColors).toBe(true);
      expect(paletteFor(species[id], 1)).toEqual(paletteFor(species[id], 999));
      expect(paletteFor(species[id], 1).body).toBe(0xffffff);
    }
    expect(paletteFor(species.angelfish, 1)).not.toEqual(paletteFor(species.angelfish, 999));
  });
});
