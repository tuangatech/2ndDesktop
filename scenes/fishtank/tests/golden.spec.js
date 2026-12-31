import { expect, test } from '@playwright/test';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { seededRandomScript } from '../../../scripts/seeded-random.mjs';
import { launch } from '../../../tests/e2e/helpers.js';

// The golden state hash: the gate for moving the tank into `scenes/fishtank/` (Step 1). With a
// fixed seed, the manual clock and a seeded Math.random, a scripted session is run (drop three flakes, Feed
// fish, six hours pass) and the scene is stepped 900 more times (30 seconds of
// 1/30). Two hashes are taken: one of the tank's contents (the fish and the scenery seed) and the actions' results and
// one of the whole scene graph (the PixiJS type, position, scale, rotation, alpha and visibility
// of every node, rounded to 0.01). A change that is meant to alter the look or the numbers of the tank changes the
// hashes: run
//   GOLDEN_UPDATE=1 npx playwright test scenes/fishtank/tests/golden.spec.js
// and paste the printed values below in the same commit, saying why. A move of files or a change of the host must
// not change them. If a hash fails for no reason you know, GOLDEN_DUMP=run1.json and then run2.json write what was
// hashed, so the two runs can be compared.
const STEPS = 900;
const GOLDEN = {
  // 2026-11-28 (DEC-71, fish have no names): the state hash changed from 784820e6e804d032 because every fish lost its
  // `name: null` field. Checked: putting `name: null` back after `seed` in the dump of a run gives the old hash exactly.
  // The graph hash did not move.
  // 2026-11-28 (DEC-71, no fullness): the state hash changed again, from 7be7c96f8e2607bc to ed0f26e9232cd6f0. Checked with
  // GOLDEN_DUMP on both builds: the two dumps are identical once the keys fullness, fullnessUpdatedAt, mealsAt, hungry,
  // allFull and canFeed are removed from them, and the scene graph is identical. The time stamps of the meals (mealsAt)
  // are in TIME_KEYS below, because they follow the real clock.
  // 2026-12-08 (DEC-120, the reef fish): the state hash changed to e5590c3f61a69d97 on purpose: the species are now
  // clownfish, bluetang and angelfish (their ids are in the state), still three species, so the draws of the random
  // numbers are the same.
  // 2026-12-08 (DEC-120, flakes): the state hash changed again, to e6de8638a5ff93ac, on purpose: 4 fry at the start, a tank
  // without floatingPellets, pelletsUpdatedAt and stash, and a script that no longer collects pellets.
  // 2026-12-13 (DEC-122): the state hash changed to de7c6d07418bdf12 on purpose: a new tank has 6 fry, two of each species,
  // and no random draw picks their species any more. The graph hash moved with it (two more fish).
  // 2026-12-14 (DEC-125, no growth and no hunger): the state hash changed from ac00345db0cbcb16 and the graph hash from
  // 30b4a4f4ac93da84, on purpose. Checked with GOLDEN_DUMP on both builds: without the keys growthPoints, totalFed,
  // canFeed and feeding the two states are identical, and the graph has the same 124 nodes in the same tree; only their
  // places and sizes differ (every fish is adult size, and the script's Feed everyone is now Feed fish).
  // 2026-12-16 (DEC-131, the tank is always the same and saves nothing): the state hash changed from 21d674908825aabc, on
  // purpose, because the hashed state is now the tank's contents ({ seed, fish }: id, species, seed) in place of the
  // record (localPlayerId, tank, fish with createdAt); the fish and the seeds are the ones this script has always
  // started with. The graph hash did not move: the same scene, drawn the same way.
  // 2026-12-21 (DEC-179, the copperband): the state hash changed from eaff54fe3d17a7d4 to cce83c8e756e5375 on purpose: the
  // tank's fish are now two clownfish, two blue tangs, an angelfish and a copperband (the second angelfish is gone).
  state: 'cce83c8e756e5375',
  // 2026-11-22: the graph hash changed (the state hash did not) when the far reef (scenes/fishtank/backdrop.js) and the
  // back-row haze layer were added: more nodes under `background` and `water`, and the back decor has no alpha of its own.
  // 2026-12-08 (DEC-120, the reef): the graph hash changed to f12ac19f6feccc86 on purpose and the state hash did not: the
  // far reef is now grey sprites (scenes/fishtank/view/backdrop.js) in place of three drawn ridges, so `background` has other
  // children. Nothing else in the graph moved.
  // The same step moved the graph hash again, to e7482a3448d17e96: the new species have two layers, not three.
  // 2026-12-08 (DEC-120, the crab): the graph hash changed again, to 538e48bc8de86b64, and the state hash did not: a layer
  // for the crabs and one or two crab sprites (placed and moved from the seed, not from the clock) are in the graph.
  // The graph hash changed to 5a4f5ea0cb813d32: 4 fish, no floating pellets, a flake in place of the pellet picture, no
  // stash counter. The script now stops the tank's clock (see snapshot) so that the order of the meals is the same every run.
  // 2026-12-08 (DEC-120): that script still let the meals tie on the real clock under load (Date.now is not what the host clock
  // reads), so the graph hash was 5a4f5ea0cb813d32 or 5920f5b3bdb15e9f from run to run. The script now stops the host clock
  // (setSpeed(0)); the graph hash is aff261bf15a965e9 in 40 runs out of 40 with 4 workers at once, the state hash did not move.
  // 2026-12-13 (DEC-121, the 3D fish and the stingray): the graph hash changed to 1bf3df525c908f8c on purpose: a fish is one
  // mesh in a container where it was a container of two or three rope meshes, and the stingray and its shadow are new. The
  // state hash did not move.
  // 2026-12-13 (DEC-121, step 7): the graph hash changed to 513efd8577dc05ee on purpose: the light on the sand and the
  // shafts are two new meshes, each in a container. The state hash did not move.
  // 2026-12-13 (DEC-122): the graph hash changed to 4e49d6cda6af984f on purpose: the stingray swims up into the water, so
  // it is at another place at the end of the script. The state hash did not move.
  // 2026-12-13 (DEC-122): the graph hash changed to 141260ef3a6bf529 on purpose: a crab is a container with its shadow and
  // one mesh, where it was a sprite. The state hash did not move.
  // 2026-12-13 (DEC-122): the graph hash changed to 7837250297b94b4e on purpose: the crab is smaller, farther back on
  // the sand, and the stingray is added after it, so it is drawn in front. The state hash did not move.
  // 2026-12-13 (DEC-124, no eggs): the state hash changed from de7c6d07418bdf12 and the graph hash from 7837250297b94b4e, on
  // purpose. Checked with GOLDEN_DUMP on both builds: without the keys eggsClaimed, eggs and eggReady the two states are
  // identical, and the only node gone from the graph is the empty egg container (its parent has one child less).
  // 2026-12-17 (DEC-123, the 3D rock is the tank, the owner's yes): the graph hash changed from 264bc28240883d1a to
  // 34ccd62734c51d12 on purpose, re-recorded three times with the same result: the flat decor, the far reef and the haze
  // layer are gone and the rock, its shadows and the 3D bubbles are in the graph (57 nodes). The state hash did not move.
  // 2026-12-21 (DEC-177, the fish keep apart in depth and keep out of the stone): the graph hash changed from
  // 34ccd62734c51d12 to a7fef37d6f0e6ac4 on purpose, the same three times. Checked with GOLDEN_DUMP on both builds: the
  // same 57 nodes in the same tree and the state hash equal; only the 12 nodes of the six fish differ (a fish's place and
  // the size its depth gives it), because the fish now move in depth and in the plane in other ways.
  // 2026-12-21 (DEC-179, the copperband): the graph hash changed from 34ccd62734c51d12 to 2600a2d2e41639b7 on purpose: one of
  // the six fish is another species, so its mesh is another size and the fish swim to other places.
  // 2026-12-22 (DEC-179 on top of DEC-177 and DEC-178, recorded again on Windows after `main` was merged into the branch; the owner
  // said yes to re-pinning it for this branch): the graph hash is bb436496fc52bb75, the same three times; the state hash is the
  // one of the line above and did not move with the merge.
  // 2026-12-26 (DEC-195, the fish use the whole tank): the graph hash changed from bb436496fc52bb75 to f4ceabe396f6ad48 on
  // purpose, the same three times on Windows, with the owner's yes: the fish wander to other places, so they are elsewhere at
  // the end of the script. The state hash did not move.
  // 2026-12-26 (DEC-197, a fish feeds on the sand): the graph hash changed from f4ceabe396f6ad48 to b637ff758aa852fe on
  // purpose, the same three times on Windows; the owner said yes to the step knowing it would move: the scene has a new
  // container for the puffs of sand with their pooled shapes, and a fish goes down to the sand during the script. The state
  // hash did not move.
  // 2026-12-26 (DEC-198, a bigger stingray and smaller crabs, before the corals): the graph hash changed from f4ceabe396f6ad48 to
  // a24dd01239f8ca0e on purpose, the same three times on Windows, with the owner's yes: the two have another size and place.
  // The state hash did not move.
  // 2026-12-26 (DEC-197 and DEC-198 together, `main` merged into the stingray branch): the graph hash is 88e40e372b922639, the
  // same three times on Windows; the state hash did not move.
  // 2026-12-26 (DEC-199, no fish through the weeds and sponges): the graph hash changed from a24dd01239f8ca0e to
  // 17bce2fe578c4167 on purpose, the same three times on Windows: the fish go round more, so they are elsewhere. The state
  // hash did not move.
  // 2026-12-26 (DEC-199 on top of DEC-197 and DEC-198, the stingray branch merged in): the graph hash is 570be5177a90fca4, the same
  // three times on Windows; the state hash did not move.
  // 2026-12-28 (DEC-228, the stingray noses along the sand and digs itself in): the graph hash changed from
  // 570be5177a90fca4 to f5bbbcf1b5bb8bf3 on purpose, the same three times on Windows, with the owner's yes: the
  // stingray does other things and the sand puff pools are larger. The state is unchanged.
  graph: 'f5bbbcf1b5bb8bf3',
};

