// Game rules as pure functions: time and randomness are arguments, nothing here touches the browser,
// Electron or Node (plan section 5, so a server can run the same code in Phase 3).
//
// The state is { localPlayerId, tank, fish }. Every action returns { ok: true, state, ... } or
// { ok: false, reason }, and no state is ever changed in place. Times are epoch milliseconds.
import { config } from './config.js';

/** @typedef {'fry'|'juvenile'|'adult'} Stage */
/**
 * @typedef {object} Fish
 * @property {string} id
 * @property {string} species
 * @property {number} seed
 * @property {number} growthPoints
 * @property {number[]} mealsAt  epoch times of the meals in the last `meals.windowMs` (at most `meals.perFishPerDay`)
 * @property {number|null} lastFedAt
 * @property {number} createdAt
 */
/**
 * @typedef {object} Tank
 * @property {number} totalFed  meals fed in total
 * @property {number} eggsClaimed
 * @property {number} decorSeed
 * @property {boolean} hintShown
 */
/** @typedef {{localPlayerId: string, tank: Tank, fish: Fish[]}} TankState */

/** The stage is always derived from points and never stored. */
export function stageOf(points, cfg = config) {
  if (points >= cfg.growth.adultAt) return 'adult';
  if (points >= cfg.growth.juvenileAt) return 'juvenile';
  return 'fry';
}

/** Size as a fraction of the adult size: 50% at 0 points, 100% from 400 points, smooth in between. */
export function sizeOf(points, cfg = config) {
  const { fryScale, adultAt } = cfg.growth;
  const p = Math.min(Math.max(points, 0) / adultAt, 1);
  return fryScale + (1 - fryScale) * p;
}

/** The meals of the last window: a meal ages out `windowMs` after it was taken; one stamped later than now is dropped. */
export function recentMeals(fish, now, cfg = config) {
  const { windowMs } = cfg.meals;
  return fish.mealsAt.filter((at) => at <= now && now - at < windowMs);
}

/** The fish with the meals that have aged out removed (the same object when none has). */
export function settleFish(fish, now, cfg = config) {
  const recent = recentMeals(fish, now, cfg);
  return recent.length === fish.mealsAt.length ? fish : { ...fish, mealsAt: recent };
}

/** True when the fish has had no food for more than 36 hours; a never-fed fish counts from its creation. */
export function isDrowsy(fish, now, cfg = config) {
  return now - (fish.lastFedAt ?? fish.createdAt) > cfg.drowsy.afterMs;
}

/** True when the fish may take another meal: fewer than `perFishPerDay` meals in the last window (DEC-71). */
export function canEat(fish, now, cfg = config) {
  return recentMeals(fish, now, cfg).length < cfg.meals.perFishPerDay;
}

/** Eggs waiting: one for every 12 meals fed, minus the ones already hatched. */
export function eggsAvailable(tank, cfg = config) {
  return Math.max(0, Math.floor(tank.totalFed / cfg.eggs.pelletsPerEgg) - tank.eggsClaimed);
}

/** The whole state brought up to date with the clock: the meals that have aged out are removed. */
export function settleState(state, now, cfg = config) {
  return { ...state, fish: state.fish.map((fish) => settleFish(fish, now, cfg)) };
}

/**
 * Feeds a fish one meal (a flake of food; there is no stash, DEC-120). The economy is committed here. Fails with
 * `unknown_fish` or `enough_today` when the fish has had its meals for the last 24 hours.
 */
export function feed(state, fishId, now, cfg = config) {
  const settled = settleState(state, now, cfg);
  const index = settled.fish.findIndex((fish) => fish.id === fishId);
  if (index < 0) return { ok: false, reason: 'unknown_fish' };
  const fish = settled.fish[index];
  if (!canEat(fish, now, cfg)) return { ok: false, reason: 'enough_today' };
  const fed = {
    ...fish,
    mealsAt: [...fish.mealsAt, now],
    growthPoints: fish.growthPoints + cfg.growth.pointsPerPellet,
    lastFedAt: now,
  };
  const fishList = settled.fish.slice();
  fishList[index] = fed;
  return {
    ok: true,
    fish: fed,
    state: {
      ...settled,
      fish: fishList,
      tank: { ...settled.tank, totalFed: settled.tank.totalFed + 1 },
    },
  };
}

/** Hatches a waiting egg into `newFish` (built by the caller from the seeded generator). */
export function hatchEgg(state, newFish, now, cfg = config) {
  const settled = settleState(state, now, cfg);
  if (eggsAvailable(settled.tank, cfg) < 1) return { ok: false, reason: 'no_egg' };
  if (settled.fish.length >= cfg.eggs.maxFish) return { ok: false, reason: 'tank_full' };
  return {
    ok: true,
    fish: newFish,
    state: {
      ...settled,
      fish: [...settled.fish, newFish],
      tank: { ...settled.tank, eggsClaimed: settled.tank.eggsClaimed + 1 },
    },
  };
}

/** A random 32-character hex id. */
export const newId = (rng) =>
  Array.from({ length: 4 }, () => rng.int(0, 0xffffffff).toString(16).padStart(8, '0')).join('');

/** A new fry with its own seed. The species is random unless given. */
export function newFish(now, rng, speciesIds, species = rng.pick(speciesIds)) {
  return {
    id: newId(rng),
    species,
    seed: rng.int(1, 0x7fffffff),
    growthPoints: 0,
    mealsAt: [],
    lastFedAt: null,
    createdAt: now,
  };
}

/** The first-launch state: 4 fry (the first of a random species, the others not of the first one). */
export function newTankState(now, rng, speciesIds, cfg = config) {
  const first = rng.pick(speciesIds);
  const others = speciesIds.filter((id) => id !== first);
  const fish = [newFish(now, rng, speciesIds, first)];
  for (let i = 1; i < cfg.start.fish; i++) {
    fish.push(newFish(now, rng, speciesIds, others.length ? rng.pick(others) : first));
  }
  return {
    localPlayerId: newId(rng),
    tank: {
      totalFed: 0,
      eggsClaimed: 0,
      decorSeed: rng.int(1, 0x7fffffff),
      hintShown: false,
    },
    fish,
  };
}

/** What the tray menu and the HUD show, computed from the stored values and the clock. */
export function summarize(state, now, cfg = config) {
  const settled = settleState(state, now, cfg);
  const eaters = settled.fish.filter((fish) => canEat(fish, now, cfg)).length;
  const eggs = eggsAvailable(settled.tank, cfg);
  return {
    canFeed: eaters > 0,
    fishCount: settled.fish.length,
    eggs,
    eggReady: eggs > 0 && settled.fish.length < cfg.eggs.maxFish,
  };
}
