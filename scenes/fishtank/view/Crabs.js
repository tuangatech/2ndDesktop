// The crabs of the reef (DEC-120, DEC-122): one mesh each and its shadow, moved by crabWalk.js, posed by
// fish3d/crabShape.js. They stand on the sand, in front of the back decor and behind the stingray, the fish and the
// front decor. A click on one makes it scuttle away, and so does the stingray coming low over it.
import { Container, Geometry, Graphics, Mesh, Shader } from 'pixi.js';
import { sandRowY } from './layout.js';
import { crabCountFor, createCrab, isMoving, keepOff, scuttle, stepCrab } from './crabWalk.js';
import { fragment, vertex } from './fish3d/crabShader.js';
import { createCrabShape, STRIDE } from './fish3d/crabShape.js';
import { visual } from './visualConfig.js';

const cfg = visual.crab;

/** One crab's mesh and shadow. `node` is at its feet, in pixels of the tank. */
function createView(shader) {
  const shape = createCrabShape();
  const geometry = new Geometry({
    attributes: {
      aPosition: { buffer: shape.positions, format: 'float32x3' },
      aNormal: { buffer: shape.normals, format: 'float32x3' },
      aUV: { buffer: shape.uvs, format: 'float32x2' },
      aPart: { buffer: shape.parts, format: 'float32' },
    },
    indexBuffer: shape.indices,
  });
  const mesh = new Mesh({ geometry, shader });
  mesh.state.depthTest = true;
  mesh.state.depthMask = true;
  const shadow = new Graphics().ellipse(0, 0, 0.7, 0.13).fill({ color: 0x5a4528, alpha: 0.3 });
  const node = new Container();
  node.addChild(shadow, mesh);
  return { node, mesh, shadow, shape, geometry };
}

export class Crabs {
  constructor() {
    // One shader for all of them: everything that differs from crab to crab is in the vertices.
    this.shader = Shader.from({
      gl: { vertex, fragment },
      resources: { crab: { uDepth: { value: 0.95, type: 'f32' } } },
    });
    /** Where its feet are in the sand band (a fraction of the band). */
    this.row = cfg.sandRow;
    this.container = new Container();
    this.container.eventMode = 'none';
    this.layout = null;
    this.crabs = [];
    this.time = 0;
  }

  /**
   * Walks in front of the 3D rock, on the sand below its foot (DEC-123): nearer than the rock in the depth buffer,
   * farther than the stingray, which lies in front of it.
   */
  inFrontOfRock(row, depth) {
    this.row = row;
    this.shader.resources.crab.uniforms.uDepth = depth;
  }

  /** (Re)builds the crabs for this tank size; each keeps its place (as a share of the width) over a resize. */
  setLayout(layout, seed) {
    const previous = this.layout;
    const widthUnits = layout.width / layout.unit;
    if (this.crabs.length === 0) {
      const count = crabCountFor(seed);
      for (let i = 0; i < count; i++) {
        const view = createView(this.shader);
        this.container.addChild(view.node);
        const state = createCrab(seed, i, widthUnits);
        this.crabs.push({ state, view, cycle: i * 0.3, amp: 0, lastX: state.x });
      }
    } else if (previous) {
      const before = previous.width / previous.unit;
      for (const crab of this.crabs) crab.state.x *= widthUnits / before;
    }
    this.layout = layout;
    for (const crab of this.crabs) {
      stepCrab(crab.state, 0, widthUnits);
      crab.lastX = crab.state.x;
      const size = cfg.size * layout.unit;
      crab.view.mesh.scale.set(size);
      crab.view.shadow.scale.set(size);
    }
    this.place();
  }

  place() {
    const { unit } = this.layout;
    const baseY = sandRowY(this.layout, this.row);
    this.crabs.forEach((crab, i) => {
      // Now and then it opens its claws, one crab not at the same moment as the other.
      const pinch = Math.max(0, Math.sin(this.time * 1.3 + i * 2.4)) ** 10;
      // A crab that stands with its claws still is not posed again: most of the time it does.
      const stance = crab.amp === 0 ? `still ${pinch.toFixed(2)}` : '';
      if (!stance || stance !== crab.stance) {
        crab.view.shape.pose(crab.cycle, crab.amp, pinch);
        crab.view.geometry.getBuffer('aPosition').update();
        crab.view.geometry.getBuffer('aNormal').update();
      }
      crab.stance = stance;
      crab.view.node.position.set(crab.state.x * unit, baseY);
    });
  }

  /** @param {{x:number, lift:number}} [ray]  where the stingray is, in units */
  update(dt, ray) {
    if (!this.layout) return;
    this.time += dt;
    const widthUnits = this.layout.width / this.layout.unit;
    for (const crab of this.crabs) {
      if (ray && ray.lift < cfg.rayLift) keepOff(crab.state, ray.x, widthUnits);
      stepCrab(crab.state, dt, widthUnits);
      // The steps follow the ground it covers, so a foot that is down does not slide.
      crab.cycle = (crab.cycle + (crab.state.x - crab.lastX) / (4 * STRIDE * cfg.size)) % 1;
      crab.lastX = crab.state.x;
      const walking = isMoving(crab.state) ? 1 : 0;
      crab.amp += (walking - crab.amp) * (1 - Math.exp(-10 * dt));
      if (!walking && crab.amp < 0.005) crab.amp = 0;
    }
    this.place();
  }

  /** The crab under (x, y) in pixels, or null. */
  hit(x, y) {
    if (!this.layout) return null;
    const pad = cfg.hitPadding * this.layout.unit;
    const size = cfg.size * this.layout.unit;
    for (const crab of this.crabs) {
      const { x: cx, y: cy } = crab.view.node;
      if (Math.abs(x - cx) <= size * 0.75 + pad && y <= cy + pad && y >= cy - size * 0.65 - pad)
        return crab;
    }
    return null;
  }

  /** A click on a crab: it runs a few steps away from the click. */
  poke(crab, x) {
    scuttle(crab.state, x / this.layout.unit);
  }

  /** The meshes and the shader are not freed by destroying the scene graph. */
  destroy() {
    this.container.destroy({ children: true });
    this.shader.destroy();
    for (const crab of this.crabs) crab.view.geometry.destroy(true);
  }
}
