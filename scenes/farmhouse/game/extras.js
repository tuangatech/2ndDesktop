// The small things that follow the clock (scenes/farmhouse/DESIGN.md rules R16 to R18, DEC-64): the owl at the barn's loft
// window, the weathervane on its roof, and the breath of the horses and cows in the cold. Pure, and a function of the
// moment, the seed and the weather: no timers, nothing added up from frame to frame, no steps (every amount is a ramp).

import { hash, smooth, unit } from './hash.js';

/** The owl (R16): it is on its perch for a stretch of one half hour, in some of the half hours of a clear night. */
export const OWL = Object.freeze({
  blockMinutes: 30,
  chance: 0.4,
  fadeMinutes: 1.5,
  blinkEvery: 6.5,
});

/** Where the owl sits (DEC-75): on the barn's roof or on a limb of one of the two trees beside the house. */
export const PERCHES = Object.freeze(['barn', 'birch-5', 'birch-6']);

/**
 * The trees hold the owl only while their crowns are full: below this leaf amount (`season.leaf`, 0 to 1) a bare tree has no
 * branch where the owl sits (it hung in the air beside the trunk), so it keeps to the barn's roof. A stay that was on a tree
 * moves to the barn; the place of the stay is still drawn from the same chance, so the nights do not change.
 */
export const TREE_LEAF = 0.6;

const presentIn = (seed, dayIndex, block) => unit(seed, dayIndex, block, 90) < OWL.chance;

/** Day and block of `block` steps from a block, across midnight. */
function neighbour(dayIndex, block, step) {
  const perDay = 1440 / OWL.blockMinutes;
  const b = block + step;
  if (b < 0) return [dayIndex - 1, perDay - 1];
  if (b >= perDay) return [dayIndex + 1, 0];
  return [dayIndex, b];
}

/** The perch of the run of half hours that this block belongs to: the owl stays where it sat the first half hour. */
function perchOf(seed, dayIndex, block, leaf) {
  let day = dayIndex;
  let at = block;
  for (let i = 0; i < 1440 / OWL.blockMinutes; i++) {
    const [pd, pb] = neighbour(day, at, -1);
    if (!presentIn(seed, pd, pb)) break;
    day = pd;
    at = pb;
  }
  const perch = PERCHES[Math.floor(unit(seed, day, at, 93) * PERCHES.length)];
  return perch !== 'barn' && leaf < TREE_LEAF ? 'barn' : perch;
}

/**
 * Whether the owl is on its perch, which perch, and how closed its eyes are.
 * @param {number} ms
 * @param {{seed: number, dayIndex: number, minuteOfDay: number, nightness: number, leaf?: number,
 *          weather: {cloud: number, precipitation: number, wind?: number, kind?: string}}} context
 *   `leaf` is `season.leaf`; left out, the trees count as in leaf
 * @returns {{amount: number, blink: number, perch: string}}  `amount` 0 to 1 (a ramp), `blink` 0 (open) to 1 (shut), `perch`
 *   one of `PERCHES` (it stays the same for as long as the owl stays, so it never jumps from one place to another)
 */
export function owlAt(ms, { seed, dayIndex, minuteOfDay, nightness, weather, leaf = 1 }) {
  const block = Math.floor(minuteOfDay / OWL.blockMinutes);
  const inBlock = minuteOfDay - block * OWL.blockMinutes;
  let amount = presentIn(seed, dayIndex, block) ? 1 : 0;
  if (amount > 0) {
    const [pd, pb] = neighbour(dayIndex, block, -1);
    const [nd, nb] = neighbour(dayIndex, block, 1);
    if (!presentIn(seed, pd, pb)) amount *= smooth(inBlock / OWL.fadeMinutes);
    if (!presentIn(seed, nd, nb)) amount *= smooth((OWL.blockMinutes - inBlock) / OWL.fadeMinutes);
  }
  // Only on a dark, clear night.
  const dark = smooth((nightness - 0.8) / 0.2);
  const clear =
    (1 - smooth((weather.cloud - 0.4) / 0.4)) *
    (1 - smooth(weather.precipitation / 0.15)) *
    (1 - weather.storminess);
  const t = ms / 1000;
  const u = (t / OWL.blinkEvery + unit(seed, 91)) % 1;
  const blink = u < 0.04 ? Math.sin((u / 0.04) * Math.PI) : 0;
  return { amount: amount * dark * clear, blink, perch: perchOf(seed, dayIndex, block, leaf) };
}

