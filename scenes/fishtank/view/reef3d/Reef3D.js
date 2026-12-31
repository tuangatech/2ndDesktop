// Draws the 3D rock (DEC-123), as the plan of the tank gives it. Each rock is one mesh with depth; its
// colours are fixed once, the shader only adds grain, ripples of light and the haze of the water, and sways plants.
import { Container, Geometry, Graphics, Mesh, Shader } from 'pixi.js';
import { f32 } from '../../../../shared/three-d/uniforms.js';
import { DEPTH_GL, DEPTH_UNITS } from '../fish3d/heading.js';
import { clearDepth, pathCrossesFrontStone, stoneExit, stoneForce } from './avoid.js';
import { buildReef } from './reefPlan.js';

export { DEPTH_GL };

const vertex = `#version 300 es
in vec3 aPosition;
in vec4 aColor;
in vec2 aFlex;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;

uniform float uTime;
uniform float uDepthK;   // depth buffer per rock unit
uniform float uBase;     // the foot of the rock, as a fraction of the height of the tank
uniform float uRise;     // that fraction per rock unit

out vec3 vRest;
out vec3 vColour;
out float vUp;
out float vHigh;
out float vBack;
out float vStone;
out vec4 vColor;

void main() {
  vec3 p = aPosition;
  p.x += max(aFlex.x, 0.0) * sin(uTime * 1.1 + aFlex.y + p.y * 0.05);
  vec3 clip = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(p.x, -p.y, 1.0);
  gl_Position = vec4(clip.xy, -p.z * uDepthK, 1.0);
  vRest = aPosition;
  vStone = step(aFlex.x, -0.5);
  vColour = aColor.rgb;
  vUp = aColor.a * 2.0 - 1.0;
  vHigh = clamp(uBase - p.y * uRise, 0.0, 1.0);
  vBack = clamp(0.5 - p.z * uDepthK * 0.9, 0.0, 1.0);
  vColor = uColor * uWorldColorAlpha;
}
`;

const fragment = `#version 300 es
precision highp float;
in vec3 vRest;
in vec3 vColour;
in float vUp;
in float vHigh;
in float vBack;
in float vStone;
in vec4 vColor;

uniform float uTime;

out vec4 finalColor;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.23, 0.37));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float grain(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}

void main() {
  vec3 col = vColour * (0.86 + 0.28 * grain(vRest * 0.62));
  // Stone only: small pores with a lit lower lip, and a fine grit.
  vec3 at = vRest * 0.8 + 7.0;
  float pore = smoothstep(0.64, 0.8, grain(at));
  float lip = smoothstep(0.64, 0.8, grain(at + vec3(0.0, 0.45, 0.0)));
  col *= 1.0 + vStone * (0.3 * lip * (1.0 - pore) - 0.45 * pore + 0.3 * (grain(vRest * 2.0) - 0.5));
  float c1 = sin(vRest.x * 0.21 + uTime * 1.3 + 1.7 * sin(vRest.z * 0.17 - uTime));
  float c2 = sin(vRest.z * 0.19 - uTime * 1.1 + 1.5 * sin(vRest.x * 0.14 + uTime * 0.7));
  col += vec3(0.45, 0.65, 0.68) * pow(abs(c1 * c2), 3.0) * 0.45 * max(vUp, 0.0);
  // The colour of the water behind, as the background paints it.
  vec3 water = vHigh < 0.5 ? mix(vec3(0.61, 0.91, 0.89), vec3(0.25, 0.69, 0.77), vHigh * 2.0)
                           : mix(vec3(0.25, 0.69, 0.77), vec3(0.08, 0.31, 0.49), vHigh * 2.0 - 1.0);
  col = mix(col, water, 0.04 + 0.3 * vBack * vBack);
  finalColor = vec4(col, 1.0) * vColor;
}
`;

function makeMesh(data) {
  const geometry = new Geometry({
    attributes: {
      aPosition: { buffer: data.positions, format: 'float32x3' },
      aColor: { buffer: data.colors, format: 'unorm8x4' },
      aFlex: { buffer: data.flex, format: 'float32x2' },
    },
    indexBuffer: data.indices,
  });
  const shader = Shader.from({
    gl: { vertex, fragment },
    resources: { reef: { uTime: f32(0), uDepthK: f32(0), uBase: f32(0), uRise: f32(0) } },
  });
  const mesh = new Mesh({ geometry, shader });
  mesh.state.depthTest = true;
  mesh.state.depthMask = true;
  return { mesh, shader, geometry };
}

