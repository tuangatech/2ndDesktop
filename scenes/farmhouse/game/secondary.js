// The small movements that make a standing animal alive (scenes/farmhouse/DESIGN.md rule R22, DEC-68): the head and neck (they
// nod in the walk, go down to graze with a chew and come up now and then to look, and drift while it stands), the ear (it
// twitches now and then), the tail (it sways, and swishes at a fly) and the breath and the slow sway of the body. Pure, like
// the gait: everything is a function of the clock and the animal's own numbers (R1), nothing is kept from one frame to the
// next, and every number is smooth in time (no step, no NaN), so a pause or a jump of the clock settles at once.
//
// Angles are rotations for a drawing: positive turns clockwise on the screen (the nose goes down), about the joint of the
// part (the base of the neck, the root of the ear, the root of the tail; the `JOINTS` of each shape in animal3d/).

import { unit } from './hash.js';

const TAU = Math.PI * 2;

/** How the kinds differ: how far the head goes down to graze, how far it reaches down (units), the sizes of the others. */
export const STYLE = Object.freeze({
  horse: {
    down: 1.3,
    reach: 8,
    nod: 0.07,
    carry: -0.05,
    tail: 0.1,
    swish: 0.35,
    ear: 0.4,
    sway: 0.012,
  },
  cow: {
    down: 0.85,
    reach: 8,
    nod: 0.05,
    carry: -0.02,
    tail: 0.14,
    swish: 0.4,
    ear: 0.35,
    sway: 0.01,
  },
  sheep: { down: 0.9, reach: 6, nod: 0.05, carry: 0, tail: 0, swish: 0, ear: 0.45, sway: 0.014 },
  // The 3D horse (DEC-135): its head nods twice in a stride (once for each fore hoof, lowest as that hoof takes the
  // weight), and its neck is longer, so it reaches the grass with a smaller turn.
  horse3d: {
    down: 1.4,
    reach: 19,
    // Now and then it shakes its head, a quick wiggle to both sides with a little toss (DEC-159): the most it turns (radians).
    shake: 0.3,
    nod: 0.06,
    nodRate: 2,
    carry: -0.04,
    tail: 0.08,
    swish: 0.35,
    ear: 0.4,
    sway: 0.012,
  },
  // The 3D cow (DEC-137): it carries its head low as it walks and nods with each fore hoof, as a horse does but less; its
  // neck is short, so the head turns far down to reach the grass; its tail swishes at the flies more.
  cow3d: {
    down: 0.98,
    reach: 12,
    nod: 0.045,
    nodRate: 2,
    carry: 0.05,
    tail: 0.12,
    swish: 0.45,
    ear: 0.35,
    sway: 0.01,
    // The tail bends along its length (how late each piece follows the one above, in seconds) and swings to the side.
    flex: 0.16,
    side: 0.18,
  },
  // The 3D sheep (DEC-142): a short neck that turns far down to graze, quick small nods with each fore hoof, ears that
  // flick often, and a short tail that wags a little.
  sheep3d: {
    down: 1.05,
    reach: 7,
    nod: 0.05,
    nodRate: 2,
    carry: 0.02,
    tail: 0.12,
    swish: 0.3,
    ear: 0.5,
    sway: 0.012,
  },
});

/** A smooth bump: 0 at both ends of 0..1 and 1 in the middle. */
const bump = (x) => (x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * x) ** 2);

/**
 * A thing that happens now and then: one slot of `period` seconds after another, each slot has the event with the given
 * chance, at a place of its own in the slot. Returns how far into the event it is (0 to 1) or -1 when none is going on.
 */
export function eventAt(seconds, seed, index, salt, period, chance, length) {
  return slotOf(seconds, seed, index, salt, period, chance, length).x;
}

/** `eventAt` and the number of the slot it is in (so a thing can differ from one event to the next). */
function slotOf(seconds, seed, index, salt, period, chance, length) {
  const shifted = seconds + unit(seed, index, salt, 1) * period;
  const slot = Math.floor(shifted / period);
  if (unit(seed, index, salt, 2, slot) >= chance) return { x: -1, slot };
  const start = unit(seed, index, salt, 3, slot) * (period - length);
  const x = (shifted - slot * period - start) / length;
  return { x: x > 0 && x < 1 ? x : -1, slot };
}

