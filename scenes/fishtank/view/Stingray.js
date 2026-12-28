// The little blue-spotted stingray of the reef (DEC-121): one mesh and its shadow on the sand, moved by rayWalk.js.
// It is seen a little from above, so the flat disc shows. It writes depth, far behind every fish, so fish swim over it.
import { Container, Geometry, Graphics, Mesh, Shader } from 'pixi.js';
import { sandRowY } from './layout.js';
import { buildRayShape } from './fish3d/rayShape.js';
import { createRay, startle, stepRay } from './rayWalk.js';
import { visual } from './visualConfig.js';

const cfg = visual.ray;

const vertex = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in vec2 aUV;
in float aPart;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;

uniform float uPhase;
uniform float uFlap;
uniform float uYaw;
uniform float uPitch;
uniform float uDepth;    // its place in the depth buffer
uniform highp float uSunk; // 0 in sight, 1 under the sand

out vec3 vRest;
out vec3 vNormal;
out vec2 vUV;
out vec4 vColor;
flat out int vPart;

vec2 turnBy(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
}

const float TILT = 0.52; // how far from above it is seen

void main() {
  vec3 p = aPosition;
  vec3 n = aNormal;
  int part = int(aPart + 0.5);

  // A wave runs from the front to the back of both wings; the tail trails after it.
  if (part == 0) {
    float out_ = clamp(abs(p.z) / 0.44, 0.0, 1.0);
    float ph = 7.0 * (0.5 - p.x) - uPhase;
    float lift = 0.13 * uFlap * pow(out_, 1.7);
    p.y += lift * sin(ph);
    float slope = lift * 1.7 / max(abs(p.z), 0.05) * sin(ph);
    n = normalize(n - vec3(0.0, 0.0, slope * sign(p.z)) * 0.6);
  } else if (part == 1) {
    float t = aUV.x;
    p.z += 0.11 * t * sin(3.5 * t - uPhase * 0.7) * (0.4 + uFlap);
    p.y += 0.05 * t * sin(2.0 * t - uPhase) * uFlap;
  }

  // Dug in, it lies flat, its eyes down with it.
  if (part == 2) p.y -= 0.075 * uSunk;
  else p.y *= 1.0 - 0.75 * uSunk;

  // The nose up or down, before it is turned to the way it goes.
  p.xy = turnBy(p.xy, uPitch);
  n.xy = turnBy(n.xy, uPitch);
  p.xz = turnBy(p.xz, uYaw);
  n.xz = turnBy(n.xz, uYaw);
  p.yz = turnBy(p.yz, TILT);
  n.yz = turnBy(n.yz, TILT);

  float perspective = 3.0 / (3.0 - p.z);
  vec2 local = vec2(p.x, -p.y) * perspective;
  vec3 clip = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(local, 1.0);
  gl_Position = vec4(clip.xy, uDepth - p.z * 0.03, 1.0);

  vRest = aPosition;
  vNormal = n;
  vUV = aUV;
  vColor = uColor * uWorldColorAlpha;
  vPart = part;
}
`;

const fragment = `#version 300 es
in vec3 vRest;
in vec3 vNormal;
in vec2 vUV;
in vec4 vColor;
flat in int vPart;

uniform highp float uSunk;

out vec4 finalColor;

const vec3 SKIN = vec3(0.64, 0.56, 0.33);
const vec3 SPOT = vec3(0.16, 0.56, 0.95);
const vec3 SAND = vec3(0.72, 0.63, 0.43);

float below(float edge, float v) {
  float w = fwidth(v) + 1e-5;
  return 1.0 - smoothstep(edge - w, edge + w, v);
}

