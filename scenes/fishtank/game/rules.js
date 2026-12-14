// Game rules as pure functions: time and randomness are arguments, nothing here touches the browser,
// Electron or Node (plan section 5, so a server can run the same code in Phase 3). A fish does not grow and is
// never hungry (DEC-125), so the rules only make a tank and say what is in it.
//
// The state is { localPlayerId, tank, fish }. Times are epoch milliseconds.
import { config } from './config.js';

/**
 * @typedef {object} Fish
 * @property {string} id
 * @property {string} species
 * @property {number} seed
 * @property {number} createdAt
 */
/**
 * @typedef {object} Tank
 * @property {number} decorSeed
 * @property {boolean} hintShown
 */
/** @typedef {{localPlayerId: string, tank: Tank, fish: Fish[]}} TankState */

/** A random 32-character hex id. */
export const newId = (rng) =>
  Array.from({ length: 4 }, () => rng.int(0, 0xffffffff).toString(16).padStart(8, '0')).join('');

/** A new fish with its own seed. The species is random unless given. */
export function newFish(now, rng, speciesIds, species = rng.pick(speciesIds)) {
  return { id: newId(rng), species, seed: rng.int(1, 0x7fffffff), createdAt: now };
}

/** The first-launch state: `start.fish` fish, the species in turn (DEC-122), so each of them is in a new tank. */
export function newTankState(now, rng, speciesIds, cfg = config) {
  const fish = Array.from({ length: cfg.start.fish }, (_, i) =>
    newFish(now, rng, speciesIds, speciesIds[i % speciesIds.length]),
  );
  return {
    localPlayerId: newId(rng),
    tank: { decorSeed: rng.int(1, 0x7fffffff), hintShown: false },
    fish,
  };
}

/** What the tray menu and the diagnostics line show. */
export const summarize = (state) => ({ fishCount: state.fish.length });
