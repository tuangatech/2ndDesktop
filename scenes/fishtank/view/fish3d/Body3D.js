// How one 3D fish is drawn (DEC-121): one mesh with depth, bent and turned by the vertex shader and coloured per
// pixel. Fish.js says what the fish does; this file only draws it.
import { Container, Geometry, Mesh, Shader } from 'pixi.js';
import { f32, vec3 } from '../../../../shared/three-d/uniforms.js';
import { profiles } from './profiles.js';
import { buildShape } from './shape.js';
import { fragment, vertex } from './shader.js';
import { skins } from './skins.js';

/** Species that can be drawn in 3D. */
export const has3D = (id) => Object.hasOwn(profiles, id) && Object.hasOwn(skins, id);

// One mesh per species, shared by its fish and kept for the life of the page.
const shapes = new Map();

function shapeOf(id) {
  let entry = shapes.get(id);
  if (!entry) {
    const shape = buildShape(profiles[id]);
    const geometry = new Geometry({
      attributes: {
        aPosition: { buffer: shape.positions, format: 'float32x3' },
        aNormal: { buffer: shape.normals, format: 'float32x3' },
        aUV: { buffer: shape.uvs, format: 'float32x2' },
        aPart: { buffer: shape.parts, format: 'float32' },
        aFlex: { buffer: shape.flex, format: 'float32' },
      },
      indexBuffer: shape.indices,
    });
    entry = { geometry, hinges: shape.hinges };
    shapes.set(id, entry);
  }
  return entry;
}

// Depth shading never exceeds 15% on fish (DEC-121).
const HAZE = 0.15;

const setColour = (target, hex) => {
  target[0] = ((hex >> 16) & 255) / 255;
  target[1] = ((hex >> 8) & 255) / 255;
  target[2] = (hex & 255) / 255;
};

export class Body3D {
  /** @param {object} species  from data/species.json */
  constructor(species) {
    const { geometry, hinges } = shapeOf(species.id);
    const look = profiles[species.id];
    this.shader = Shader.from({
      gl: { vertex, fragment: fragment(skins[species.id]) },
      resources: {
        fish: {
          uPhase: f32(0),
          uAmp: f32(1),
          uBend: f32(0),
          uYaw: f32(0),
          uPitch: f32(0),
          uRoll: f32(0),
          uSlot: f32(0),
          uSway: f32(look.sway ?? 1),
          uWaveK: f32(look.waveK ?? 6.6),
          uFlex: f32(look.flex ?? 1),
          uPectoral: vec3(hinges.pectoral),
          uPelvic: vec3(hinges.pelvic),
          uTime: f32(0),
          uHaze: f32(0),
          uWater: vec3([0.16, 0.55, 0.68]),
          uBody: vec3([1, 1, 1]),
          uFin: vec3([1, 1, 1]),
          uAccent: vec3([1, 1, 1]),
        },
      },
    });
    this.uniforms = this.shader.resources.fish.uniforms;
    /** How pale a fish at the very back gets. */
    this.hazeMost = HAZE;
    this.mesh = new Mesh({ geometry, shader: this.shader });
    this.mesh.state.depthTest = true;
    this.mesh.state.depthMask = true;
    this.container = new Container();
    this.container.addChild(this.mesh);
    this.container.eventMode = 'none';
  }

  setTints(tints) {
    setColour(this.uniforms.uBody, tints.body);
    setColour(this.uniforms.uFin, tints.fin);
    setColour(this.uniforms.uAccent, tints.accent ?? tints.fin);
  }

  /** The tail beat: `phase` in radians, `strength` 1 at a normal swim (more for a wiggle). */
  wave(phase, strength, time = 0) {
    const u = this.uniforms;
    u.uPhase = phase % (Math.PI * 200);
    u.uAmp = Math.min(1.7, strength);
    u.uTime = time % (Math.PI * 200);
  }

  /** Which way it points and how deep it is (heading.js); farther back it is a little hazier. */
  turn(yaw, bend, roll, z) {
    const u = this.uniforms;
    u.uYaw = yaw;
    u.uBend = bend;
    u.uRoll = roll;
    u.uHaze = this.hazeMost * (1 - (z + 1) / 2);
  }

  /**
   * @param {number} x
   * @param {number} y  the middle of the fish, in pixels of the tank
   * @param {number} pitch  the tilt on screen, in radians
   * @param {number} faceScale  the cosine of the heading: its sign says which way it faces
   * @param {number} lengthPx  the length of the fish on screen
   * @param {number} swell  1, or a little more just after a meal
   */
  place(x, y, pitch, faceScale, lengthPx, swell) {
    this.container.position.set(x, y);
    this.mesh.scale.set(lengthPx * swell);
    // The pitch of the screen turns the other way for a fish that faces left; it changes over as the fish comes round
    // to face the viewer, not in one frame (a quarter turn is enough), or its tilt jumps in the middle of a turn.
    this.uniforms.uPitch = -pitch * Math.max(-1, Math.min(1, faceScale * 3));
  }

  /** Which of two overlapping fish is in front: -0.9 (nearest) to 0.9 (farthest). */
  setSlot(slot) {
    this.uniforms.uSlot = slot;
  }

  destroy() {
    this.container.destroy({ children: true });
    this.shader.destroy();
  }
}
