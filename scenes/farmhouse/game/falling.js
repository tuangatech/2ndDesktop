// The farm house's falling things are the shared kit's (`shared/falling.js`, written here first), falling in the farm house's
// design space. The weather view and the tests import them from here.
import { fallAt as fallAtIn } from '../../../shared/falling.js';
import { DESIGN } from '../layout.js';

export { KIND, MOTION } from '../../../shared/falling.js';

/**
 * Where one falling thing is at a time (see `shared/falling.js`), in the farm house's design space.
 * @returns {{x: number, y: number, slope: number, u2: number, u3: number}}
 */
export const fallAt = (seed, i, kind, t, wind) => fallAtIn(DESIGN, seed, i, kind, t, wind);
