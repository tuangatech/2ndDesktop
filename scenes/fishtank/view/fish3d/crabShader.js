// How the crab of crabShape.js is drawn: seen a little from above, lit like the stingray, coloured per pixel.

export const vertex = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in vec2 aUV;
in float aPart;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;
uniform float uDepth;    // its place in the depth buffer

out vec3 vObject;
out vec3 vNormal;
out vec2 vUV;
out vec4 vColor;
flat out int vPart;

vec2 turnBy(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
}

const float TILT = 0.34; // how far from above it is seen

void main() {
  vec3 p = aPosition;
  vec3 n = aNormal;
  p.yz = turnBy(p.yz, TILT);
  n.yz = turnBy(n.yz, TILT);

  float perspective = 3.0 / (3.0 - p.z);
  vec2 local = vec2(p.x, -p.y) * perspective;
  vec3 clip = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(local, 1.0);
  // Behind every fish and behind the stingray (or in front of the 3D rock, which has the depth of its own: DEC-123).
  gl_Position = vec4(clip.xy, uDepth - p.z * 0.02, 1.0);

  vObject = aPosition;
  vNormal = n;
  vUV = aUV;
  vColor = uColor * uWorldColorAlpha;
  vPart = int(aPart + 0.5);
}
`;

export const fragment = `#version 300 es
in vec3 vObject;
in vec3 vNormal;
in vec2 vUV;
in vec4 vColor;
flat in int vPart;

out vec4 finalColor;

const vec3 SHELL = vec3(0.76, 0.31, 0.15);
const vec3 DARK = vec3(0.44, 0.13, 0.08);
const vec3 PALE = vec3(0.95, 0.74, 0.52);

vec2 hash2(vec2 p) {
  return fract(sin(vec2(dot(p, vec2(41.3, 289.1)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
}

// Soft blotches, and the small pale granules of the shell.
float blotch(vec2 p) {
  return 0.5 + 0.5 * sin(p.x * 17.0 + sin(p.y * 13.0) * 1.7) * sin(p.y * 19.0 + sin(p.x * 11.0) * 1.4);
}

float granules(vec2 p) {
  vec2 cell = floor(p);
  vec2 h = hash2(cell);
  return 1.0 - smoothstep(0.12, 0.28, length(fract(p) - 0.25 - 0.5 * h));
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 albedo = SHELL;
  float shine = 0.3;
  if (vPart == 0) {
    albedo = mix(SHELL, DARK, 0.65 * smoothstep(0.45, 0.95, blotch(vObject.xz)));
    albedo = mix(albedo, PALE, 0.4 * granules(vObject.xz * 24.0) * smoothstep(0.3, 0.5, vObject.y));
    // The pale belly, and the line where the shell ends.
    albedo = mix(PALE, albedo, smoothstep(0.24, 0.31, vObject.y));
    albedo *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.02, abs(vObject.y - 0.31))) * step(0.1, vObject.z);
  } else if (vPart == 1) {
    // Banded at the joints, pale at the tips.
    float band = smoothstep(0.55, 0.9, abs(sin(vUV.x * 12.57)));
    albedo = mix(SHELL, DARK, 0.45 * band);
    albedo = mix(albedo, PALE, smoothstep(0.82, 1.0, vUV.x));
  } else if (vPart == 2) {
    albedo = mix(SHELL * 1.08, DARK, 0.35 * smoothstep(0.55, 0.95, blotch(vObject.xy * 1.3)));
    albedo = mix(albedo, vec3(0.97, 0.9, 0.76), smoothstep(0.82, 0.95, vUV.x));
  } else if (vPart == 3) {
    albedo = SHELL * 0.9;
  } else {
    albedo = vec3(0.04, 0.03, 0.03);
    shine = 0.9;
  }
  vec3 light = normalize(vec3(-0.3, 0.85, 0.45));
  float diffuse = clamp((dot(n, light) + 0.45) / 1.45, 0.0, 1.0);
  vec3 col = albedo * (diffuse * vec3(1.08, 1.02, 0.92) * 0.85 + vec3(0.4, 0.47, 0.52));
  vec3 h = normalize(light + vec3(0.0, 0.0, 1.0));
  col += vec3(0.9, 0.97, 1.0) * pow(max(dot(n, h), 0.0), 40.0) * shine;
  // A little of the water between it and the viewer.
  col = mix(col, vec3(0.16, 0.55, 0.68), 0.08);
  finalColor = vec4(col, 1.0) * vColor;
}
`;