/** A glance (DEC-158): a smooth rise, a hold and a smooth fall; 0 to 1 over 0..1, 0 outside. */
const hold = (x) => {
  if (x <= 0 || x >= 1) return 0;
  const edge = (v) => (v >= 1 ? 1 : v * v * (3 - 2 * v));
  return edge(x / 0.3) * edge((1 - x) / 0.3);
};

/** How long a glance takes, from the head starting to turn to it being back (seconds); each look takes 60% to 100% of it (2.4 to 4 s) and holds for about half of that. */
const GLANCE = 4;

/** The weight of an event, 0 to 1 and smooth (see `eventAt`). */
export const pulse = (seconds, seed, index, salt, period, chance, length) =>
  bump(eventAt(seconds, seed, index, salt, period, chance, length));

/** A slow wandering number between -1 and 1: two waves of unrelated periods, each with a phase of its own. */
function wander(seconds, seed, index, salt, period) {
  const a = TAU * unit(seed, index, salt, 11);
  const b = TAU * unit(seed, index, salt, 12);
  return (
    0.65 * Math.sin((TAU * seconds) / period + a) +
    0.35 * Math.sin((TAU * seconds) / (period * 0.37) + b)
  );
}

/**
 * @param {'horse'|'cow'|'sheep'} kind
 * @param {object} state
 * @param {number} state.seconds  the clock, in seconds
 * @param {number} state.seed
 * @param {number} state.index    the animal's number
 * @param {number} state.phase    the phase of the walk, 0 to 1 (game/gait.js)
 * @param {number} state.swing    how much it walks, 0 to 1
 * @param {number} state.down     how much its head is down to graze or eat, 0 to 1
 * @param {number} [state.lie]    how far it has lain down, 0 to 1: a lying sheep chews the cud, its head up
 * @returns {{head: number, reach: number, ear: number, tail: number, breath: number, sway: number,
 *   glance: number, shake: number, tailBend: number[], tailSide: number[]}}
 *   `head` the rotation of the head and neck, `reach` how far the head is lowered with it (units), `ear` and `tail` their
 *   rotations, `breath` the stretch of the body up and down (1 is none) and `sway` the slow rocking of the body;
 *   `tailBend` and `tailSide` bend a tail with joints along it (zero for the others). `glance` is how far the head turns
 *   off the body to look at a noise, as a part of the most it can (-1 to 1, the sign is the side; DEC-158): now and then
 *   while the animal stands, grazes, eats or lies, for one to two seconds, and never in the walk. `shake` is a quick turn of the head to both sides (radians, the horse only, DEC-159), added to the
 *   head's yaw by the view; its toss is in `head`.
 */