vec2 hash2(vec2 p) {
  return fract(sin(vec2(dot(p, vec2(41.3, 289.1)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
}

// Round blue spots of different sizes, scattered one to a cell.
float spots(vec2 p) {
  vec2 cell = floor(p);
  float spot = 0.0;
  for (int i = -1; i <= 1; i++) {
    for (int j = -1; j <= 1; j++) {
      vec2 at = cell + vec2(float(i), float(j));
      vec2 h = hash2(at);
      float size = 0.14 + 0.2 * fract(h.x * 7.3);
      spot = max(spot, below(size, length(p - at - 0.15 - 0.7 * h)));
    }
  }
  return spot;
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 albedo = SKIN;
  float shine = 0.18;
  // Sand over it, from the rim in: grain by grain the real floor shows through, until a thin outline and the eyes are
  // left. The covered grains are dropped, not faded, so that nothing under the sand hides a fish from view.
  if (uSunk > 0.0 && vPart != 2) {
    float rim = vPart == 0 ? vUV.x : 0.0;
    float covered = clamp(uSunk * 1.6 - (1.0 - rim) * 0.6, 0.0, 1.0);
    float kept = rim > 0.9 ? 0.45 : 0.14;
    if (hash2(floor(vRest.xz * 70.0)).x < covered * (1.0 - kept)) discard;
  }
  if (vPart == 0) {
    float r = vUV.x;
    albedo *= 1.0 + 0.14 * sin(vRest.x * 31.0) * sin(vRest.z * 27.0);
    float spot = spots(vRest.xz * 9.5) * (1.0 - smoothstep(0.82, 0.92, r));
    albedo = mix(albedo, SPOT, spot);
    albedo = mix(albedo, SKIN * 1.35, smoothstep(0.86, 1.0, r));
    // The ridge along the back.
    albedo *= 1.0 - 0.18 * below(0.012, abs(vRest.z)) * (1.0 - smoothstep(0.15, 0.25, vRest.x));
  } else if (vPart == 1) {
    // Two blue stripes along the sides of the tail.
    float stripe = below(0.09, min(abs(vUV.y - 0.25), abs(vUV.y - 0.75)));
    albedo = mix(SKIN * 0.9, SPOT, stripe * (1.0 - smoothstep(0.85, 1.0, vUV.x)));
  } else {
    albedo = mix(vec3(0.03), vec3(0.85, 0.7, 0.25), smoothstep(0.3, 0.5, vUV.x));
    albedo = mix(albedo, SKIN * 0.8, smoothstep(0.78, 0.9, vUV.x));
    shine = 0.5;
  }
  if (vPart != 2) {
    albedo = mix(albedo, SAND, 0.75 * uSunk);
    shine *= 1.0 - uSunk;
  }
  vec3 light = normalize(vec3(-0.3, 0.85, 0.45));
  float diffuse = clamp((dot(n, light) + 0.45) / 1.45, 0.0, 1.0);
  vec3 col = albedo * (diffuse * vec3(1.08, 1.02, 0.92) * 0.85 + vec3(0.42, 0.5, 0.55));
  vec3 h = normalize(light + vec3(0.0, 0.0, 1.0));
  col += vec3(0.9, 0.97, 1.0) * pow(max(dot(n, h), 0.0), 40.0) * shine;
  // A little of the water between it and the viewer.
  col = mix(col, vec3(0.16, 0.55, 0.68), 0.1);
  finalColor = vec4(col, 1.0) * vColor;
}
`;

// Where the sand comes up around it while it digs: in turn, as shares of its length from the middle.
const DIG_SPOTS = [
  [-0.4, 0.1],
  [0.35, -0.05],
  [-0.1, 0.22],
  [0.15, -0.18],
];

export class Stingray {
  /** @param {(x:number, y:number, size?:number) => void} [puff]  raises sand at a point in pixels */
  constructor(puff = () => {}) {
    this.puff = puff;
    this.digs = 0;
    const shape = buildRayShape();
    this.geometry = new Geometry({
      attributes: {
        aPosition: { buffer: shape.positions, format: 'float32x3' },
        aNormal: { buffer: shape.normals, format: 'float32x3' },
        aUV: { buffer: shape.uvs, format: 'float32x2' },
        aPart: { buffer: shape.parts, format: 'float32' },
      },
      indexBuffer: shape.indices,
    });
    this.shader = Shader.from({
      gl: { vertex, fragment },
      resources: {
        ray: {
          uPhase: { value: 0, type: 'f32' },
          uDepth: { value: 0.87, type: 'f32' },
          uFlap: { value: 0, type: 'f32' },
          uYaw: { value: 0, type: 'f32' },
          uPitch: { value: 0, type: 'f32' },
          uSunk: { value: 0, type: 'f32' },
        },
      },
    });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.state.depthTest = true;
    this.mesh.state.depthMask = true;
    this.shadow = new Graphics().ellipse(0, 0, 0.5, 0.11).fill({ color: 0x5a4528 });
    this.container = new Container();
    this.container.eventMode = 'none';
    this.container.addChild(this.shadow, this.mesh);
    this.layout = null;
    this.state = null;
  }

  /** Its place in the depth buffer: 0.87 behind every fish, a smaller number nearer. */
  setDepth(depth) {
    this.shader.resources.ray.uniforms.uDepth = depth;
  }

  /** It keeps its place (as a share of the width) over a resize. */
  setLayout(layout, seed) {
    const widthUnits = layout.width / layout.unit;
    if (!this.state) this.state = createRay(seed, widthUnits);
    else if (this.layout) {
      const ratio = widthUnits / (this.layout.width / this.layout.unit);
      this.state.x *= ratio;
      this.state.target *= ratio;
    }
    this.layout = layout;
    this.update(0);
  }

  update(dt) {
    if (!this.layout) return;
    const { unit, width } = this.layout;
    const ground = sandRowY(this.layout, cfg.sandRow);
    const ray = stepRay(this.state, dt, width / unit, (ground / unit) * cfg.ceiling);
    const size = cfg.length * unit;
    const x = ray.x * unit;
    this.mesh.position.set(x, ground - ray.lift * unit);
    this.mesh.scale.set(size);
    // The shadow stays on the sand: smaller and fainter the higher the ray is.
    const high = Math.min(1, ray.lift / cfg.lift[1]);
    this.shadow.position.set(x, ground + 2 * unit);
    this.shadow.scale.set(size * (1 - 0.5 * high));
    this.shadow.alpha = 0.28 * (1 - 0.75 * high) * (1 - ray.sunk);
    const u = this.shader.resources.ray.uniforms;
    u.uPhase = ray.phase;
    u.uFlap = ray.flap;
    u.uYaw = ray.yaw;
    u.uPitch = ray.pitch;
    u.uSunk = ray.sunk;
    if (ray.puff) this.raiseSand(ray, x, ground + 2 * unit, size);
  }

  /** The sand of one step: at its nose, around it as it digs, or all over as it shakes off. */
  raiseSand(ray, x, ground, size) {
    if (ray.puff === 'nose') this.puff(x + Math.cos(ray.yaw) * 0.46 * size, ground, 1.35);
    else if (ray.puff === 'dig') {
      const [across, down] = DIG_SPOTS[this.digs++ % DIG_SPOTS.length];
      this.puff(x + across * size, ground + down * size, 1.2);
    } else {
      // Where it lay, though it may be on its way up already.
      for (const [across, down] of DIG_SPOTS)
        this.puff(x + across * size, ground + down * size, 1.8);
      this.puff(x, ground, 2.4);
    }
  }

  /** True when (x, y) in pixels is on the disc. */
  hit(x, y) {
    if (!this.layout) return false;
    const reach = (cfg.length * 0.6 + cfg.hitPadding) * this.layout.unit;
    const dx = (x - this.mesh.x) / reach;
    const dy = (y - this.mesh.y) / (reach * 0.55);
    return dx * dx + dy * dy <= 1;
  }

  /** A click on it: it takes off, away from the click. */
  poke(x) {
    const { width, unit } = this.layout;
    startle(this.state, x / unit, width / unit);
  }

  destroy() {
    this.container.destroy({ children: true });
    this.shader.destroy();
    this.geometry.destroy(true);
  }
}
