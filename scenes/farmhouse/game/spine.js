// How the back of an animal moves out of the plane of the picture (DEC-190). The pose of game/animalPose.js is the side view
// of a walk (every joint turns in the plane of the picture); a real animal also curves its spine into a turn, sways from side
// to side over the feet that carry it, rolls its shoulders against its hips, and sets its feet a little out to the side as it
// lifts them. This module works out those movements as a few numbers; animal3d/skeleton.js puts them on the mesh. Pure: a
// function of the phase of the walk, how much it walks, how far it has lain down and how far its spine is bent.
//
// z is towards the viewer: the near side of an animal that faces right (the +z side of its own body, its right). The spine is
// worked out at `STATIONS` places between the hind legs and the fore legs and a little beyond (the croup, the neck); a vertex
// takes its place from its x. All the angles are small, so a turn about the vertical axis is `sin` and `cos` of the slope.
import { footAt } from './gait.js';

/** How many places along the spine the movement is worked out at (a vertex takes it from the two nearest). */
export const STATIONS = 14;
/** The range along the spine, 0 at the hind legs and 1 at the fore legs: the croup and the neck go beyond. */
export const FROM = -0.5;
export const TO = 1.5;
/** How far the body sways: the share of the stride (the horse about 2 units, the sheep about 1). */
const SWAY = 0.04;
/** How far the fore end lags the hind end in the wave of the sway (radians): a quarter of a cycle, as the legs. */
const LAG = Math.PI / 2;
/** How far the shoulders roll against the hips (radians). */
const ROLL = 0.03;
/** How far out to the side a lifted foot goes at the highest (the slope of the leg: units out for each unit of height). */
const CIRCLE = 0.07;
/** How much of the body's shift to the side the feet make up for (1 keeps a foot where it stood). */
const PLANTED = 0.9;
/** Below this the spine is straight and the pass over the vertices is skipped. */
const STILL = 1e-3;

/**
 * @typedef {object} Spine
 * @property {boolean} active   false: the spine is straight, nothing to move
 * @property {number} from      the x of the hind legs
 * @property {number} span      the length from the hind legs to the fore legs
 * @property {number} height    the height the shoulders and the hips roll about (the hips of the legs)
 * @property {Float32Array} z       how far each station is out to the side
 * @property {Float32Array} sin     the sine and ...
 * @property {Float32Array} cos     ... the cosine of the way the spine points there (a turn about the vertical axis)
 * @property {Float32Array} roll    how far the body is rolled there (radians)
 * @property {number[]} splay       for each leg of the rig: how far the foot is set out to the side (units out for each unit
 *                                  of the leg's height: the shear that `jointMatrices` gives the leg)
 */

/** The x of the hind and of the fore legs (the means of their hips). */
function ends(rig) {
  let hind = 0;
  let fore = 0;
  let hinds = 0;
  let fores = 0;
  for (const leg of rig.legs) {
    if (leg.bend > 0) {
      fore += leg.x;
      fores++;
    } else {
      hind += leg.x;
      hinds++;
    }
  }
  return [hind / (hinds || 1), fore / (fores || 1)];
}

/**
 * @param {import('./gait.js').Rig} rig
 * @param {object} state
 * @param {number} state.phase  the walk's phase, 0 to 1
 * @param {number} state.swing  how much it walks, 0 to 1
 * @param {number} [state.lie]  how far it has lain down, 0 to 1 (it neither sways nor bends then)
 * @param {number} [state.bend] how far the spine curves into a turn: the angle of the fore end against the middle (radians,
 *   positive towards +z; the hind end bends the other way, so the body is an arc round the inside of the turn)
 * @returns {Spine}
 */
export function spineOf(rig, { phase, swing, lie = 0, bend = 0 }) {
  const free = 1 - lie;
  const walk = swing * free;
  const bent = bend * free;
  const [from, to] = ends(rig);
  const span = to - from || 1;
  const height = rig.legs[0].hipY ?? rig.hipRest;
  const sway = SWAY * rig.stride * walk;
  const roll = ROLL * walk;
  const active = Math.abs(sway) > STILL || Math.abs(bent) > STILL;
  const spine = {
    active,
    from,
    span,
    height,
    z: new Float32Array(STATIONS),
    sin: new Float32Array(STATIONS),
    cos: new Float32Array(STATIONS).fill(1),
    roll: new Float32Array(STATIONS),
    splay: rig.legs.map(() => 0),
  };
  if (!active) return spine;
  // The body is over the near feet when the far hind foot is in the middle of its swing, and over the far feet half a cycle
  // later; the fore end does the same a quarter of a cycle before (the near fore steps a quarter after the near hind).
  const middle = rig.stance + (1 - rig.stance) / 2;
  const wave = 2 * Math.PI * (phase - (middle - 0.5));
  const at = (t) => {
    // The curve is an arc between the hind and the fore legs; beyond them (the croup, the neck and the head) it goes on
    // straight at the angle it has there.
    const u = 2 * t - 1;
    const inside = Math.max(-1, Math.min(1, u));
    const arc = bent * (span / 2) * (0.5 * inside * inside + Math.abs(u) - Math.abs(inside));
    const angle = wave + LAG * t;
    return {
      z: sway * Math.cos(angle) + arc,
      slope: bent * inside - ((sway * LAG) / span) * Math.sin(angle),
      roll: roll * Math.cos(wave + Math.PI * t),
    };
  };
  for (let i = 0; i < STATIONS; i++) {
    const here = at(FROM + ((TO - FROM) * i) / (STATIONS - 1));
    spine.z[i] = here.z;
    spine.sin[i] = Math.sin(here.slope);
    spine.cos[i] = Math.cos(here.slope);
    spine.roll[i] = here.roll;
  }
  // The feet: a foot on the ground stays where it stood, so the leg leans against the body's shift and roll; one in the air
  // swings a little out to its own side (the near feet to +z, the far to -z).
  rig.legs.forEach((leg, i) => {
    const here = at((leg.x - from) / span);
    const top = leg.hipY ?? rig.hipRest;
    const step = footAt(rig, leg, phase);
    const lift = (step.lift ?? 0) / (leg.lift ?? rig.lift);
    const side = leg.layer === 'near' ? 1 : -1;
    spine.splay[i] = -PLANTED * (here.z / top + here.roll) + side * CIRCLE * lift * walk;
  });
  return spine;
}
