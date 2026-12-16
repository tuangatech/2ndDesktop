import { describe, expect, it } from 'vitest';
import { config } from '../game/config.js';
import { makeRng } from '../../../shared/rng.js';
import {
  SCHEMA_VERSION,
  createLocalRepository,
  migrate,
  repairState,
} from '../game/repo/LocalTankRepository.js';

const T0 = 1_790_000_000_000;
const speciesIds = ['clownfish', 'bluetang', 'angelfish'];

/** An in-memory stand-in for the main process: keeps the last record that was saved. */
function fakeStorage(initial = { status: 'missing' }) {
  const box = { result: initial, saves: [], copies: [] };
  return {
    box,
    load: async () => box.result,
    keepCopy: (record) => box.copies.push(structuredClone(record)),
    save(record) {
      box.saves.push(record);
      box.result = { status: 'ok', data: structuredClone(record) };
    },
  };
}

function setup({ storage = fakeStorage(), start = T0, seed = 1 } = {}) {
  const clock = { time: start, now: () => clock.time };
  const repo = createLocalRepository({
    storage,
    clock,
    rng: makeRng(seed),
    config,
    speciesIds,
  });
  return { repo, clock, storage };
}

describe('load', () => {
  it('starts a new tank when nothing was saved, and saves it at once', async () => {
    const { repo, storage } = setup();
    await repo.load();
    const state = repo.getState();
    expect(repo.status).toMatchObject({ source: 'new', problem: null });
    expect(state.fish).toHaveLength(6);
    expect(state.tank).not.toHaveProperty('stash');
    expect(storage.box.saves).toHaveLength(1);
    expect(storage.box.saves[0].schemaVersion).toBe(SCHEMA_VERSION);
  });

  it('gives the same state after a reload', async () => {
    const first = setup();
    await first.repo.load();
    first.repo.markHintShown();
    const saved = first.repo.getState();

    const second = setup({ storage: first.storage });
    await second.repo.load();
    expect(second.repo.status.source).toBe('saved');
    expect(second.repo.getState()).toEqual(saved);
  });

  it('starts a new tank when the record is damaged', async () => {
    const { repo } = setup({ storage: fakeStorage({ status: 'corrupt', movedTo: 'x' }) });
    await repo.load();
    expect(repo.status).toMatchObject({ source: 'new', problem: 'damaged' });
    expect(repo.getState().fish).toHaveLength(6);
  });

  it('treats a record of the wrong shape as damaged, and keeps a copy of it', async () => {
    const bad = { status: 'ok', data: { schemaVersion: 1, state: { fish: 'many' } } };
    const storage = fakeStorage(bad);
    const { repo } = setup({ storage });
    await repo.load();
    expect(repo.status.problem).toBe('damaged');
    expect(storage.box.copies).toEqual([bad.data]);
  });

  // The fields of older builds: pellets and a stash (DEC-120), eggs (DEC-124), growth and meals (DEC-125). They go
  // without a message, and every fish stays, the hatched ones included.
  it('loads a record of an older build: its old fields go quietly and the fish stay', async () => {
    const first = setup();
    await first.repo.load();
    for (let i = 0; i < 2; i++) first.repo.dev.addFish();
    const old = structuredClone(first.storage.box.result.data);
    const plain = structuredClone(old.state);
    Object.assign(old.state.tank, {
      floatingPellets: 7,
      pelletsUpdatedAt: T0,
      stash: 12,
      eggsClaimed: 2,
      totalFed: 31,
    });
    for (const fish of old.state.fish) {
      Object.assign(fish, {
        name: 'Bubbles',
        fullness: 2,
        fullnessUpdatedAt: T0,
        growthPoints: 120,
        mealsAt: [T0],
        lastFedAt: T0,
      });
    }
    const { repo } = setup({ storage: fakeStorage({ status: 'ok', data: old }) });
    await repo.load();
    expect(repo.status).toEqual({ source: 'saved', problem: null, fixes: [] });
    expect(repo.getState()).toEqual(plain);
    expect(repo.getState().fish).toHaveLength(8);
  });

  it('loads a clean record without repairs, copies or saves', async () => {
    const first = setup();
    await first.repo.load();
    const storage = fakeStorage(first.storage.box.result);
    const { repo } = setup({ storage });
    await repo.load();
    expect(repo.status).toEqual({ source: 'saved', problem: null, fixes: [] });
    expect(storage.box.copies).toHaveLength(0);
    expect(storage.box.saves).toHaveLength(0);
  });

  it('shows a fresh tank for a record from a newer version and never overwrites it', async () => {
    const newer = { status: 'ok', data: { schemaVersion: 99, state: { anything: true } } };
    const storage = fakeStorage(newer);
    const { repo } = setup({ storage });
    await repo.load();
    expect(repo.status.problem).toBe('newer');
    repo.markHintShown();
    repo.dev.addFish();
    expect(storage.box.saves).toHaveLength(0);
    expect(storage.box.result.data.schemaVersion).toBe(99);
  });
});