const snapshot = `(steps) => {
  const { fishtank, scene, tank, clock } = window.__scene;
  // The tank's clock stands still during the script (speed 0; adding to clock.offset still jumps it). Meals now come within
  // the same millisecond in a run, and the fish that has waited longest is chosen by their time stamps, so with a running
  // clock a tie in one run and none in the next made the order of the meals, and the graph, differ (DEC-120).
  // Replacing Date.now does not help: the host clock keeps its own reference to the wall clock.
  clock.setSpeed(0);
  const step = (seconds) => {
    for (let t = 0; t < seconds; t += 1 / 30) fishtank.update(1 / 30);
  };
  // A scripted session first, so that feeding is touched, not only the swimming: drop three
  // flakes, Feed fish, let six hours pass.
  const trace = {};
  step(3);
  const { width, height } = scene.layout;
  trace.drops = [0.3, 0.5, 0.7].map((fx) => scene.dropAt(width * fx, height * 0.3).ok);
  step(10);
  scene.feedFish();
  step(60);
  clock.offset += 6 * 60 * 60 * 1000;
  step(5);
  trace.summary = { fishCount: tank.getFish().length };
  step(5);
  step(steps);
  const r = (v) => Math.round(v * 100) / 100;
  const graph = [];
  const walk = (node, depth) => {
    // renderPipeId is the stable PixiJS type of a node ('sprite', 'graphics', 'mesh', ...; a plain container has none).
    // constructor.name is not: in the built app it is the minifier's name and changes with any code in the bundle.
    graph.push([depth, node.renderPipeId ?? 'container', r(node.x), r(node.y), r(node.scale.x), r(node.scale.y),
      r(node.rotation), r(node.alpha), node.visible ? 1 : 0, node.children.length]);
    for (const child of node.children) walk(child, depth + 1);
  };
  walk(scene.root, 0);
  // Whole numbers are compared exactly; floats are rounded to 0.01.
  const strip = (value) => {
    if (Array.isArray(value)) return value.map(strip);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, strip(v)]));
    }
    return typeof value === 'number' ? r(value) : value;
  };
  return { graph, state: { tank: strip({ seed: tank.seed, fish: tank.getFish() }), trace: strip(trace) } };
}`;

