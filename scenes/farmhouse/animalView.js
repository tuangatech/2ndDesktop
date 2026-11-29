// One animal on the screen: a shadow, the legs of the far side, the body, the legs of the near side (DEC-65, DEC-66). The
// same view serves every kind: the numbers of the walk come from the animal's rig (game/gait.js) and the pictures from
// art/animals.js; this file only puts them where the gait says and keeps the little that has to be remembered from one
// frame to the next (the phase of the walk follows the ground covered, and how much it walks and how far the head is down
// ease in and out).
import { Container, Graphics, Sprite } from 'pixi.js';
import { RIGS, advancePhase, poseAt } from './game/gait.js';
import { secondaryAt } from './game/secondary.js';

/** How far the body tips forward for each pose (the head goes down to graze and to eat hay). */
const TILT = { stand: 0, walk: 0, graze: 0.05, eat: 0.08 };
/** How far down the head is for each pose (it goes down on its own neck; the body only tips a little). */
const DOWN = { stand: 0, walk: 0, graze: 1, eat: 1 };
/** The size of the shadow under each kind: half its width. */
const SHADOW = { horse: 52, cow: 58, sheep: 32 };
/** An animal that is moved by something other than its own walk (pushed aside) still moves its legs above this pace. */
const MOVING = 9;

const place = (sprite, picture) => {
  sprite.position.set(picture.x, picture.y);
  sprite.width = picture.width;
  sprite.height = picture.height;
  return sprite;
};

/**
 * @param {object} options
 * @param {{id: string, kind: string}} options.spec
 * @param {Container} options.parent  the layer the animal stands in
 * @param {{texture: object, picture: object}} options.body
 * @param {{far: {thigh: {texture: object, picture: object}, shin: {texture: object, picture: object}}, near: object}} options.legs
 * @param {{texture: object, picture: object}} options.head  the head with the neck (turns about `joints.head`)
 * @param {{texture: object, picture: object}} options.ear  the ear (turns about `joints.ear`, on the head)
 * @param {{texture: object, picture: object}|null} options.tail  the tail (none on a sheep)
 * @param {{head: number[], ear: number[], tail: number[]|null}} options.joints  where each part turns
 * @param {number} options.phase  where in the walk it begins (so that the animals are not in step)
 * @param {number} options.seed  the scene's seed, and `index` the animal's number: its own stream of small movements
 */
export function createAnimalView({
  spec,
  parent,
  body,
  head,
  ear,
  tail,
  joints,
  legs,
  phase,
  seed = 0,
  index = 0,
}) {
  const rig = RIGS[spec.kind];
  const box = new Container(); // placed, mirrored and scaled by the scene
  const shadow = new Graphics()
    .ellipse(0, 0, SHADOW[spec.kind] * 1.12, 8)
    .fill({ color: 0x1b2610, alpha: 0.12 })
    .ellipse(0, 0, SHADOW[spec.kind], 5.5)
    .fill({ color: 0x1b2610, alpha: 0.2 });
  shadow.position.set(rig.pivot, 1);
  box.addChild(shadow);

  const torso = new Container();
  torso.pivot.set(rig.pivot, -rig.hipRest);
  // A part turns about its joint: its container is at the joint, and its picture is drawn where it belongs around it.
  const joint = (part, at, within = [0, 0]) => {
    const c = new Container();
    c.position.set(at[0] - within[0], at[1] - within[1]);
    const sprite = new Sprite(part.texture);
    sprite.width = part.picture.width;
    sprite.height = part.picture.height;
    sprite.position.set(part.picture.x - at[0], part.picture.y - at[1]);
    c.addChild(sprite);
    return c;
  };
  const tailBox = tail ? joint(tail, joints.tail) : null;
  if (tailBox) torso.addChild(tailBox); // behind the body
  torso.addChild(place(new Sprite(body.texture), body.picture));
  const headBox = joint(head, joints.head);
  const earBox = joint(ear, joints.ear, joints.head); // on the head: it goes where the head goes
  headBox.addChild(earBox);
  torso.addChild(headBox);

  const pieces = rig.legs.map((leg) => {
    const set = legs[leg.layer];
    const upper = new Container();
    const lower = new Container();
    upper.addChild(place(new Sprite(set.thigh.texture), set.thigh.picture));
    lower.addChild(place(new Sprite(set.shin.texture), set.shin.picture));
    lower.position.set(0, rig.thigh);
    upper.addChild(lower);
    return { leg, upper, lower };
  });
  for (const p of pieces) if (p.leg.layer === 'far') box.addChild(p.upper);
  box.addChild(torso);
  for (const p of pieces) if (p.leg.layer === 'near') box.addChild(p.upper);
  parent.addChild(box);

  const state = { phase: phase % 1, swing: 0, tilt: 0, down: 0, last: null, drop: 0, extra: null };
  return {
    box,
    /**
     * @param {{pose: string, scale: number}} animal
     * @param {number} x  where its hooves are, in the scene's units
     * @param {number} y
     * @param {number} dt  seconds since the last frame
     * @param {number} seconds  the clock: the small movements are a function of it (game/secondary.js)
     */
    update(animal, x, y, dt, seconds = 0) {
      state.down += ((DOWN[animal.pose] ?? 0) - state.down) * Math.min(1, dt * 4);
      state.tilt += ((TILT[animal.pose] ?? 0) - state.tilt) * Math.min(1, dt * 5);
      // The legs: the phase follows the ground covered, in the animal's own size, so the feet keep up with the body and do
      // not slide; the walk is asked for by the pose and by any other movement (being pushed aside).
      let walking = animal.pose === 'walk';
      if (state.last) {
        const ground = Math.hypot(x - state.last[0], y - state.last[1]) / animal.scale;
        state.phase = advancePhase(state.phase, ground, rig);
        if (dt > 0 && ground / dt > MOVING) walking = true;
      }
      state.last = [x, y];
      state.swing += ((walking ? 1 : 0) - state.swing) * Math.min(1, dt * 6);
      const pose = poseAt(rig, { phase: state.phase, swing: state.swing, tilt: state.tilt });
      state.drop = pose.drop;
      const extra = secondaryAt(spec.kind, {
        seconds,
        seed,
        index,
        phase: state.phase,
        swing: state.swing,
        down: state.down,
      });
      state.extra = extra;
      torso.position.set(rig.pivot, -rig.hipRest + pose.drop);
      torso.rotation = pose.tilt + extra.sway;
      torso.scale.y = extra.breath;
      headBox.rotation = extra.head;
      headBox.position.y = joints.head[1] + extra.reach;
      earBox.rotation = extra.ear;
      if (tailBox) tailBox.rotation = extra.tail;
      pieces.forEach((p, i) => {
        const joint = pose.legs[i];
        p.upper.position.set(joint.hip[0], joint.hip[1]);
        p.upper.rotation = joint.thigh;
        p.lower.rotation = joint.shin;
      });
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
      state.swing = animal.pose === 'walk' ? 1 : 0;
      state.last = null;
    },
    /** What the tests and the debug page can look at. */
    debug: () => ({
      phase: state.phase,
      swing: state.swing,
      tilt: state.tilt,
      down: state.down,
      drop: state.drop,
      extra: state.extra,
    }),
  };
}
