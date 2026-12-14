import { describe, expect, it } from 'vitest';
import { config } from '../game/config.js';
import { makeRng } from '../../../shared/rng.js';
import {
  SCHEMA_VERSION,
  createLocalRepository,
  migrate,
  repairState,
} from '../game/repo/LocalTankRepository.js';

const H = 60 * 60 * 1000;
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

  // Also covers the economy at the drop: a flake that was dropped (fed) just before quitting is neither lost nor fed twice.
  it('gives the same state after a reload', async () => {
    const first = setup();
    await first.repo.load();
    const fishId = first.repo.getState().fish[0].id;
    first.repo.feed(fishId);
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

  // DEC-120: food is no longer collected. A record of an older build has floatingPellets, pelletsUpdatedAt and a stash in
  // its tank; they go without a message, and the fish and their growth stay.
  it('loads a record from before DEC-120: the three pellet fields go quietly and the fish stay', async () => {
    const first = setup();
    await first.repo.load();
    const fishId = first.repo.getState().fish[0].id;
    first.repo.dev.setPoints(fishId, 300);
    const old = structuredClone(first.storage.box.result.data);
    Object.assign(old.state.tank, { floatingPellets: 7, pelletsUpdatedAt: T0, stash: 12 });
    const storage = fakeStorage({ status: 'ok', data: old });
    const { repo } = setup({ storage });
    await repo.load();
    expect(repo.status).toEqual({ source: 'saved', problem: null, fixes: [] });
    for (const gone of ['floatingPellets', 'pelletsUpdatedAt', 'stash']) {
      expect(repo.getState().tank).not.toHaveProperty(gone);
    }
    expect(repo.getState().fish.find((f) => f.id === fishId).growthPoints).toBe(300);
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
    repo.feed(repo.getState().fish[0].id);
    expect(storage.box.saves).toHaveLength(0);
    expect(storage.box.result.data.schemaVersion).toBe(99);
  });
});

describe('actions', () => {
  it('save after every successful action and not after a refused one', async () => {
    const { repo, storage } = setup();
    await repo.load();
    const before = storage.box.saves.length;
    expect(repo.feed(repo.getState().fish[0].id).ok).toBe(true);
    expect(storage.box.saves.length).toBe(before + 1);
    expect(repo.feed('nobody').ok).toBe(false);
    expect(storage.box.saves.length).toBe(before + 1);
  });

  it('notify the subscribers once per change, saying what changed', async () => {
    const { repo } = setup();
    await repo.load();
    const events = [];
    const stop = repo.subscribe((event) => events.push(event));
    const fishId = repo.getState().fish[0].id;
    repo.feed(fishId);
    repo.feed('nobody');
    repo.dev.addFish();
    expect(events).toEqual([{ type: 'feed', fishId, pointsAfter: 20 }, { type: 'dev' }]);
    stop();
    repo.feed(fishId);
    expect(events).toHaveLength(2);
  });
});

describe('tick', () => {
  it('lets a meal age out after 24 hours', async () => {
    const { repo, clock } = setup();
    await repo.load();
    const id = repo.getState().fish[0].id;
    repo.feed(id);
    clock.time += 12 * H;
    repo.feed(id);
    expect(repo.canEat(id)).toBe(false);
    expect(repo.feed(id)).toEqual({ ok: false, reason: 'enough_today' });
    clock.time += 12 * H;
    expect(repo.tick()).toBe(true); // the first meal has aged out
    expect(repo.canEat(id)).toBe(true);
    expect(repo.getState().fish[0].mealsAt).toHaveLength(1);
  });
});

describe('repairState and migrate', () => {
  const good = () => ({
    localPlayerId: 'p',
    tank: {
      totalFed: 0,
      decorSeed: 5,
      hintShown: false,
    },
    fish: [
      {
        id: 'a',
        species: 'clownfish',
        seed: 1,
        growthPoints: 120,
        mealsAt: [],
        lastFedAt: null,
        createdAt: T0,
      },
    ],
  });
  const repair = (state) =>
    repairState(state, { config, speciesIds, now: T0 + 1, rng: makeRng(3) });

  it('leaves a good state as it is', () => {
    expect(repair(good())).toEqual({ state: good(), fixes: [] });
  });

  it('loads a record saved before DEC-71: name, fullness and its time stamp go quietly, no meals are counted', () => {
    const state = good();
    delete state.fish[0].mealsAt;
    Object.assign(state.fish[0], { name: 'Bubbles', fullness: 2, fullnessUpdatedAt: T0 });
    const result = repair(state);
    expect(result.fixes).toEqual([]);
    expect(result.state).toEqual(good());
    for (const old of ['name', 'fullness', 'fullnessUpdatedAt']) {
      expect(old in result.state.fish[0]).toBe(false);
    }
  });

  it('loads a record saved with eggs (DEC-124): eggsClaimed goes quietly and hatched fish stay', () => {
    const state = good();
    state.tank.eggsClaimed = 2;
    state.fish = Array.from({ length: 8 }, (_, i) => ({ ...state.fish[0], id: `f${i}` }));
    const result = repair(state);
    expect(result.fixes).toEqual([]);
    expect('eggsClaimed' in result.state.tank).toBe(false);
    expect(result.state.fish).toHaveLength(8);
  });

  it('clamps counts into their caps and fills missing values, keeping the fish', () => {
    const cases = [
      [(s) => (s.tank.totalFed = -1), (r) => r.tank.totalFed === 0],
      [(s) => (s.fish[0].mealsAt = [1, 2, 3]), (r) => r.fish[0].mealsAt.length === 2],
      [(s) => (s.fish[0].mealsAt = 'x'), (r) => r.fish[0].mealsAt.length === 0],
      [(s) => (s.fish[0].mealsAt = [T0, 'x']), (r) => r.fish[0].mealsAt.length === 1],
      [(s) => (s.fish[0].growthPoints = 1.5), (r) => r.fish[0].growthPoints === 1],
      [(s) => delete s.fish[0].createdAt, (r) => r.fish[0].createdAt === T0 + 1],
      [(s) => delete s.tank.decorSeed, (r) => Number.isInteger(r.tank.decorSeed)],
      [(s) => delete s.localPlayerId, (r) => /^[0-9a-f]{32}$/.test(r.localPlayerId)],
    ];
    for (const [mutate, check] of cases) {
      const state = good();
      mutate(state);
      const result = repair(state);
      expect(result.fixes.length, String(mutate)).toBeGreaterThan(0);
      expect(check(result.state), String(mutate)).toBe(true);
      expect(result.state.fish[0]).toMatchObject({ id: 'a', growthPoints: expect.any(Number) });
    }
  });

  it('a fish of a retired species (tetra, guppy; DEC-120) keeps its growth and gets one of the reef species', () => {
    for (const old of ['tetra', 'guppy']) {
      const state = good();
      state.fish[0].species = old;
      state.fish[0].growthPoints = 250;
      const { state: fixed } = repair(state);
      expect(speciesIds).toContain(fixed.fish[0].species);
      expect(fixed.fish[0].growthPoints).toBe(250);
    }
  });

  it('gives a fish of a species that no longer exists a known one, with its growth', () => {
    const state = good();
    state.fish[0].species = 'shark';
    const { state: fixed, fixes } = repair(state);
    expect(speciesIds).toContain(fixed.fish[0].species);
    expect(fixed.fish[0]).toMatchObject({ id: 'a', growthPoints: 120 });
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
    expect(refilled.fish.every((f) => f.growthPoints === 0)).toBe(true);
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
