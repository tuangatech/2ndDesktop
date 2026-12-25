// One 3D animal on the screen: a mesh posed by a kind (`duck.js`, `deer.js`, `heron.js`) every frame, and its reflection, in a
// box that the scene places and scales (centimetres to design units). Several animals of one kind share their rest shape.
import { Container, Geometry, Mesh, Shader } from 'pixi.js';
import { f32, vec3 } from '../../../shared/three-d/uniforms.js';
import { fragment, vertex } from './shader.js';
import { skin } from './skin3.js';

/** The light of a plain day, until the scene says what the day is. */
export const NOON = Object.freeze({
  dir: [-0.35, 0.8, 0.5],
  sun: [1, 0.96, 0.88],
  fill: [0.52, 0.58, 0.68],
});

/** How far from the side the animals are seen (radians): a little from above, so that the back and the water show. */
export const TILT = 0.2;

/**
 * @param {object} options
 * @param {{mesh: object}} options.shape  the rest shape of its kind
 * @param {(shape: object, frame: object) => number[][]} options.pose  the transforms of the joints for a frame
 * @param {Container} options.parent
 * @param {boolean} [options.glass]  see-through (the wings of an insect): it does not hide what is drawn behind it
 * @param {number} [options.soft]  0 to 1: the light wraps round it, so that a face turned from the sun is not dark (thin wings
 *   that the light shines through)
 */
export function createAnimal3D({ shape, pose, parent, glass = false, soft = 0 }) {
  const { mesh: rest } = shape;
  const box = new Container();
  const position = new Float32Array(rest.position);
  const normal = new Float32Array(rest.normal);
  const geometry = new Geometry({
    attributes: {
      aPosition: { buffer: position, format: 'float32x3' },
      aNormal: { buffer: normal, format: 'float32x3' },
      aColor: { buffer: rest.colour, format: 'float32x3' },
    },
    indexBuffer: rest.index,
  });
  const make = (mirror) => {
    const shader = Shader.from({
      gl: { vertex, fragment },
      resources: {
        animal: {
          uSlot: f32(0),
          uTilt: f32(TILT),
          uWater: f32(-1000),
          uMirror: f32(mirror ? 1 : 0),
          uCut: f32(0),
          uSoft: f32(soft),
          uSunDir: vec3(NOON.dir),
          uSunColor: vec3(NOON.sun),
          uFill: vec3(NOON.fill),
        },
      },
    });
    const mesh = new Mesh({ geometry, shader });
    mesh.state.depthTest = true;
    mesh.state.depthMask = !glass;
    mesh.eventMode = 'none';
    return { mesh, uniforms: shader.resources.animal.uniforms };
  };
  const reflection = make(true);
  const body = make(false);
  // the reflection first (it lies under the animal), and a little farther away in depth
  box.addChild(reflection.mesh, body.mesh);
  reflection.mesh.visible = false;
  parent.addChild(box);
  let posed = 0;

  const set = (target, values) => {
    for (let i = 0; i < 3; i++) target[i] = values[i];
  };

  return {
    box,
    /**
     * @param {object} frame  what the kind's pose reads, and:
     * @param {number} frame.x  where its feet are on the screen
     * @param {number} frame.y
     * @param {number} frame.scale  design units a centimetre
     * @param {number} [frame.alpha]
     * @param {number} [frame.water]  the height of the water in cm above where it stands (the legs are cut there); omit on land
     * @param {number} [frame.mirror]  how much of the reflection shows, 0 to 1 (needs `water`)
     * @param {number} [frame.tilt]
     */
    update(frame, light = NOON) {
      const matrices = pose(shape, frame);
      skin(rest, matrices, position, normal);
      geometry.getBuffer('aPosition').update();
      geometry.getBuffer('aNormal').update();
      posed++;
      box.position.set(frame.x, frame.y);
      box.scale.set(frame.scale);
      box.alpha = frame.alpha ?? 1;
      const slot = 0.5 - (frame.y - 600) / 1500;
      const water = frame.water ?? -1000;
      for (const side of [body, reflection]) {
        const u = side.uniforms;
        u.uSlot = side === body ? slot : slot + 0.02;
        u.uTilt = frame.tilt ?? TILT;
        u.uWater = water;
        set(u.uSunDir, light.dir);
        set(u.uSunColor, light.sun);
        set(u.uFill, light.fill);
      }
      const mirror = frame.mirror ?? 0;
      reflection.mesh.visible = mirror > 0.01 && frame.water !== undefined;
      reflection.mesh.alpha = 0.32 * mirror;
    },
    /** For tests: how many times it was posed. */
    posed: () => posed,
    destroy() {
      box.destroy({ children: true });
      geometry.destroy();
    },
  };
}
