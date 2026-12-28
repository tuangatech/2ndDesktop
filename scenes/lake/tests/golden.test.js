import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { SEED, landscape } from '../art/landscape.js';
import { TREES, treePictures } from '../art/trees.js';

// The golden hash of the lake's still picture (step 1g): a hash of the picture operations of every tree, and of every line and
// bank of the land, at their fixed seeds. The operations are plain data (a path's text, a fill, a width), rounded when they are
// made, so the same code gives the same hash on every machine. A change that is meant to alter the look changes a hash: run this
// file, read the new value from the failure and paste it below in the same commit, saying why in the comment. A move of files or
// a change of the host must not change it. Never update it to make a failing test pass without knowing what moved: with a
// changed hash, the first thing to do is to compare the two outputs (print `JSON.stringify` of the pictures on both builds).
// 2026-12-23 (step 1g, the owner's look): the land hash changed from b764d75b09f1fd5c to 5f82f6a915aa50a0 on purpose, because the
// far range is no longer the mirror of itself (a lower, broader shoulder on the left, a taller sharp peak right of the saddle).
// The trees' hash did not move then: the pictures were the same, only how a tree stands (mirrored, stretched, darkened) changed.
// 2026-12-23 (step 1g, seeded shapes): the trees' hash changed from f927f0f17379b2a2 to 765871fbe9258927 on purpose, because the
// crowns, blobs, limbs and trunks of the five leafy species now take their shape from the seed (`shapeOf`, within about 12%). The
// conifers' pictures did not change; the land's hash did not move.
// 2026-12-23 (the owner's look at lake-spring.png): the land hash changed from 5f82f6a915aa50a0 to 4004ff929f75def0 on purpose: a low
// hazy band of foothills across the middle, groups of small pale leafy trees among the far spruces, taller spruces, and fuller
// banks (thick to a blunt tip, with hummocks). The trees' hash did not move.
// 2026-12-24 (the owner's look at the winter trees): the trees' hash changed from 765871fbe9258927 to 38574efe8e557d2e on purpose: the
// trunk is one smooth taper from its flare to its fork, and the limbs, branches and twigs are tapered shapes that bend toward the
// light (`art/branches.js`), not the two round strokes of 1d. Crowns and conifers did not change; the land's hash did not move.
// 2026-12-24 (the owner: a winter bank looked bare): the trees' hash changed from 38574efe8e557d2e to d1bff0495129f73e on purpose, because
// the placed trees now include evergreen shrubs, small young trees and more spruces (forty-three more places in two rows, one
// on the mounds behind the banks, a new species, `shrub`). The pictures of the trees that stood before did not change; the land's hash did not move.
// 2026-12-24 (the owner: make the banks uneven): the land hash changed from 4004ff929f75def0 to 4501ccd6c12678e6 on purpose: the banks
// swell and dip along their length (a long swell of 22 units on top of the slow ones and the hummocks). The trees' hash did not move.
// 2026-12-25 (the owner: a bigger birch beside the right bank's birch): the trees' hash changed from d1bff0495129f73e to b92b72658d74ee5d on
// purpose: one more birch (seed 55, scale 1.22) toward the water, and a shrub moved a little. The land's hash did not move.
// 2026-12-25 (the owner: the far trees in the middle further from the water, with maple, ginkgo, birch and dogwood among them): the
// land hash changed from 4501ccd6c12678e6 to abba4b1e3e045da3 on purpose: the far spruces stand in two rows on a far meadow 22 to
// 43 units back from the water, and the leafy trees among them are four species (`farTree`) in eight groups. The trees' hash did not move.
// 2026-12-25 (the owner: "still need to change mountain tops. And mountains look symmetrical"): the land hash changed from
// abba4b1e3e045da3 to 6ed40bd6b2f7d271 on purpose: the two far ranges have new control points (a broad massif on the left, a
// high saddle, a stepped climb to the main peak), crags on their tops and a point every 10 units. The trees' hash did not move.
// 2026-12-25 (the owner: "Far shore: 2 or 3 rows going back, varied heights, a dark edge at the water"): the land hash changed
// from 6ed40bd6b2f7d271 to 8906214223b1b1aa on purpose: the far spruces stand in three rows (20 to 55 units back from the water)
// with heights in clumps, and the land has a new line, `shore`, the dark edge at the water. The trees' hash did not move.
// 2026-12-26 (the owner: "Build the no-left-bank lake for real"): both hashes changed on purpose. The trees' hash changed from
// b92b72658d74ee5d to ae88bdb033bfb5c6: the 29 trees of the left bank are gone and the ginkgo, which only that bank had, stands on
// the right bank. The land hash changed from 8906214223b1b1aa to 0be9f6191c945113: the left bank and the mound behind it are gone,
// the far forest, the leafy trees and the dark edge of the far shore run on to the left edge of the widest screen, and the pale tufts
// of the left end of the far shore are gone.
// 2026-12-27 (the owner: "enhance the trees", then "build it, and make our trees 20% bigger"): the trees' hash changed from
// ae88bdb033bfb5c6 to 3508b61c48c325cf on purpose: the spruces are skirts of drooping boughs, the pine's pads are clumps of lobes, the
// bare twigs are thicker, and one tall spruce stands in front at the right edge (seed 61). The land's hash did not move (the
// 20% is how a tree stands, `sizeOf`, not a picture).
// 2026-12-27 (the owner: "build it", the composition): the land hash changed from 0be9f6191c945113 to b1102ca8794d7ebc on purpose: the
// tall peak of the far range stands in the left third and the right of the range is a calm shoulder (DEC-209). The trees' hash did not
// move (the near reeds are not trees and not land: `art/bank.js`).
// 2026-12-28 (the owner: the trees' "look"): the trees' hash changed from 3508b61c48c325cf to e0c1bd079284cbe6 on purpose: a maple's crown
// is nine puffs of leaves, each lit on top and dark beneath (DEC-216). The haze of the back trees is applied in `treeView.js`, not here.
const GOLDEN = {
  trees: 'e0c1bd079284cbe6',
  land: 'b1102ca8794d7ebc',
};

const hash = (value) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);

describe('the golden hash of the still picture', () => {
  it('holds for the operations of every placed tree at its seed', () => {
    const shown = new Set();
    const pictures = [];
    for (const { species, seed } of TREES) {
      const key = `${species}:${seed}`;
      if (shown.has(key)) continue; // trees of the same kind and seed share their pictures
      shown.add(key);
      pictures.push({ key, pictures: treePictures(species, seed) });
    }
    expect(hash(pictures)).toBe(GOLDEN.trees);
  });

  it('holds for every line and bank of the land at the scene seed', () => {
    expect(hash(landscape(SEED))).toBe(GOLDEN.land);
  });

  it('is the same on a second run and not the same for another seed', () => {
    expect(hash(landscape(SEED))).toBe(hash(landscape(SEED)));
    expect(hash(landscape(SEED + 1))).not.toBe(hash(landscape(SEED)));
  });
});
