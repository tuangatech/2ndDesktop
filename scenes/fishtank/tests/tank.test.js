import { describe, expect, it } from 'vitest';
import { makeRng } from '../../../shared/rng.js';
import { createTank, DECOR_SEED, startFish } from '../game/tank.js';

const SPECIES = ['clownfish', 'bluetang', 'angelfish', 'copperband'];

describe('the starting fish (DEC-131)', () => {
  it('are six, the species in turn: two clownfish, two blue tangs, an angelfish and a copperband', () => {
    const fish = startFish(SPECIES);
    expect(fish.map((f) => f.species)).toEqual([...SPECIES, 'clownfish', 'bluetang']);
  });

  it('are always the same: ids, species and seeds', () => {
    expect(startFish(SPECIES)).toEqual(startFish(SPECIES));
    const fish = startFish(SPECIES);
    expect(new Set(fish.map((f) => f.id)).size).toBe(6);
    expect(new Set(fish.map((f) => f.seed)).size).toBe(6);
    for (const f of fish) {
      expect(Number.isInteger(f.seed)).toBe(true);
      expect(f.seed).toBeGreaterThan(0);
    }
    expect(Number.isInteger(DECOR_SEED)).toBe(true);
  });

  it('carry nothing but an id, a species and a seed: no age, no size, no hunger', () => {
    for (const f of startFish(SPECIES))
      expect(Object.keys(f).sort()).toEqual(['id', 'seed', 'species']);
  });

  it('do not depend on the random numbers of the host', () => {
    const one = createTank({ speciesIds: SPECIES, rng: makeRng(1) });
    const two = createTank({ speciesIds: SPECIES, rng: makeRng(2) });
    expect(one.getFish()).toEqual(two.getFish());
    expect(one.seed).toBe(two.seed);
  });
});

describe('the tank', () => {
  const make = () => createTank({ speciesIds: SPECIES, rng: makeRng(7) });

  it('shows the hint until the first flake, and says so once', () => {
    const tank = make();
    const events = [];
    tank.subscribe((event) => events.push(event.type));
    expect(tank.isHintShown()).toBe(false);
    tank.markHintShown();
    tank.markHintShown();
    expect(tank.isHintShown()).toBe(true);
    expect(events).toEqual(['hint']);
  });

  it('stops telling a listener that unsubscribed', () => {
    const tank = make();
    const events = [];
    const stop = tank.subscribe((event) => events.push(event.type));
    stop();
    tank.markHintShown();
    expect(events).toEqual([]);
  });

  it('lets the development helpers set, add and remove fish, and tells the listeners', () => {
    const tank = make();
    const events = [];
    tank.subscribe((event) => events.push(event.type));
    tank.dev.setFish([{ species: 'angelfish', seed: 9 }, { species: 'clownfish' }]);
    expect(tank.getFish().map((f) => [f.species, f.seed === 9])).toEqual([
      ['angelfish', true],
      ['clownfish', false],
    ]);
    const added = tank.dev.addFish({ species: 'bluetang' });
    expect(tank.getFish()).toHaveLength(3);
    expect(new Set(tank.getFish().map((f) => f.id)).size).toBe(3);
    tank.dev.removeFish(added.id);
    expect(tank.getFish()).toHaveLength(2);
    expect(events).toEqual(['dev', 'dev', 'dev']);
  });

  it('keeps the seed of the scenery when the fish change', () => {
    const tank = make();
    tank.dev.setFish([]);
    expect(tank.seed).toBe(DECOR_SEED);
  });
});
