// One 3D animal on the screen (DEC-127): a shadow and a mesh, in a box that the scene places and scales (`update`, `settle`,
// `debug`, `setLight` and the `box`); the pose is game/animalPose.js and the skinning is skeleton.js. Every kind of the herd
// has one (DEC-141: the flat drawing is gone).
import { Container, Geometry, Graphics, Mesh, Shader } from 'pixi.js';
import { wrapAngle as wrap } from '../../../shared/math.js';
import { f32, vec3 } from '../../../shared/three-d/uniforms.js';
import { createAnimalPose } from '../game/animalPose.js';
import { spineOf } from '../game/spine.js';
import { COATS, rgb } from './coats.js';
import { JOINTS as COW_JOINTS, buildCow } from './cowShape.js';
import { JOINTS as HORSE_JOINTS, buildHorse } from './horseShape.js';
import { lightAt } from './light.js';
import { JOINTS as SHEEP_JOINTS, buildSheep } from './sheepShape.js';
import { fragment, vertex } from './shader.js';
import { apply } from '../../../shared/three-d/skin.js';
import { JOINT, jointMatrices, skinLooking } from './skeleton.js';

/** The kinds that have a 3D body: every kind of the herd (a new kind needs its shape here). */
const BUILDERS = {
  horse: { build: buildHorse, joints: HORSE_JOINTS },
  cow: { build: buildCow, joints: COW_JOINTS },
  sheep: { build: buildSheep, joints: SHEEP_JOINTS },
};
export const has3D = (kind) => Object.hasOwn(BUILDERS, kind);

/** How much bigger than the flat animal each kind is drawn (a horse stands tall next to a cow, as in the field); about its hooves. */
const SIZE = { horse: 1.3, cow: 1, sheep: 1 };

/** The rig a kind's 3D body walks with, where it is not the flat animal's (the 3D horse, cow and sheep have their own,
 * DEC-135, DEC-137, DEC-142). */
const MODEL = { horse: 'horse3d', cow: 'cow3d', sheep: 'sheep3d' };

/** The size of the shadow under each kind: half its width. */
const SHADOW = { horse: 52, cow: 58, sheep: 36 };

// One shape for each kind, shared by its animals and kept for the life of the page.
const shapes = new Map();
function shapeOf(kind, rig) {
  let shape = shapes.get(kind);
  if (!shape) {
    shape = BUILDERS[kind].build(rig);
    shapes.set(kind, shape);
  }
  return shape;
}

/**
 * How fast it can turn to face the way it walks (radians a second). The rules turn an animal on the spot more slowly than
 * this (`TURN_RATE` of game/roam.js) and bend a walk so that the way changes smoothly, so this only catches what they
 * cannot know (a push aside, the hay, the door): a half turn takes about three seconds, and never a third of a circle in under two.
 */
const TURN_SPEED = 1.1;
/** How far the head turns off the body to look the way it will go before the body comes round (radians), the most, by kind:
 * the sheep's neck is the most free (DEC-157). */
const HEAD_REACH = { horse: 0.75, cow: 0.8, sheep: 0.95 };
/** How far the head turns aside to look at a noise (DEC-158; wider than the look-ahead turn, DEC-159): the sheep's neck is
 * the most free. */
const GLANCE_REACH = { horse: 1.05, cow: 1.1, sheep: 1.3 };
/** How fast the head swings (radians a second). */
const HEAD_SPEED = 3.2;
/** How far the spine curves into a turn (DEC-190): the angle of the fore end against the middle, for each radian a second the
 * body turns at and for each radian it has still to turn, the most, and how fast it follows (a second to the power -1). */
const BEND_RATE = 0.3;
const BEND_GAP = 0.25;
const BEND_MOST = 0.25;
const BEND_EASE = 6;

/** The way an animal faces: its heading, or left and right if the scene gives only `facing`. */
const headingOf = (animal) => animal.heading ?? (animal.facing === 'left' ? Math.PI : 0);

/** `angle` moved towards `target` by at most `step`, the short way round. */
const turnTowards = (angle, target, step) => {
  const gap = wrap(target - angle);
  return Math.abs(gap) <= step ? target : wrap(angle + Math.sign(gap) * step);
};

