// What one animal's body is doing this frame, apart from how it is drawn (DEC-127). The 3D body (animal3d/Animal3D.js)
// asks this module for the pose and only puts it on the screen (the sprite view did too, until DEC-141); the walk itself is game/gait.js
// and the small movements are game/secondary.js.
//
// The little that has to be remembered from one frame to the next lives here: the phase of the walk follows the ground
// covered, and how much it walks, how far the head is down and how far the body tips ease in and out. Nothing is
// drawn here and nothing is read from Pixi, so it is unit-tested on its own.
import { RIGS, advancePhase, poseAt } from './gait.js';
import { GROUND_DEPTH } from './roam.js';
import { STYLE, secondaryAt } from './secondary.js';

/** How far the body tips forward for each pose (the head goes down to graze and to eat hay). */
export const TILT = { stand: 0, walk: 0, graze: 0.05, eat: 0.08, lie: 0 };
/** How far down the head is for each pose (it goes down on its own neck; the body only tips a little). */
export const DOWN = { stand: 0, walk: 0, graze: 1, eat: 1, lie: 0 };
/** An animal that is moved by something other than its own walk (pushed aside) still moves its legs above this pace. */
export const MOVING = 9;
/** How far from the middle of the body the feet are when it turns on the spot (units of the body): each radian of the turn is
 * this much ground for the feet, so they step as it comes round. */
const PIVOT = 18;

/**
 * @typedef {object} Frame
 * @property {number} drop       how far the body is lowered so that every foot reaches the ground (units)
 * @property {number} rotation   the turn of the whole body: the tip of the head going down plus the slow sway (radians,
 *                               positive is clockwise on the screen)
 * @property {number} breath     the stretch of the body up and down (1 is none)
 * @property {number} head       the rotation of the head and neck about the base of the neck
 * @property {number} shake      a quick turn of the head to both sides (radians, the horse, DEC-159)
 * @property {number} reach      how far the head is lowered with it (units)
 * @property {number} glance     how far the head turns off the body to look at a noise, -1 to 1 of the most (DEC-158)
 * @property {number} ear        the rotation of the ear about its root
 * @property {number} tail       the rotation of the tail about where it grows
 * @property {number[]} [tailBend]  the turn of each lower piece of a tail with joints against the one above it
 * @property {number[]} [tailSide]  the swing of each piece of such a tail out to the side (radians)
 * @property {number} lie      how far it has lain down, 0 to 1 (a sheep, DEC-142)
 * @property {number} phase    where it is in the walk, 0 to 1 (the spine sways with it, game/spine.js)
 * @property {number} swing    how much it walks, 0 (stands) to 1
 * @property {ReturnType<typeof poseAt>['legs']} legs  the hip, knee and foot and the two angles of each leg
 */

/**
 * @param {object} options
 * @param {'horse'|'cow'|'sheep'} options.kind
 * @param {number} options.phase  where in the walk it begins (so that the animals are not in step)
 * @param {number} [options.seed]   the scene's seed, and `index` the animal's number: its own stream of small movements
 * @param {number} [options.index]
 * @param {string} [options.model]  the rig and the style of small movements, if not the kind's own (the 3D horse has its
 *   own, `horse3d`, DEC-135)
 * @param {number} [options.size]  how much bigger than the flat animal the body is drawn: the ground covered is counted in
 *   the body's own size, so the hooves of a bigger body do not slide
 */
export function createAnimalPose({ kind, phase, seed = 0, index = 0, model = kind, size = 1 }) {
  const rig = RIGS[model];
  const style = Object.hasOwn(STYLE, model) ? model : kind;
  const state = {
    phase: phase % 1,
    swing: 0,
    tilt: 0,
    down: 0,
    lie: 0,
    last: null,
    drop: 0,
    extra: null,
  };
  return {
    rig,
    /**
     * @param {{pose: string, scale: number, lie?: number}} animal  `lie` how far it has lain down (the scene's, 0 to 1)
     * @param {number} x  where its hooves are, in the scene's units
     * @param {number} y
     * @param {number} dt  seconds since the last frame
     * @param {number} seconds  the clock: the small movements are a function of it (game/secondary.js)
     * @returns {Frame}
     */
    update(animal, x, y, dt, seconds = 0, turned = 0) {
      state.down += ((DOWN[animal.pose] ?? 0) - state.down) * Math.min(1, dt * 4);
      state.tilt += ((TILT[animal.pose] ?? 0) - state.tilt) * Math.min(1, dt * 5);
      // The scene's `lie` is already smooth in time; this only softens a sudden call to get up (the hay, the barn).
      state.lie += ((animal.lie ?? 0) - state.lie) * Math.min(1, dt * 4);
      // The legs: the phase follows the ground covered, in the animal's own size, so the feet keep up with the body and do
      // not slide; the walk is asked for by the pose and by any other movement (being pushed aside).
      let walking = animal.pose === 'walk';
      if (state.last) {
        // The depth is longer on the ground than it looks (`GROUND_DEPTH`), so a step towards the viewer takes more legs.
        const ground =
          Math.hypot(x - state.last[0], (y - state.last[1]) * GROUND_DEPTH) /
            (animal.scale * size) +
          turned * PIVOT;
        state.phase = advancePhase(state.phase, ground, rig);
        if (dt > 0 && ground / dt > MOVING) walking = true;
      }
      state.last = [x, y];
      state.swing += ((walking ? 1 : 0) - state.swing) * Math.min(1, dt * 6);
      const pose = poseAt(rig, {
        phase: state.phase,
        swing: state.swing,
        tilt: state.tilt,
        lie: state.lie,
      });
      state.drop = pose.drop;
      const extra = secondaryAt(style, {
        seconds,
        seed,
        index,
        phase: state.phase,
        swing: state.swing,
        down: state.down,
        lie: state.lie,
      });
      state.extra = extra;
      return {
        drop: pose.drop,
        rotation: pose.tilt + extra.sway,
        breath: extra.breath,
        head: extra.head,
        glance: extra.glance,
        shake: extra.shake,
        reach: extra.reach,
        ear: extra.ear,
        tail: extra.tail,
        tailBend: extra.tailBend,
        tailSide: extra.tailSide,
        lie: state.lie,
        phase: state.phase,
        swing: state.swing,
        legs: pose.legs,
      };
    },
    /**
     * After a pause or a jump of the clock: forget the history. The easing of the pose and the walk (`swing`, `down`,
     * `tilt`) and the leg phase are added up from frame to frame, so they carried the way here (the run of frames before the
     * pause, how far the animal jumped); now they are what the pose asks for, and the phase is the animal's own. The picture
     * is then a function of the clock and the frames since, and a shot of a moment is the same on every run.
     * @param {{pose: string}} animal
     */
    settle(animal) {
      state.phase = phase % 1;
      state.down = DOWN[animal.pose] ?? 0;
      state.tilt = TILT[animal.pose] ?? 0;
      state.lie = animal.lie ?? 0;
      state.swing = animal.pose === 'walk' ? 1 : 0;
      state.last = null;
    },
    /** What the tests and the debug page can look at. */
    debug: () => ({
      phase: state.phase,
      swing: state.swing,
      tilt: state.tilt,
      down: state.down,
      lie: state.lie,
      drop: state.drop,
      extra: state.extra,
    }),
  };
}