describe('changes', () => {
  it('save the first-launch hint once, and say what changed', async () => {
    const { repo, storage } = setup();
    await repo.load();
    const events = [];
    const stop = repo.subscribe((event) => events.push(event));
    const before = storage.box.saves.length;
    repo.markHintShown();
    repo.markHintShown();
    expect(storage.box.saves.length).toBe(before + 1);
    repo.dev.addFish();
    expect(events).toEqual([{ type: 'hint' }, { type: 'dev' }]);
    stop();
    repo.dev.addFish();
    expect(events).toHaveLength(2);
  });
});

describe('repairState and migrate', () => {
  const good = () => ({
    localPlayerId: 'p',
    tank: { decorSeed: 5, hintShown: false },
    fish: [{ id: 'a', species: 'clownfish', seed: 1, createdAt: T0 }],
  });
  const repair = (state) =>
    repairState(state, { config, speciesIds, now: T0 + 1, rng: makeRng(3) });

  it('leaves a good state as it is', () => {
    expect(repair(good())).toEqual({ state: good(), fixes: [] });
  });

  it('fills missing values, keeping the fish', () => {
    const cases = [
      [(s) => delete s.fish[0].createdAt, (r) => r.fish[0].createdAt === T0 + 1],
      [(s) => delete s.fish[0].seed, (r) => Number.isInteger(r.fish[0].seed)],
      [(s) => delete s.tank.decorSeed, (r) => Number.isInteger(r.tank.decorSeed)],
      [(s) => delete s.tank.hintShown, (r) => r.tank.hintShown === false],
      [(s) => delete s.localPlayerId, (r) => /^[0-9a-f]{32}$/.test(r.localPlayerId)],
    ];
    for (const [mutate, check] of cases) {
      const state = good();
      mutate(state);
      const result = repair(state);
      expect(result.fixes.length, String(mutate)).toBeGreaterThan(0);
      expect(check(result.state), String(mutate)).toBe(true);
      expect(result.state.fish[0].id).toBe('a');
    }
  });

  it('gives a fish of a retired species (tetra, guppy; DEC-120) one of the reef species', () => {
    for (const old of ['tetra', 'guppy']) {
      const state = good();
      state.fish[0].species = old;
      const { state: fixed } = repair(state);
      expect(speciesIds).toContain(fixed.fish[0].species);
      expect(fixed.fish[0]).toMatchObject({ id: 'a', seed: 1 });
    }
  });

  it('gives a fish of a species that no longer exists a known one', () => {
    const state = good();
    state.fish[0].species = 'shark';
    const { state: fixed, fixes } = repair(state);
    expect(speciesIds).toContain(fixed.fish[0].species);
    expect(fixed.fish[0].id).toBe('a');
    expect(fixes).toHaveLength(1);
  });

  it('drops only fish without a usable id, keeps every fish of a large tank, and never leaves the tank empty', () => {
    const state = good();
    state.fish.push({ ...state.fish[0] }, null, { ...state.fish[0], id: 'b' }); // a duplicate id, junk, a good one
    expect(repair(state).state.fish.map((f) => f.id)).toEqual(['a', 'b']);

    const many = good();
    many.fish = Array.from({ length: 9 }, (_, i) => ({ ...many.fish[0], id: `f${i}` }));
    expect(repair(many)).toMatchObject({ fixes: [] });
    expect(repair(many).state.fish).toHaveLength(9);

    const empty = good();
    empty.fish = [null];
    const { state: refilled } = repair(empty);
    expect(refilled.fish).toHaveLength(6);
  });

  it('gives up only when there is no tank at all', () => {
    for (const bad of [
      null,
      'x',
      { fish: [] },
      { tank: {}, fish: 'many' },
      { tank: null, fish: [] },
    ]) {
      expect(repair(bad)).toBe(null);
    }
  });

  it('migrate passes version 1 through and refuses newer and broken records', () => {
    const state = good();
    expect(migrate({ schemaVersion: 1, state })).toEqual({ ok: true, state });
    expect(migrate({ schemaVersion: 2, state })).toEqual({ ok: false, reason: 'newer' });
    expect(migrate({ schemaVersion: 0, state })).toEqual({ ok: false, reason: 'bad' });
    expect(migrate(null)).toEqual({ ok: false, reason: 'bad' });
    expect(migrate({ state })).toEqual({ ok: false, reason: 'bad' });
  });
});
