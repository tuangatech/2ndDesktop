// The contents of the tank, as pure data: six fish and the seed of the scenery, the same on every launch (DEC-131).
// Nothing is saved and nothing is read from a record: a fish does not grow, is never hungry, is never added or
// removed in play (DEC-124, DEC-125), so there is nothing to remember. No Pixi, no DOM, no Node here.
//
// A fish is { id, species, seed }. Its seed gives its colour variation and its character (curious or shy).

/** The seed of the scenery (the layout of rocks, corals and weeds, the crabs). */
export const DECOR_SEED = 1445371977;

/** The seeds of the six fish. The species take turns, so a tank has two clownfish, two blue tangs, an angelfish and a copperband butterflyfish (DEC-179), and always a clownfish. */
const FISH_SEEDS = [1269109905, 1062361741, 534020826, 1075728526, 1719045056, 366003556];

/** The fish of the tank: always the same ones. `speciesIds` is the list of `data/species.json`. */
export const startFish = (speciesIds) =>
  FISH_SEEDS.map((seed, i) => ({
    id: `fish-${i + 1}`,
    species: speciesIds[i % speciesIds.length],
    seed,
  }));

/**
 * @typedef {{id: string, species: string, seed: number}} Fish
 * @typedef {{type: 'hint'} | {type: 'dev'}} TankEvent  what changed, for a listener
 *
 * @param {{speciesIds: string[], rng: {int: (lo: number, hi: number) => number, pick: (list: string[]) => string}}} options
 *   `rng` only gives the seeds of fish that the development helpers add
 */
export function createTank({ speciesIds, rng }) {
  let fish = startFish(speciesIds);
  let nextId = fish.length + 1;
  let hintShown = false;
  const listeners = new Set();
  /** @param {TankEvent} event */
  const notify = (event) => listeners.forEach((listener) => listener(event));

  const make = ({ species, seed } = {}) => ({
    id: `fish-${nextId++}`,
    species: species ?? rng.pick(speciesIds),
    seed: seed ?? rng.int(1, 0x7fffffff),
  });

  return {
    /** The seed of the scenery. */
    seed: DECOR_SEED,
    /** @returns {Fish[]} */
    getFish: () => fish,

    /** The first-launch hint is shown until the first flake is dropped (once for each start of the app). */
    isHintShown: () => hintShown,
    markHintShown() {
      if (hintShown) return;
      hintShown = true;
      notify({ type: 'hint' });
    },

    /** Fires once per change; returns the function that stops listening. */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** Development and test helpers: they change the fish of the running tank and are never used in normal play. */
    dev: {
      /** Replaces the fish: [{ species, seed? }]. */
      setFish(list) {
        fish = list.map(make);
        notify({ type: 'dev' });
      },
      addFish(options = {}) {
        const added = make(options);
        fish = [...fish, added];
        notify({ type: 'dev' });
        return added;
      },
      removeFish(id) {
        fish = fish.filter((f) => f.id !== id);
        notify({ type: 'dev' });
      },
    },
  };
}
