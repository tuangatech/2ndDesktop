// Bubbles with depth (DEC-123, step 4b): a bubble has a place in the depth of the tank, the rock and the fish hide it
// when they are in front, and it is drawn as a glass ball (a rim, a point of light) and not as a flat ring. One mesh
// for all of them, rewritten every frame, so it costs one draw. It does what BubbleSystem (../Bubbles.js) does and
// has the same interface, so the emitters and the fish do not know which one they use.
import { Container, Geometry, Mesh, Shader } from 'pixi.js';
import { DEPTH_GL } from '../fish3d/heading.js';
import { visual } from '../visualConfig.js';

const config = visual.bubbles;
const rand = (min, max) => min + Math.random() * (max - min);

const vertex = `#version 300 es
in vec2 aCenter;
in vec2 aCorner;
in vec3 aInfo;   // the radius in pixels, the place in the depth buffer, the opacity

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;

out vec2 vCorner;
out float vOpacity;
out float vFar;

void main() {
  vec2 p = aCenter + aCorner * aInfo.x;
  vec3 clip = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(p, 1.0);
  gl_Position = vec4(clip.xy, aInfo.y, 1.0);
  vCorner = aCorner;
  vOpacity = aInfo.z;
  // 0 at the front of the tank, 1 at the back.
  vFar = clamp(aInfo.y / ${DEPTH_GL.toFixed(2)} * 0.5 + 0.5, 0.0, 1.0);
}
`;

const fragment = `#version 300 es
precision highp float;
in vec2 vCorner;
in float vOpacity;
in float vFar;
out vec4 finalColor;

void main() {
  float r2 = dot(vCorner, vCorner);
  if (r2 >= 1.0) discard;
  // The ball as it would be seen: the way its surface faces, with the light high on the left.
  vec3 n = vec3(vCorner.x, -vCorner.y, sqrt(1.0 - r2));
  vec3 light = normalize(vec3(-0.5, 0.6, 0.62));
  float rim = pow(1.0 - n.z, 2.4);
  // The light that comes through and shows on the far side, low on the right.
  float through = pow(max(dot(n, -light), 0.0), 3.0) * rim;
  float glint = pow(max(dot(reflect(-light, n), vec3(0.0, 0.0, 1.0)), 0.0), 34.0);
  float edge = 1.0 - smoothstep(0.9, 1.0, sqrt(r2));
  float body = 0.13 + 0.9 * rim + 0.42 * through + 1.0 * glint;
  vec3 tint = mix(vec3(0.82, 0.95, 1.0), vec3(1.0), clamp(glint * 2.0 + rim * 0.4, 0.0, 1.0));
  // Far bubbles are paler, like the fish.
  float a = clamp(body, 0.0, 1.0) * edge * vOpacity * (1.0 - 0.3 * vFar);
  finalColor = vec4(tint * a, a);
}
`;

const f32 = (n) => new Float32Array(n);