export class Reef3D {
  /** `data`: the rocks built with the app (baked.js), or null to build them here. */
  constructor(data = null) {
    this.container = new Container();
    this.shadows = new Container();
    /** What a fish swims round, in pixels of the tank (x, y, r) and tank depth (z, rz). */
    this.balls = [];
    /** Where bubbles rise from, in pixels, and at what depth of the tank. */
    this.vents = [];
    this.data = data;
    this.parts = null;
  }

  setLayout(layout, seed) {
    if (!this.parts) {
      this.data ??= buildReef(seed);
      this.parts = { main: makeMesh(this.data.main), side: makeMesh(this.data.side) };
      this.container.addChild(this.parts.side.mesh, this.parts.main.mesh);
    }
    for (const child of this.shadows.removeChildren()) child.destroy();
    this.balls = [];
    const { width, sandTop, floor, unit, swim } = layout;
    const widthUnits = width / unit;
    const foot = sandTop + (floor - sandTop) * 0.42;
    const main = this.data.main;
    const factor = Math.min(
      (widthUnits * 0.68) / main.width,
      ((swim.height / unit) * 0.84) / main.height,
    );
    const wide = layout.aspect >= 1.6;
    this.place(
      this.parts.main,
      main,
      width * (wide ? 0.59 : 0.52) - (main.width * factor * unit) / 2,
      foot,
      factor,
      layout,
    );
    this.parts.side.mesh.visible = wide;
    if (wide) this.place(this.parts.side, this.data.side, width * 0.05, foot, factor, layout);
    const s = factor * unit;
    const left = this.parts.main.mesh.x;
    // A little in front of the stone (14 rock units toward the viewer), so a chain is seen going up its face.
    const z = (14 * factor) / DEPTH_UNITS;
    this.vents = [
      { x: left + 222 * s, y: foot - 170 * s, z },
      { x: left + 34 * s, y: foot - 62 * s, z },
    ];
  }

  place(part, data, x, y, factor, layout) {
    const s = factor * layout.unit;
    part.mesh.position.set(x, y);
    part.mesh.scale.set(s);
    const u = part.shader.resources.reef.uniforms;
    u.uDepthK = (DEPTH_GL * factor) / DEPTH_UNITS;
    u.uBase = y / layout.height;
    u.uRise = s / layout.height;
    for (const ball of data.balls) {
      this.balls.push({
        x: x + ball.x * s,
        y: y - ball.y * s,
        r: ball.r * s,
        z: (ball.z * factor) / DEPTH_UNITS,
        rz: ((ball.rz ?? ball.r) * factor) / DEPTH_UNITS,
      });
    }
    const shadow = new Graphics()
      .ellipse(data.width / 2, 2, data.width * 0.54, data.width * 0.045)
      .fill({ color: 0x4a3a22, alpha: 0.3 });
    // A soft shadow under each weed of the sand, in the same drawing: no node more in the scene graph.
    for (const weed of data.shadows)
      shadow.ellipse(weed.x, -1, weed.r, weed.r * 0.22).fill({ color: 0x4a3a22, alpha: 0.28 });
    shadow.position.set(x, y);
    shadow.scale.set(s);
    this.shadows.addChild(shadow);
  }

  /** @see clearDepth */
  clearDepth(fish) {
    return clearDepth(this.balls, fish);
  }

  /** @see pathCrossesFrontStone */
  crossesFrontStone(from, to, radius) {
    return pathCrossesFrontStone(this.balls, from, to, radius);
  }

  /** @see stoneExit */
  stoneExit(fish) {
    return stoneExit(this.balls, fish);
  }

  /** @see stoneForce */
  stoneForce(fish, out) {
    return stoneForce(this.balls, fish, out);
  }

  update(time) {
    if (!this.parts) return;
    for (const part of Object.values(this.parts))
      part.shader.resources.reef.uniforms.uTime = time % (Math.PI * 200);
  }

  destroy() {
    this.container.destroy({ children: true });
    this.shadows.destroy({ children: true });
    for (const part of Object.values(this.parts ?? {})) {
      part.shader.destroy();
      part.geometry.destroy(true);
    }
  }
}
