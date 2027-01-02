// What the tests of the herd share (`animals*.test.js`): one seed, one starting moment and the herd at a second after it.
// The tests are in three files so that they run side by side: as one file they were the longest of the whole unit run.

import { animalsAt } from '../game/animals.js';

export const SEED = 20261121;
export const START = Date.UTC(2026, 9, 20, 12, 0, 0);
export const ctx = (extra = {}) => ({ seed: SEED, dayIndex: 20381, ...extra });
export const at = (seconds, extra) => animalsAt(START + seconds * 1000, ctx(extra));
export const byId = (animals) => Object.fromEntries(animals.map((a) => [a.id, a]));