/** The light of a plain day, until the scene says what the day is. */
const NOON = lightAt({ night: 0, golden: 0, sun: 0.5, moon: null }, { cloud: 0, storminess: 0 });

/**
 * @param {object} options
 * @param {{id: string, kind: string, coat: string}} options.spec
 * @param {Container} options.parent  the layer the animal stands in
 * @param {number} options.phase  where in the walk it begins
 * @param {number} [options.seed]
 * @param {number} [options.index]
 */
export function createAnimal3D({ spec, parent, phase, seed = 0, index = 0 }) {
  const size = SIZE[spec.kind] ?? 1;
  const pose = createAnimalPose({
    kind: spec.kind,
    phase,
    seed,
    index,
    model: MODEL[spec.kind] ?? spec.kind,
    size,
  });
  const rig = pose.rig;
  const rest = shapeOf(spec.kind, rig);
  const { joints } = BUILDERS[spec.kind];
  const look = COATS[spec.coat] ?? COATS.brown;

  const box = new Container(); // placed, mirrored and scaled by the scene
  const shadow = new Graphics()
    .ellipse(0, 0, SHADOW[spec.kind] * 1.12, 8)
    .fill({ color: 0x1b2610, alpha: 0.12 })
    .ellipse(0, 0, SHADOW[spec.kind], 5.5)
    .fill({ color: 0x1b2610, alpha: 0.2 });
  shadow.position.set(rig.pivot, 1);
  // The shadow and the mesh are in one container, scaled about the hooves.
  const body = new Container();
  body.scale.set(size);
  box.addChild(body);
  body.addChild(shadow);

  // The posed vertices are written into these every frame; the rest of the mesh does not change.
  const position = new Float32Array(rest.position);
  const normal = new Float32Array(rest.normal);
  const geometry = new Geometry({
    attributes: {
      aPosition: { buffer: position, format: 'float32x3' },
      aNormal: { buffer: normal, format: 'float32x3' },
      aPart: { buffer: rest.part, format: 'float32' },
      aShade: { buffer: rest.shade, format: 'float32' },
      aRest: { buffer: rest.position, format: 'float32x3' },
      aLeg: { buffer: rest.leg, format: 'float32x3' },
    },
    indexBuffer: rest.index,
  });
  const shader = Shader.from({
    gl: { vertex, fragment },
    resources: {
      animal: {
        uSlot: f32(0),
        uYaw: f32(0),
        uCoat: vec3(rgb(look.coat)),
        uCoatDark: vec3(rgb(look.dark)),
        uHair: vec3(rgb(look.hair)),
        uHoof: vec3(rgb(look.hoof)),
        uMuzzle: vec3(rgb(look.muzzle)),
        uPatches: f32(look.patches),
        uSunDir: vec3(NOON.dir),
        uSunColor: vec3(NOON.sun),
        uFill: vec3(NOON.fill),
      },
    },
  });
  const uniforms = shader.resources.animal.uniforms;
  const mesh = new Mesh({ geometry, shader });
  mesh.state.depthTest = true;
  mesh.state.depthMask = true;
  mesh.eventMode = 'none';
  body.addChild(mesh);
  parent.addChild(box);

  const set = (target, values) => {
    for (let i = 0; i < 3; i++) target[i] = values[i];
  };
  // Which way it faces on the ground: 0 to the right, PI to the left, a quarter turn towards the viewer (the scene gives the
  // way it walks, `animal.heading`, and the animal turns to it in a little time). The scene does not mirror the box: the mesh
  // itself turns, so it can be seen from the front and the back.
  let heading = null;
  let headYaw = 0; // how far the head is turned off the body (radians)
  let shake = 0; // the shake of the head of the last frame (radians, the horse)
  let glance = 0; // the glance of the last frame, -1 to 1 (game/secondary.js): the head looks aside at a noise
  let bend = 0; // how far the spine is curved into a turn now (radians, positive towards the viewer's side)
  let skinned = 0; // how many times the body was skinned (for tests: a hidden animal is not)
  let shadowLook = { shift: 0, stretch: 1, strength: 1 };
  const showShadow = () => {
    shadow.position.x = rig.pivot + shadowLook.shift * SHADOW[spec.kind];
    // Seen end on, the shadow is not as long.
    shadow.scale.x = shadowLook.stretch * (0.62 + 0.38 * Math.abs(Math.cos(heading ?? 0)));
    shadow.alpha = shadowLook.strength;
  };
  return {
    box,
    /**
     * @param {{pose: string, scale: number, depth?: number, heading?: number, facing?: string}} animal
     * @param {number} x  where its hooves are, in the scene's units
     * @param {number} y
     * @param {number} dt  seconds since the last frame
     * @param {number} seconds  the clock: the small movements are a function of it (game/secondary.js)
     */
    update(animal, x, y, dt, seconds = 0) {
      // Which way it faces, and how far back it stands: the depth buffer puts a near animal in front of a far one, as the
      // order of the children does. It turns before the legs are posed: they step as it comes round (`turned`).
      const target = headingOf(animal);
      const was = heading;
      // The head looks the way it will go first, and the body comes round after it: the body is slow to set off until the head
      // has swung out, and slow to arrive when the head has come back.
      const reach = HEAD_REACH[spec.kind] ?? 0.8;
      const gap = was === null ? 0 : wrap(target - was);
      // A glance at a noise only counts while the body keeps its way: in a turn the head already looks where it is going.
      const calm = 1 - Math.min(1, Math.abs(gap) / 0.35);
      const want =
        Math.max(-reach, Math.min(reach, gap)) + glance * (GLANCE_REACH[spec.kind] ?? 1.1) * calm;
      headYaw = turnTowards(headYaw, want, dt * HEAD_SPEED);
      const lead = Math.min(1, Math.abs(headYaw) / (0.7 * reach));
      const rate = TURN_SPEED * (0.15 + 0.85 * lead * lead * (3 - 2 * lead));
      heading = heading === null ? target : turnTowards(heading, target, dt * rate);
      const turned = was === null ? 0 : Math.abs(wrap(heading - was));
      const frame = pose.update(animal, x, y, dt, seconds, turned);
      glance = frame.glance;
      shake = frame.shake;
      // The spine curves into a turn: the fore end leads, the hind end follows (the head already looks the way it is going).
      const turning = was === null || dt <= 0 ? 0 : wrap(heading - was) / dt;
      const curve = Math.max(-BEND_MOST, Math.min(BEND_MOST, turning * BEND_RATE + gap * BEND_GAP));
      bend += (curve - bend) * Math.min(1, dt * BEND_EASE);
      const spine = spineOf(rig, { phase: frame.phase, swing: frame.swing, lie: frame.lie, bend });
      frame.splay = spine.splay;
      const matrices = jointMatrices(rig, joints, frame);
      const at = apply(matrices[JOINT.head], joints.head[0], -joints.head[1]);
      skinLooking(rest, matrices, position, normal, { yaw: headYaw + shake, at }, spine);
      skinned++;
      geometry.getBuffer('aPosition').update();
      geometry.getBuffer('aNormal').update();
      uniforms.uYaw = heading;
      showShadow();
      uniforms.uSlot = 0.8 - 1.6 * (animal.depth ?? 0);
    },
    /** The sun and the sky's light: `lightAt` of the scene's moment. */
    setLight(light) {
      set(uniforms.uSunDir, light.dir);
      set(uniforms.uSunColor, light.sun);
      set(uniforms.uFill, light.fill);
      shadowLook = light.shadow;
      showShadow();
    },
    settle(animal) {
      pose.settle(animal);
      heading = headingOf(animal);
      headYaw = 0;
      glance = 0;
      shake = 0;
      bend = 0;
      uniforms.uYaw = heading;
      showShadow();
    },
    /** The way the body faces now (it comes round to the animal's heading in a little time), or null before the first frame. */
    facing: () => heading,
    debug: () => ({ ...pose.debug(), heading, headYaw, shake, bend, skinned }),
    destroy() {
      box.destroy({ children: true });
      geometry.destroy();
    },
  };
}
