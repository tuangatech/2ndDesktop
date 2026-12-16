// The Phase 1 repository: the tank state lives here, the rules in scenes/fishtank/game/rules.js change it, and every change
// is saved. Nothing here touches Electron or the disk: `storage` is { load(), save(record) }, which in the
// app talks to the main process and in tests is a fake.
import * as rules from '../rules.js';

export const SCHEMA_VERSION = 1;

const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** Fields that older builds saved and no rule reads any more. They are dropped without a message. */
const OLD_TANK = [
  'floatingPellets', // DEC-120: food is no longer collected
  'pelletsUpdatedAt',
  'stash',
  'eggsClaimed', // DEC-124
  'totalFed', // DEC-125: no growth, no meals
];
const OLD_FISH = [
  'name', // DEC-71
  'fullness',
  'fullnessUpdatedAt',
  'growthPoints', // DEC-125
  'mealsAt',
  'lastFedAt',
];

/**
 * Repairs a loaded state instead of throwing it away: losing the player's fish is the worst thing a save can do.
 * Missing values get a neutral default, and a fish of a species that no longer exists gets a species that does.
 * The fields of older builds (`OLD_TANK`, `OLD_FISH`) are dropped. Only a fish without a usable id is dropped.
 * Returns `{ state, fixes }`, where `fixes` lists what was changed (empty for a clean state), or null when there is
 * no tank to repair.
 * @param {unknown} state
 * @param {{config: object, speciesIds: string[], now: number, rng: {int: (lo: number, hi: number) => number}}} options
 */
export function repairState(state, { config, speciesIds, now, rng }) {
  if (!isObject(state) || !isObject(state.tank) || !Array.isArray(state.fish)) return null;
  const fixes = [];
  const time = (value, name) => {
    if (isNumber(value)) return value;
    fixes.push(`${name} missing`);
    return now;
  };

  const t = state.tank;
  const tank = {
    ...t,
    decorSeed: isNumber(t.decorSeed) ? t.decorSeed : rng.int(1, 0x7fffffff),
    hintShown: typeof t.hintShown === 'boolean' ? t.hintShown : false,
  };
  for (const old of OLD_TANK) delete tank[old];
  if (!isNumber(t.decorSeed)) fixes.push('decorSeed missing');
  if (typeof t.hintShown !== 'boolean') fixes.push('hintShown missing');

  const ids = new Set();
  const fish = [];
  for (const [i, f] of state.fish.entries()) {
    if (!isObject(f) || typeof f.id !== 'string' || f.id === '' || ids.has(f.id)) {
      fixes.push(`fish ${i} dropped`);
      continue;
    }
    ids.add(f.id);
    const seed = isNumber(f.seed) ? f.seed : rng.int(1, 0x7fffffff);
    if (!isNumber(f.seed)) fixes.push(`fish ${i} seed missing`);
    let species = f.species;
    if (!speciesIds.includes(species)) {
      species = speciesIds[Math.abs(Math.floor(seed)) % speciesIds.length];
      fixes.push(`fish ${i} species ${String(f.species).slice(0, 20)} -> ${species}`);
    }
    const kept = { ...f };
    for (const old of OLD_FISH) delete kept[old];
    fish.push({ ...kept, species, seed, createdAt: time(f.createdAt, `fish ${i} createdAt`) });
  }
  // A tank never has no fish (nothing removes one), so an empty list gets the first-launch fish.
  if (fish.length === 0) {
    fish.push(...rules.newTankState(now, rng, speciesIds, config).fish);
    fixes.push('no fish: first-launch fish added');
  }
  let localPlayerId = state.localPlayerId;
  if (typeof localPlayerId !== 'string' || localPlayerId === '') {
    localPlayerId = rules.newId(rng);
    fixes.push('localPlayerId missing');
  }
  return { state: { ...state, localPlayerId, tank, fish }, fixes };
}

/**
 * Brings an old record up to the current format. Only version 1 exists, so this is the place later phases
 * extend: add one step per version. Returns `{ ok: true, state }`, `{ ok: false, reason: 'newer' }` for a record
 * written by a newer app (it must not be overwritten) or `{ ok: false, reason: 'bad' }`.
 */