/**
 * The weathervane (R18): how it points, as an angle round the vertical axis (0 points left, into the wind that blows to
 * the right as the smoke and the leaves do; PI points right). In a calm it idles slowly from side to side; in wind it
 * swings round into it and holds, with a flutter.
 * @param {number} seconds
 * @param {number} wind  0 to 1
 */
export function vaneHeading(seconds, wind) {
  const calm = Math.PI / 2 + Math.sin(seconds / 9) * 1.1 + Math.sin(seconds / 3.7) * 0.35;
  const held = Math.sin(seconds * 1.3) * 0.12 * Math.min(1, wind * 2);
  return calm + (held - calm) * smooth(wind / 0.5);
}

/** How wide the vane's arrow shows from the side: the cosine of its angle, never quite edge-on. */
export function vaneWidth(heading) {
  const c = Math.cos(heading);
  return (c < 0 ? -1 : 1) * Math.max(0.14, Math.abs(c));
}

/**
 * The breath of a horse or cow (R17): none above 3 degrees, rising to full at 0 degrees C and colder (a ramp, so there is
 * no step at the freezing point).
 * @param {number} temperature  degrees C
 */
export const breathAmount = (temperature) => smooth((3 - temperature) / 3);

/** A puff cycles every few seconds; the part of the cycle during which it is out. */
export const BREATH = Object.freeze({ cycle: 4.6, out: 0.45 });

/**
 * Where one animal's puff is in its life, 0 (just breathed out) to 1 (gone), or null between puffs.
 * @param {number} seconds
 * @param {number} index  the animal's place in the herd (a puff each, out of step)
 */
export function puffProgress(seconds, index) {
  const k = (seconds / BREATH.cycle + (hash(index, 92) % 1000) / 1000) % 1;
  return k < BREATH.out ? k / BREATH.out : null;
}

/** The breath of a horse or cow is a plume of this many clouds that leave the nose one after the other (DEC-154). */
export const PLUME = Object.freeze({ clouds: 5, gap: 0.1, life: 0.58 });

/**
 * One cloud of a plume: how far it has drifted the way the animal faces, how far it has risen, how far it has swayed, how
 * big it is (1 is a cloud 6 units across) and how thick (0 to 1), or null if it is not out. A cloud is born a little after
 * the one before, drifts quickly at first and slows, rises, swells and thins out; each sways its own way. `progress` is the
 * puff's own (`puffProgress`).
 * @param {number} progress  0 to 1, the puff
 * @param {number} k         which cloud of the plume, 0 to PLUME.clouds - 1
 * @param {number} index     the animal's place in the herd (the sway of each is its own)
 */
export function plumeAt(progress, k, index) {
  const u = (progress - k * PLUME.gap) / PLUME.life;
  if (u <= 0 || u >= 1) return null;
  const side = hash(index, 93, k) % 2 === 0 ? 1 : -1;
  const lean = 0.4 + ((hash(index, 94, k) % 1000) / 1000) * 0.6;
  return {
    travel: 8 + 36 * (1 - (1 - u) ** 2) * (0.7 + 0.3 * lean),
    rise: 2 + 20 * u * u + 6 * u,
    sway: side * Math.sin(u * Math.PI) * 5 * lean,
    size: 0.4 + 1.9 * Math.sqrt(u),
    density: Math.min(1, Math.min(1, u * 6) * (1 - u) ** 1.1 * 1.7),
  };
}
