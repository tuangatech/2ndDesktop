import { describe, expect, it } from 'vitest';
import { newFish, newTankState, summarize } from '../game/rules.js';
import { makeRng } from '../../../shared/rng.js';

const T0 = 1_790_000_000_000;
const SPECIES = ['clownfish', 'bluetang', 'angelfish'];

describe('newTankState', () => {
  it('has 6 fish, two of each species (DEC-122)', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const state = newTankState(T0, makeRng(seed), SPECIES);
      expect(state.fish).toHaveLength(6);
      for (const id of SPECIES) expect(state.fish.filter((f) => f.species === id)).toHaveLength(2);
      expect(Object.keys(state.tank).sort()).toEqual(['decorSeed', 'hintShown']);
    }
  });

  it('gives each fish its own id and seed', () => {
    const state = newTankState(T0, makeRng(3), SPECIES);
    expect(state.fish[0].id).not.toBe(state.fish[1].id);
    expect(state.fish[0].seed).not.toBe(state.fish[1].seed);
  });
});

describe('newFish', () => {
  it('has no growth, meals or hunger to keep (DEC-125)', () => {
    const fish = newFish(T0, makeRng(1), SPECIES, 'bluetang');
    expect(Object.keys(fish).sort()).toEqual(['createdAt', 'id', 'seed', 'species']);
    expect(fish).toMatchObject({ species: 'bluetang', createdAt: T0 });
  });
});

describe('summarize', () => {
  it('counts the fish', () => {
    expect(summarize(newTankState(T0, makeRng(2), SPECIES))).toEqual({ fishCount: 6 });
  });
});