export function secondaryAt(kind, { seconds, seed, index, phase, swing, down, lie = 0 }) {
  const style = STYLE[kind];
  const idle = 1 - swing;
  // The head comes up to look about now and then while it grazes (and goes down less for a moment).
  const look = pulse(seconds, seed, index, 21, 32, 0.8, 4.5);
  // A glance at a noise: the head comes round to a side for a second or two and back; the head lifts a little with it.
  const heard = slotOf(seconds, seed, index, 61, 26, 0.65, GLANCE);
  const side = unit(seed, index, 61, 4, heard.slot) < 0.5 ? -1 : 1;
  const span = 0.6 + 0.4 * unit(seed, index, 61, 6, heard.slot); // this look takes less than the whole slot
  const glance =
    side *
    (0.45 + 0.55 * unit(seed, index, 61, 5, heard.slot)) *
    hold(heard.x < 0 ? -1 : 0.5 + (heard.x - 0.5) / span) *
    idle;
  const startled = Math.abs(glance);
  const low = down * (1 - Math.max(0.75 * look, 0.5 * startled));
  // A shake of the head (the horse): a wiggle to both sides about three times a second with a small toss, for a second or two.
  const shaken = style.shake ? eventAt(seconds, seed, index, 71, 36, 0.55, 1.6) : -1;
  const strength = style.shake ? bump(shaken) * idle * (1 - 0.7 * down) : 0;
  const beat = TAU * 3 * 1.6 * Math.max(shaken, 0);
  const shake = (style.shake ?? 0) * strength * Math.sin(beat);
  const toss = 0.3 * (style.shake ?? 0) * strength * Math.sin(beat + 1.4);
  // The chew: a small quick nod, only while the head is down.
  const chew =
    (down * 0.03 + lie * 0.025) * Math.sin(TAU * 1.7 * seconds + TAU * unit(seed, index, 22));
  // Looking about: the head drifts a little up and down and, now and then, lifts to look at something.
  const lift = pulse(seconds, seed, index, 23, 24, 0.5, 5);
  const drift = (0.05 * wander(seconds, seed, index, 24, 11) - 0.07 * lift) * (1 - down) * idle;
  const nod = swing * style.nod * Math.sin(TAU * (style.nodRate ?? 1) * phase + 0.6);
  const head =
    style.down * low +
    chew +
    drift -
    0.05 * startled * (1 - down) +
    toss +
    nod +
    style.carry * swing * (1 - down);

  // A twitch: the ear flicks back and returns, in about half a second.
  const twitch = pulse(seconds, seed, index, 31, 8, 0.55, 0.55);
  const ear =
    -0.05 +
    0.04 * wander(seconds, seed, index, 32, 9) -
    style.ear * twitch +
    swing * 0.04 * Math.sin(TAU * 2 * phase + 1.3);

  // The tail at a moment (`late` seconds ago): its turn in the plane of the body, and its swing out to the side (a swish
  // at a fly goes both ways, so the tip draws a loop).
  const flies = eventAt(seconds, seed, index, 41, 13, 0.6, 2.8);
  const tailAt = (late) => {
    const s = seconds - late;
    const ph = phase - late * 0.6;
    const x = late ? eventAt(s, seed, index, 41, 13, 0.6, 2.8) : flies;
    const fly = x < 0 ? 0 : bump(x);
    const beat = TAU * 1.8 * x * 2.8;
    return {
      turn:
        style.tail *
          (0.6 * wander(s, seed, index, 42, 6) + swing * 1.2 * Math.sin(TAU * ph + 1.0)) +
        fly * style.swish * Math.sin(beat + 0.4),
      side:
        (style.side ?? 0) *
        (0.3 * wander(s, seed, index, 43, 7) * (1 - swing) +
          swing * 0.5 * Math.sin(TAU * ph + 2.2) +
          fly * 1.6 * Math.sin(beat + 2)),
    };
  };
  const root = tailAt(0);
  const tail = root.turn;
  // A tail with joints along it (`style.flex`, the 3D cow, DEC-137): each piece follows the one above it a little late and
  // a little further, so a swing runs down the tail as a wave and the switch at its end whips; `tailBend` is the turn of
  // each lower piece against the one above, `tailSide` the swing of each piece out to the side (radians).
  let tailBend = [0, 0];
  let tailSide = [0, 0, 0];
  if (style.flex) {
    const mid = tailAt(style.flex);
    const end = tailAt(style.flex * 2);
    const turns = [tail, mid.turn * 1.15, end.turn * 1.3];
    tailBend = [turns[1] - turns[0], turns[2] - turns[1]];
    tailSide = [root.side, mid.side * 1.3, end.side * 1.6];
  }

  const breath =
    1 + 0.014 * Math.sin((TAU * seconds) / 4.2 + TAU * unit(seed, index, 51)) * (1 - 0.6 * swing);
  const sway = style.sway * wander(seconds, seed, index, 52, 9) * idle;
  return {
    head,
    reach: style.reach * low,
    ear,
    tail,
    breath,
    sway,
    glance,
    shake,
    tailBend,
    tailSide,
  };
}
