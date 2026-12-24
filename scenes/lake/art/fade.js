// The darker mass behind a crown's leaves thins with them (steps 2c): no change at full leaf, clear when the leaves are few.
import { smooth } from '../../../shared/math.js';

/** The alpha of a crown's mass for a share of the leaves: nothing to add at full leaf (so the pictures of a summer do not change). */
export const massFade = (amount) => (amount >= 1 ? {} : { alpha: smooth(amount / 0.7) });
