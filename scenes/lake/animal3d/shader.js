// How the lake's animals are drawn: the vertex shader puts the posed mesh (centimetres, y up, z towards the viewer) on the
// screen through the transforms Pixi gives the mesh (the scene places and scales the box of the animal), seen a little from
// above (`uTilt`); the fragment shader lights it with a soft sun and a fill from the sky and cuts it at the water. The same
// mesh is drawn a second time upside down about the water for its reflection (`uMirror`).

export const vertex = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in vec3 aColor;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;
uniform float uSlot;
uniform float uTilt;
uniform float uWater;
uniform float uMirror;

out vec3 vNormal;
out vec3 vColor;
out vec4 vTint;
out float vHeight;

void main() {
  vec3 p = aPosition;
  vec3 n = aNormal;
  vHeight = p.y - uWater;
  if (uMirror > 0.5) {
    // the reflection: the same animal upside down about the water
    p.y = 2.0 * uWater - p.y;
    n.y = -n.y;
  }
  float c = cos(uTilt);
  float s = sin(uTilt);
  float up = p.y * c - p.z * s;
  float depth = p.y * s + p.z * c;
  vec3 clip = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(p.x, -up, 1.0);
  gl_Position = vec4(clip.xy, uSlot - depth * 0.0004, 1.0);
  vNormal = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
  vColor = aColor;
  vTint = uColor * uWorldColorAlpha;
}
`;

export const fragment = `#version 300 es
in vec3 vNormal;
in vec3 vColor;
in vec4 vTint;
in float vHeight;

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uFill;
uniform float uCut;
uniform float uSoft;

out vec4 finalColor;

void main() {
  if (vHeight < uCut) discard;
  vec3 n = normalize(vNormal);
  float d = dot(n, normalize(uSunDir)) * 0.5 + 0.5;
  d = mix(d, max(d, 0.62), uSoft);
  float ramp = smoothstep(0.25, 0.55, d) * 0.55 + smoothstep(0.5, 0.85, d) * 0.45;
  vec3 col = vColor * (uFill * (0.8 + 0.2 * n.y) + uSunColor * (0.16 + 0.84 * ramp) * 0.75);
  col *= mix(1.0, 0.82, clamp(-n.y, 0.0, 1.0));
  // the edge towards the sun glows a little
  float rim = pow(1.0 - max(n.z, 0.0), 3.0) * max(dot(n.xy, normalize(uSunDir.xy)), 0.0);
  col += uSunColor * rim * 0.14;
  finalColor = vec4(col, 1.0) * vTint;
}
`;
