// When a sheep lies down (DEC-142): every now and then, for most of a minute, a sheep that is standing lies down where it
// is, chews the cud, and gets up again; then it walks back to its place in the flock, which may have moved on meanwhile.
// Pure, like the roaming: a function of the seed and the clock, so a pause or a jump of the clock settles at once.

import { clamp, smooth, unit } from './hash.js';

/**
 * `period` the seconds of one slot (a slot has at most one spell, with the chance `chance`), `length` how long a spell
 * lasts from the moment it starts to lie down to the moment it stands, `down` the seconds it takes to lie down (and to
 * get up), `catchUp` the longest walk back to the flock after it, and `pace` the pace of that walk (design units a second).
 */
export const LIE = Object.freeze({
  period: 170,
  chance: 0.85,
  length: 45,
  down: 3.5,
  catchUp: 25,
  pace: 30,
});

const SALT = 61;

/** The spell of slot `slot`, if it has one: when it starts and ends (seconds). */
function spellOf(seed, index, slot) {
  if (unit(seed, index, SALT, 2, slot) >= LIE.chance) return null;
  const offset = unit(seed, index, SALT, 1) * LIE.period;
  const start =
    slot * LIE.period - offset + unit(seed, index, SALT, 3, slot) * (LIE.period - LIE.length);
  return { start, end: start + LIE.length };
}

/**
 * The spell of lying that `seconds` is in, or whose walk back it is in: `{start, end}`, or null. A spell is taken only if
 * `fits(start, end)` (the sheep stands when it begins, so that it never drops from a walk, and its flock does not walk
 * off while it lies) and the walk back after the one before has had all its time.
 * @param {number} seed
 * @param {number} index  the sheep's number
 * @param {number} seconds
 * @param {(start: number, end: number) => boolean} fits
 */
export function lieSpell(seed, index, seconds, fits) {
  const offset = unit(seed, index, SALT, 1) * LIE.period;
  const slot = Math.floor((seconds + offset) / LIE.period);
  for (const s of [slot, slot - 1]) {
    const spell = spellOf(seed, index, s);
    if (!spell || seconds < spell.start || seconds > spell.end + LIE.catchUp) continue;
    const before = spellOf(seed, index, s - 1);
    if (before && before.end + LIE.catchUp > spell.start) continue;
    if (!fits(spell.start, spell.end)) continue;
    return spell;
  }
  return null;
}

/** How far down it is, `u` seconds into a spell: 0 standing, 1 lying, smooth both ways. */
export const lieWeight = (u) => smooth(clamp(Math.min(u, LIE.length - u), 0, LIE.down) / LIE.down);
