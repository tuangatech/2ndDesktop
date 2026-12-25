// The hay on the screen, in 3D (DEC-129): a shadow and one static mesh, in a box that the scene places and fades as it did for
// the flat hay sprite (`visible` and `alpha`). It is drawn by the shader of the animals with the colours of straw, so it
// is lit by the same sun and sorts by depth with the animals standing round it.
import { Buffer, BufferUsage, Container, Geometry, Graphics, Mesh, Shader } from 'pixi.js';
import { f32, vec3 } from '../../../shared/three-d/uniforms.js';
import { rgb } from './coats.js';
import { buildHay } from './hayShape.js';
import { lightAt } from './light.js';
import { fragment, vertex } from './shader.js';

const STRAW = { coat: '#ecd27c', dark: '#bf9c48', hair: '#d9b95c' };
const NOON = lightAt({ night: 0, golden: 0, sun: 0.5, moon: null }, { cloud: 0, storminess: 0 });

/**
 * @param {object} options
 * @param {Container} options.parent
 * @param {number} [options.depth]  where the heaps lie on the field, 0 at the fence to 1 at the bottom (the sort order)
 * @param {number} [options.seed]
 */
export function createHay3D({ parent, depth = 0.5, seed = 12 }) {
  const rest = buildHay(seed);
  const box = new Container();
  const shadow = new Graphics()
    .ellipse(0, 2, 74, 14)
    .fill({ color: 0x1b2610, alpha: 0.1 })
    .ellipse(0, 2, 62, 10)
    .fill({ color: 0x1b2610, alpha: 0.14 });
  box.addChild(shadow);
  // The hay never moves, so its place at rest is its place: one buffer on the graphics card serves both attributes
  // (before, the same array was uploaded twice, DEC-162). Two attributes on one buffer would be read as interleaved, so
  // both say their own stride and start.
  const place = new Buffer({ data: rest.position, usage: BufferUsage.VERTEX });
  const geometry = new Geometry({
    attributes: {
      aPosition: { buffer: place, format: 'float32x3', stride: 12, offset: 0, start: 0 },
      aNormal: { buffer: rest.normal, format: 'float32x3' },
      aPart: { buffer: rest.part, format: 'float32' },
      aShade: { buffer: rest.shade, format: 'float32' },
      aRest: { buffer: place, format: 'float32x3', stride: 12, offset: 0, start: 0 },
      aLeg: { buffer: rest.leg, format: 'float32x3' },
    },
    indexBuffer: rest.index,
  });
  const shader = Shader.from({
    gl: { vertex, fragment },
    resources: {
      animal: {
        uSlot: f32(0.8 - 1.6 * depth),
        uYaw: f32(0),
        uCoat: vec3(rgb(STRAW.coat)),
        uCoatDark: vec3(rgb(STRAW.dark)),
        uHair: vec3(rgb(STRAW.hair)),
        uHoof: vec3(rgb(STRAW.dark)),
        uMuzzle: vec3(rgb(STRAW.dark)),
        uPatches: f32(0),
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
  const set = (target, values) => {
    for (let i = 0; i < 3; i++) target[i] = values[i];
  };
  return {
    box,
    /** Moves the heap's place in the sort order with the animals. */
    setDepth(next) {
      uniforms.uSlot = 0.8 - 1.6 * next;
    },
    /** The sun and the sky's light, as for the animals. */
    setLight(light) {
      set(uniforms.uSunDir, light.dir);
      set(uniforms.uSunColor, light.sun);
      set(uniforms.uFill, light.fill);
      shadow.alpha = light.shadow.strength;
    },
    destroy() {
      box.destroy({ children: true });
      geometry.destroy();
    },
  };
}
