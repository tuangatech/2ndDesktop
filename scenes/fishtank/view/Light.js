// Light from the surface (DEC-121): a slow net of light on the sand and a few faint shafts in the water. Two
// rectangles with a shader each, in the layers the tank keeps for them (`floorLight`, `shafts`). The pattern comes
// from the scene's own time, so it stands still while the tank is paused.
import { Container, Geometry, Mesh, Shader } from 'pixi.js';
import { visual } from './visualConfig.js';

const cfg = visual.light;
// Every speed in the shaders is a whole number of hundredths, so the whole pattern repeats after this many seconds
// and the time can be wrapped without a jump.
const REPEAT = 200 * Math.PI;

const vertex = `#version 300 es
in vec2 aPosition;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;

uniform vec2 uSize; // of the rectangle, in units

out vec2 vAt; // units from its top left corner
out vec4 vColor;

void main() {
  vAt = aPosition * uSize;
  vColor = uColor * uWorldColorAlpha;
  mat3 matrix = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((matrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
}
`;

// The net of light is where the borders between moving cells are.
const sand = `#version 300 es
in vec2 vAt;
in vec4 vColor;

uniform float uTime;
uniform float uStrength;
uniform float uCell;
uniform float uWave; // how far the edge of the sand waves up and down, in units

out vec4 finalColor;

vec2 hash2(vec2 p) {
  return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
}

float net(vec2 p, float t) {
  vec2 cell = floor(p);
  float near = 8.0;
  float next = 8.0;
  for (int i = -1; i <= 1; i++) {
    for (int j = -1; j <= 1; j++) {
      vec2 at = cell + vec2(float(i), float(j));
      vec2 h = hash2(at);
      vec2 point = at + 0.5 + 0.38 * sin(t * (0.6 + floor(h * 100.0) / 100.0) + 6.2831 * h.yx);
      float d = length(p - point);
      if (d < near) {
        next = near;
        near = d;
      } else if (d < next) {
        next = d;
      }
    }
  }
  return 1.0 - smoothstep(0.0, 0.32, next - near);
}

void main() {
  // The sand is seen at a slant, so a cell is wider than it is high.
  vec2 p = vec2(vAt.x, vAt.y * 2.4) / uCell;
  p.x += 0.25 * sin(p.y * 1.3 + uTime * 0.35);
  float light = net(p, uTime);
  // Brighter in some places than in others, and these places drift.
  light *= 0.6 + 0.4 * sin(vAt.x * 0.021 - uTime * 0.23) * sin(vAt.x * 0.0087 + uTime * 0.11);
  // Nothing above the edge of the sand: the same wave as the edge itself (TankScene.sandEdge).
  float edge = (sin(vAt.x * 0.012) + 0.5 * sin(vAt.x * 0.031 + 1.3)) * uWave;
  float onSand = smoothstep(0.0, 5.0, vAt.y - uWave * 1.5 - edge);
  float a = light * onSand * uStrength;
  finalColor = vec4(vec3(1.0, 0.97, 0.82) * a, a) * vColor;
}
`;

const shafts = `#version 300 es
in vec2 vAt;
in vec4 vColor;

uniform float uTime;
uniform float uStrength;
uniform float uDeep; // how far down they reach, in units

out vec4 finalColor;

void main() {
  // Slanting down to the right, three widths of beam that drift past one another.
  float u = vAt.x - vAt.y * 0.32;
  float beam = sin(u * 0.051 + uTime * 0.13) + sin(u * 0.087 - uTime * 0.09 + 1.7)
    + 0.6 * sin(u * 0.149 + uTime * 0.21 + 4.1);
  float light = smoothstep(0.7, 2.4, beam);
  float depth = clamp(1.0 - vAt.y / uDeep, 0.0, 1.0);
  float a = light * depth * depth * uStrength;
  finalColor = vec4(vec3(0.92, 1.0, 0.95) * a, a) * vColor;
}
`;

const f32 = (value) => ({ value, type: 'f32' });

export class Light {
  constructor() {
    // One rectangle of side 1 for both; a mesh is placed and stretched over its part of the tank.
    this.geometry = new Geometry({
      attributes: {
        aPosition: { buffer: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), format: 'float32x2' },
      },
      indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    const make = (fragment, uniforms) => {
      const shader = Shader.from({
        gl: { vertex, fragment },
        resources: {
          light: {
            uTime: f32(0),
            uSize: { value: new Float32Array([1, 1]), type: 'vec2<f32>' },
            ...uniforms,
          },
        },
      });
      const mesh = new Mesh({ geometry: this.geometry, shader });
      const container = new Container();
      container.eventMode = 'none';
      container.addChild(mesh);
      return { shader, mesh, container, uniforms: shader.resources.light.uniforms };
    };
    this.sand = make(sand, {
      uStrength: f32(cfg.sand),
      uCell: f32(cfg.cell),
      uWave: f32(visual.sand.waveAmplitude),
    });
    this.shafts = make(shafts, { uStrength: f32(cfg.shafts), uDeep: f32(1) });
  }

  setLayout({ width, height, sandTop, unit }) {
    const place = (part, top, bottom) => {
      part.mesh.position.set(0, top);
      part.mesh.scale.set(width, bottom - top);
      part.uniforms.uSize[0] = width / unit;
      part.uniforms.uSize[1] = (bottom - top) / unit;
    };
    // From just above the highest wave of the edge of the sand to the bottom.
    place(this.sand, sandTop - visual.sand.waveAmplitude * 1.5 * unit, height);
    place(this.shafts, 0, sandTop);
    this.shafts.uniforms.uDeep = (sandTop / unit) * cfg.shaftDepth;
  }

  /** @param {number} time  the scene's time in seconds */
  update(time) {
    // Wrapped, so the numbers in the shader stay small.
    const t = time % REPEAT;
    this.sand.uniforms.uTime = t;
    this.shafts.uniforms.uTime = t;
  }

  destroy() {
    for (const part of [this.sand, this.shafts]) {
      part.container.destroy({ children: true });
      part.shader.destroy();
    }
    this.geometry.destroy(true);
  }
}