export class Bubbles3D {
  constructor() {
    this.container = new Container();
    this.container.eventMode = 'none';
    const size = config.poolSize;
    this.size = size;
    this.center = f32(size * 8);
    this.info = f32(size * 12);
    const corner = f32(size * 8);
    for (let i = 0; i < size; i++) corner.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8);
    const indices = new Uint16Array(size * 6);
    for (let i = 0; i < size; i++)
      indices.set(
        [0, 1, 2, 0, 2, 3].map((k) => k + i * 4),
        i * 6,
      );
    this.geometry = new Geometry({
      attributes: {
        aCenter: { buffer: this.center, format: 'float32x2' },
        aCorner: { buffer: corner, format: 'float32x2' },
        aInfo: { buffer: this.info, format: 'float32x3' },
      },
      indexBuffer: indices,
    });
    this.shader = Shader.from({ gl: { vertex, fragment } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.eventMode = 'none';
    // Read against the depth of the rock and the fish, written never: a bubble does not hide what is behind it.
    this.mesh.state.depthTest = true;
    this.mesh.state.depthMask = false;
    this.container.addChild(this.mesh);
    this.pool = Array.from({ length: size }, (_, slot) => ({ slot }));
    this.free = [...this.pool];
    this.active = [];
    this.unit = 1;
    this.surfaceY = 0;
    /** The player's "Bubbles" choice: 1 is all of a chain, a third makes it shorter, 0 makes no bubble at all. */
    this.level = 1;
    this.dirty = false;
  }

  setLevel(level) {
    this.level = level;
    if (level === 0) this.clear();
  }

  /** Drops every running bubble. */
  clear() {
    for (const bubble of this.active) this.hide(bubble);
    this.free = [...this.pool];
    this.active = [];
    this.upload();
  }

  /** Called on a resize: the unit and the surface line change, and running bubbles are dropped. */
  setSize(unit, surfaceY) {
    this.unit = unit;
    this.surfaceY = surfaceY;
    this.clear();
  }

  /**
   * Releases one bubble at (x, y), `diameter` pixels across, at depth `z` of the tank (-1 back, 1 front). If the
   * pool is empty or bubbles are off the bubble is skipped.
   */
  emit(x, y, diameter, z = 0.3) {
    if (this.level === 0) return;
    const bubble = this.free.pop();
    if (!bubble) return;
    const u = this.unit;
    bubble.x0 = x;
    bubble.y = y;
    bubble.startY = y;
    bubble.diameter = diameter;
    bubble.z = z;
    bubble.speed = rand(config.riseMin, config.riseMax) * u;
    bubble.wobbleAmp = rand(...config.wobbleAmplitude) * u;
    bubble.wobbleSpeed = rand(...config.wobbleSpeed);
    bubble.phase = rand(0, Math.PI * 2);
    bubble.age = 0;
    bubble.popAge = -1;
    bubble.opacity = config.alpha;
    this.active.push(bubble);
    this.place(bubble, 1);
  }

  /** Writes a bubble's four corners. */
  place(bubble, growth) {
    const x =
      bubble.x0 + Math.sin(bubble.age * bubble.wobbleSpeed + bubble.phase) * bubble.wobbleAmp;
    // Nearer is a little bigger, as the fish are. A little in front of a fish of the same depth, so a bubble from
    // its mouth is not cut by it.
    const radius = (bubble.diameter * growth * (0.97 + 0.27 * bubble.z)) / 2;
    const depth = -DEPTH_GL * bubble.z - 0.01;
    this.write(bubble.slot, x, bubble.y, radius, depth, bubble.opacity);
  }

  write(slot, x, y, radius, depth, opacity) {
    for (let k = 0; k < 4; k++) {
      this.center[slot * 8 + k * 2] = x;
      this.center[slot * 8 + k * 2 + 1] = y;
      this.info[slot * 12 + k * 3] = radius;
      this.info[slot * 12 + k * 3 + 1] = depth;
      this.info[slot * 12 + k * 3 + 2] = opacity;
    }
    this.dirty = true;
  }

  hide(bubble) {
    this.write(bubble.slot, 0, 0, 0, 0, 0);
  }

  upload() {
    if (!this.dirty) return;
    this.dirty = false;
    this.geometry.getBuffer('aCenter').update();
    this.geometry.getBuffer('aInfo').update();
  }

  update(dt) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const bubble = this.active[i];
      bubble.age += dt;
      if (bubble.popAge < 0) {
        bubble.y -= bubble.speed * dt;
        const travelled = bubble.startY - bubble.y;
        const total = Math.max(1, bubble.startY - this.surfaceY);
        this.place(bubble, 1 + config.growth * Math.min(1, travelled / total));
        if (bubble.y <= this.surfaceY + bubble.diameter * 0.4) bubble.popAge = 0;
      } else {
        // The tiny ring at the surface: grows a little and fades.
        bubble.popAge += dt;
        const t = Math.min(1, bubble.popAge / config.popSeconds);
        bubble.opacity = config.alpha * (1 - t);
        this.place(bubble, 1 + config.growth + 0.7 * t);
        if (t >= 1) {
          this.hide(bubble);
          this.active.splice(i, 1);
          this.free.push(bubble);
        }
      }
    }
    this.upload();
  }

  destroy() {
    this.container.destroy({ children: true });
    this.shader.destroy();
    this.geometry.destroy(true);
  }
}
