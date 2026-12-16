// One 3D animal on the screen (DEC-127): a shadow and a mesh, in a box that the scene places, mirrors and scales as it did
// for the sprites. It has the same four functions as animalView.js (`update`, `settle`, `debug`, and the `box`), so the scene
// does not know which one it holds; the pose is game/animalPose.js and the skinning is skeleton.js.
import { Container, Geometry, Graphics, Mesh, Shader } from 'pixi.js';
import { createAnimalPose } from '../game/animalPose.js';
import { COATS, rgb } from './coats.js';
import { JOINTS as COW_JOINTS, buildCow } from './cowShape.js';
import { JOINTS as HORSE_JOINTS, buildHorse } from './horseShape.js';
import { lightAt } from './light.js';
import { JOINTS as SHEEP_JOINTS, buildSheep } from './sheepShape.js';
import { fragment, vertex } from './shader.js';
import { jointMatrices, skin } from './skeleton.js';

/** The kinds that have a 3D body (the others stay flat until their shapes are built). */
const BUILDERS = {
  horse: { build: buildHorse, joints: HORSE_JOINTS },
  cow: { build: buildCow, joints: COW_JOINTS },
  sheep: { build: buildSheep, joints: SHEEP_JOINTS },
};
export const has3D = (kind) => Object.hasOwn(BUILDERS, kind);

/** The size of the shadow under each kind: half its width. */
const SHADOW = { horse: 52, cow: 58, sheep: 32 };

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

/** How long a turn about, through the depth, takes (seconds). */
const TURN_SECONDS = 0.6;

const approach = (value, target, step) =>
  value < target ? Math.min(target, value + step) : Math.max(target, value - step);

const f32 = (value) => ({ value, type: 'f32' });
const vec3 = (values) => ({ value: new Float32Array(values), type: 'vec3<f32>' });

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
  const pose = createAnimalPose({ kind: spec.kind, phase, seed, index });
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
  box.addChild(shadow);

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
    },
    indexBuffer: rest.index,
  });
  const shader = Shader.from({
    gl: { vertex, fragment },
    resources: {
      animal: {
        uSlot: f32(0),
        uFlip: f32(1),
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
  box.addChild(mesh);
  parent.addChild(box);

  // The scene has put its mirror on the box; the shader mirrors the animal itself (and turns it) instead, so that the
  // mirror can come half way through a turn.
  const applyHeading = () => {
    mesh.scale.x = box.scale.x < 0 ? -1 : 1;
    uniforms.uYaw = -Math.PI * Math.min(heading, 1 - heading);
    uniforms.uFlip = heading < 0.5 ? 1 : -1;
  };
  const set = (target, values) => {
    for (let i = 0; i < 3; i++) target[i] = values[i];
  };
  // Which way it faces: 0 to the right, 1 to the left, and in between it is turning through the depth (the nose goes
  // towards the viewer): the scene mirrors the box at once, the animal turns on its feet in a little time.
  let heading = null;
  let shadowLook = { shift: 0, stretch: 1, strength: 1 };
  const showShadow = () => {
    const sign = box.scale.x < 0 ? -1 : 1;
    shadow.position.x = rig.pivot + shadowLook.shift * SHADOW[spec.kind] * sign;
    shadow.scale.x = shadowLook.stretch;
    shadow.alpha = shadowLook.strength;
  };
  return {
    box,
    /**
     * @param {{pose: string, scale: number, depth?: number}} animal
     * @param {number} x  where its hooves are, in the scene's units
     * @param {number} y
     * @param {number} dt  seconds since the last frame
     * @param {number} seconds  the clock: the small movements are a function of it (game/secondary.js)
     */
    update(animal, x, y, dt, seconds = 0) {
      const frame = pose.update(animal, x, y, dt, seconds);
      skin(rest, jointMatrices(rig, joints, frame), position, normal);
      geometry.getBuffer('aPosition').update();
      geometry.getBuffer('aNormal').update();
      // Which way it faces (the scene mirrors the box) and how far back it stands: the depth buffer puts a near animal in
      // front of a far one, as the order of the children does.
      const target = box.scale.x < 0 ? 1 : 0;
      heading = heading === null ? target : approach(heading, target, dt / TURN_SECONDS);
      applyHeading();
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
      heading = animal.facing === 'left' ? 1 : 0;
    },
    debug: () => ({ ...pose.debug(), heading }),
    destroy() {
      box.destroy({ children: true });
      geometry.destroy();
    },
  };
}