export function migrate(record) {
  if (!record || typeof record !== 'object' || !Number.isInteger(record.schemaVersion)) {
    return { ok: false, reason: 'bad' };
  }
  if (record.schemaVersion > SCHEMA_VERSION) return { ok: false, reason: 'newer' };
  if (record.schemaVersion < 1) return { ok: false, reason: 'bad' };
  const state = record.state;
  // (version 1 is current; later versions add `if (record.schemaVersion < 2) { state = ... }` here)
  return { ok: true, state };
}

/**
 * `storage.keepCopy(record)`, when given, stores a copy of a record that had to be repaired or replaced, so the
 * original is never lost (it is the only copy once the next save has replaced the backup).
 * @param {{storage: {load: () => Promise<{status: string, data?: object}>, save: (record: object) => void,
 *                    keepCopy?: (record: object) => void},
 *          clock: {now: () => number}, rng: ReturnType<typeof import('../../../../shared/rng.js').makeRng>,
 *          config: typeof import('../config.js').config, speciesIds: string[]}} options
 */
export function createLocalRepository({ storage, clock, rng, config, speciesIds }) {
  /** @type {import('../rules.js').TankState | null} */
  let state = null;
  let readOnly = false;
  /** @type {{source: 'saved'|'new', problem: null|'damaged'|'newer'|'repaired', fixes: string[]}} */
  const status = { source: 'new', problem: null, fixes: [] };
  const listeners = new Set();
  /** @param {import('./TankRepository.js').TankEvent} event */
  const notify = (event) => listeners.forEach((listener) => listener(event));

  const persist = () => {
    if (readOnly) return;
    storage.save({ schemaVersion: SCHEMA_VERSION, savedAt: clock.now(), state });
  };
  /** The development helpers change the fish through this: save, then tell the listeners. */
  const apply = (next) => {
    state = next;
    persist();
    notify({ type: 'dev' });
  };
  const startNew = (problem = null) => {
    state = rules.newTankState(clock.now(), rng, speciesIds, config);
    status.source = 'new';
    status.problem = problem;
    persist();
  };

  const repository = {
    /** Where the state came from and what went wrong; `fixes` lists what a repair changed. */
    status,

    async load() {
      const loaded = await storage.load();
      if (loaded.status === 'missing') return startNew();
      if (loaded.status === 'corrupt') return startNew('damaged');
      const migrated = migrate(loaded.data);
      if (!migrated.ok && migrated.reason === 'newer') {
        // A newer app wrote this record: show a fresh tank for now but never overwrite the record.
        readOnly = true;
        return startNew('newer');
      }
      const repaired = migrated.ok
        ? repairState(migrated.state, { config, speciesIds, now: clock.now(), rng })
        : null;
      if (!repaired) {
        storage.keepCopy?.(loaded.data);
        return startNew('damaged');
      }
      state = repaired.state;
      status.source = 'saved';
      status.fixes = repaired.fixes;
      status.problem = repaired.fixes.length ? 'repaired' : null;
      if (repaired.fixes.length) {
        storage.keepCopy?.(loaded.data);
        persist();
      }
    },

    getState: () => state,
    getFish: () => state.fish,
    getSummary: () => rules.summarize(state),

    markHintShown() {
      if (state.tank.hintShown) return;
      state = { ...state, tank: { ...state.tank, hintShown: true } };
      persist();
      notify({ type: 'hint' });
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** Development and test helpers. They are not part of the interface and never run in normal play. */
    dev: {
      /** Stops saving, so a measurement run cannot overwrite a real record. */
      freeze() {
        readOnly = true;
      },
      /** Replaces the fish: [{ species, seed? }]. */
      setFish(list) {
        const now = clock.now();
        const fish = list.map(({ species, seed }) => ({
          ...rules.newFish(now, rng, speciesIds, species),
          ...(seed === undefined ? {} : { seed }),
        }));
        return apply({ ...state, fish });
      },
      addFish({ species, seed } = {}) {
        const fish = {
          ...rules.newFish(clock.now(), rng, speciesIds, species),
          ...(seed === undefined ? {} : { seed }),
        };
        apply({ ...state, fish: [...state.fish, fish] });
        return fish;
      },
      removeFish(id) {
        apply({ ...state, fish: state.fish.filter((f) => f.id !== id) });
      },
    },
  };
  return repository;
}