const sha = (value) =>
  crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);

// The scripted session is one call that blocks the page: a few seconds, but far longer on a busy computer or with the
// window behind others. The app's hang watch (app/main/page-watch.js, DEC-74) ends a page that does not answer, which the
// test sees as "Target crashed", so this app asks every few minutes instead, and the test has longer.
test('the tank after a scripted session has the same state and scene graph as before (golden hash)', async () => {
  test.slow();
  const { page, close } = await launch({ env: { DESKTOP2_TEST_WATCH_MS: '180000' } });
  try {
    // The seeded random numbers must be there before the page starts, so the page is started again.
    await page.addInitScript(seededRandomScript());
    await page.reload();
    await page.waitForFunction(() => window.__ready === true);
    const out = await page.evaluate(`(${snapshot})(${STEPS})`);
    const actual = { state: sha(out.state), graph: sha(out.graph) };
    // To see what differs between two runs: GOLDEN_DUMP=run1.json, then again with run2.json, and compare the files.
    if (process.env.GOLDEN_DUMP)
      fs.writeFileSync(process.env.GOLDEN_DUMP, JSON.stringify(out, null, 1));
    if (process.env.GOLDEN_UPDATE) {
      console.log(`GOLDEN = ${JSON.stringify(actual)} (${out.graph.length} nodes)`);
      return;
    }
    expect(actual).toEqual(GOLDEN);
  } finally {
    await close();
  }
});
