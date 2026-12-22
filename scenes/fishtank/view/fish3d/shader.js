// The programs that draw a 3D fish (DEC-121): one vertex shader that bends and turns it, and a fragment shader made
// of the common light and one species skin (skins.js). No textures: pattern, scales, fin rays and eyes are made here.

export const vertex = `#version 300 es
#define SOFT_WAVE 0.1
#define SOFT_CURL 0.18
#define SWISH 0.5
in vec3 aPosition;
in vec3 aNormal;
in vec2 aUV;
in float aPart;
in float aFlex;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;

uniform float uPhase;
uniform float uAmp;
uniform float uBend;
uniform float uYaw;
uniform float uPitch;
uniform float uRoll;
uniform float uSlot;
uniform float uSway;      // how much of the body swings: 1 for a slim fish, less for a deep one
uniform float uFlex;      // how much the soft parts show of the swimming: 1 for most fish, more for a deep one
uniform float uWaveK;     // waves along the body, radians per body length
uniform vec3 uPectoral;   // where the paired fins are fixed, on the near side
uniform vec3 uPelvic;

out vec3 vRest;
out vec3 vNormal;
out vec2 vUV;
out vec3 vPos;
out vec4 vColor;
flat out int vPart;

vec2 turnBy(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
}

void main() {
  vec3 p = aPosition;
  vec3 n = aNormal;
  int part = int(aPart + 0.5);

  // Paired fins paddle about their root.
  if (part == 4 || part == 5) {
    float side = p.z >= 0.0 ? 1.0 : -1.0;
    float a = (part == 4 ? 0.45 : 0.12) * sin(uPhase * 0.6 - aFlex * 1.3) * aFlex * side;
    vec3 hinge = (part == 4 ? uPectoral : uPelvic) * vec3(1.0, 1.0, side);
    vec3 rel = p - hinge;
    rel.xz = turnBy(rel.xz, a);
    // They flutter in the plane of the screen too, or seen from the side they would hardly move (DEC-178).
    float flutter = (part == 4 ? 0.55 : 0.3) * min(uFlex, 1.4) * sin(uPhase * 0.9 - aFlex * 1.6) * aFlex;
    rel.xy = turnBy(rel.xy, flutter);
    p = hinge + rel;
    n.xz = turnBy(n.xz, a);
    n.xy = turnBy(n.xy, flutter);
  }

  // The swimming wave goes side to side (z) and grows toward the tail (after Videler and Hess).
  float s = 0.5 - p.x;
  float env = (0.02 - 0.08 * s + 0.16 * s * s) * uSway;
  float denv = (-0.08 + 0.32 * s) * uSway;
  float ph = uWaveK * s - uPhase;
  if (part == 1) ph -= 1.1 * aFlex * aFlex;
  float sb = s - 0.3;
  float off = uAmp * env * sin(ph) + 0.5 * uBend * sb * sb;
  float slope = uAmp * (denv * sin(ph) + env * uWaveK * cos(ph)) + uBend * sb;
  if (part == 2 || part == 3) {
    off += 0.014 * aFlex * sin(ph * 1.7 + 1.3);
    p.x += 0.03 * uFlex * aFlex * sin(ph * 1.7 + 1.3); // the rays sway to and fro: that shows from the side
  }
  if (part == 1) {
    // The tail fin fans out and closes twice a beat and its edge trails.
    p.y *= 1.0 + 0.12 * uFlex * aFlex * sin(uPhase * 2.0 - 1.0);
    p.x += 0.03 * uFlex * aFlex * aFlex * sin(ph + 0.8);
  }
  float c = inversesqrt(1.0 + slope * slope);
  float sn = -slope * c;
  // Seen from the side the sideways swing shows as the tail half getting shorter and longer: the body is as long as
  // ever along its curve, but not along the line of the fish.
  p.x += SWISH * uFlex * (1.0 - c) * s;
  // The rear of a deep body is soft: its upper and lower edge ripple to and fro along the fish.
  if (part == 0) p.x += 0.022 * (uFlex - 1.0) * uAmp * smoothstep(0.12, 0.4, s) * abs(p.y) * sin(ph * 1.7 + 1.3);
  p = vec3(p.x - sn * p.z, p.y, off + c * p.z);
  n = vec3(c * n.x - sn * n.z, n.y, sn * n.x + c * n.z);

  // A soft body (DEC-178): the same wave bends it up and down too, a quarter of a beat later, and a turn curls it, so
  // that a fish seen from the side is not a plank: the tail half flexes, and the whole body bows into a turn.
  float phy = ph - 0.9;
  float envY = (0.03 + 0.06 * s + 0.12 * s * s) * uSway;
  float denvY = (0.06 + 0.24 * s) * uSway;
  float offY = SOFT_WAVE * uFlex * uAmp * envY * sin(phy) + SOFT_CURL * uBend * sb * sb;
  float slopeY = SOFT_WAVE * uFlex * uAmp * (denvY * sin(phy) + envY * uWaveK * cos(phy)) + 2.0 * SOFT_CURL * uBend * sb;
  float cy = inversesqrt(1.0 + slopeY * slopeY);
  float sy = -slopeY * cy;
  p = vec3(p.x - sy * p.y, offY + cy * p.y, p.z);
  n = vec3(cy * n.x - sy * n.y, sy * n.x + cy * n.y, n.z);

  // Lean into the turn, tilt up or down, then head where it is going.
  p.yz = turnBy(p.yz, uRoll);
  n.yz = turnBy(n.yz, uRoll);
  p.xy = turnBy(p.xy, uPitch);
  n.xy = turnBy(n.xy, uPitch);
  p.xz = turnBy(p.xz, uYaw);
  n.xz = turnBy(n.xz, uYaw);

  float perspective = 3.0 / (3.0 - p.z);
  vec2 local = vec2(p.x, -p.y) * perspective;
  vec3 clip = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(local, 1.0);
  gl_Position = vec4(clip.xy, uSlot - p.z * 0.03, 1.0);

  vRest = aPosition;
  vNormal = n;
  vUV = aUV;
  vPos = p;
  vColor = uColor * uWorldColorAlpha;
  vPart = part;
}
`;

const head = `#version 300 es
in vec3 vRest;
in vec3 vNormal;
in vec2 vUV;
in vec3 vPos;
in vec4 vColor;
flat in int vPart;

uniform float uTime;
uniform float uHaze;
uniform vec3 uWater;
uniform vec3 uBody;   // the colours of the stage (species.json)
uniform vec3 uFin;
uniform vec3 uAccent;

out vec4 finalColor;

float below(float edge, float v) {
  float w = fwidth(v) + 1e-5;
  return 1.0 - smoothstep(edge - w, edge + w, v);
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453);
}

// Scales in staggered columns with rounded free edges toward the tail. Each gets a little shade and a tilt of the
// light; they fade out when they are too small to see.
void scales(vec2 size, float from, float u, inout vec3 albedo, inout vec3 n) {
  vec2 p = vRest.xy * size;
  float y = p.y + mod(floor(p.x), 2.0) * 0.5;
  float ly = fract(y) - 0.5;
  float x = p.x - 1.3 * ly * ly;
  float lx = fract(x) - 0.5;
  float seen = (1.0 - smoothstep(0.25, 0.7, max(fwidth(p.x), fwidth(p.y)))) * smoothstep(from, from + 0.12, u);
  albedo *= 1.0 + seen * (lx * 0.10 + (hash(vec2(floor(x), floor(y))) - 0.5) * 0.07);
  n = normalize(n + seen * vec3(lx, ly, 0.0) * 0.16);
}

// How strongly a point is on one of the rays of a fin (a runs across the rays).
float rays(float a, float count) {
  return 1.0 - smoothstep(0.08, 0.3, abs(fract(a * count) - 0.5));
}
`;

const main = `
void main() {
  vec3 n = normalize(vNormal);
  vec3 albedo = vec3(1.0);
  float alpha = 1.0;
  float shine = 0.24;
  float gloss = 36.0;
  bool fin = vPart >= 1 && vPart <= 5;
  float u = (0.5 - vRest.x) / LENGTH;

  if (vPart == 0) {
    albedo = bodySkin(u, vRest.y, n);
  } else if (vPart == 6) {
    float r = length(vUV);
    float angle = atan(vUV.y, vUV.x);
    vec3 iris = IRIS * (0.85 + 0.15 * sin(angle * 23.0));
    albedo = mix(vec3(0.015), iris, 1.0 - below(0.52, r));
    albedo = mix(albedo, vec3(0.06, 0.04, 0.03), 1.0 - below(0.84, r));
    shine = 0.5;
    gloss = 90.0;
  } else {
    vec4 skin = finSkin(vPart, vUV.x, vUV.y);
    albedo = skin.rgb;
    alpha = skin.a;
    shine = 0.12;
    // A fin is a thin sheet: it is lit on the side that is looked at.
    if (n.z < 0.0) n = -n;
  }

  vec3 light = normalize(vec3(-0.3, 0.85, 0.45));
  float diffuse = clamp((dot(n, light) + 0.45) / 1.45, 0.0, 1.0);
  // Light comes back up off the sand, so the belly is not left dark.
  vec3 ambient = mix(vec3(0.56, 0.62, 0.62), vec3(0.66, 0.80, 0.85), n.y * 0.5 + 0.5);
  vec3 col = albedo * (diffuse * vec3(1.08, 1.02, 0.92) * 0.9 + ambient * 0.66);
  // A fin lets light through, so it never goes muddy.
  if (fin) col = albedo * (0.95 + 0.2 * diffuse);

  vec3 h = normalize(light + vec3(0.0, 0.0, 1.0));
  col += vec3(0.9, 0.97, 1.0) * pow(max(dot(n, h), 0.0), gloss) * shine;
  if (!fin) col += vec3(0.3, 0.6, 0.72) * pow(1.0 - clamp(n.z, 0.0, 1.0), 3.0) * 0.32;
  if (vPart == 6) col += vec3(0.95) * below(0.17, length(vUV - vec2(0.26, 0.32)));

  // Ripples of light from the surface.
  float c1 = sin(vPos.x * 17.0 + uTime * 1.3 + 1.7 * sin(vPos.y * 9.0 - uTime));
  float c2 = sin(vPos.y * 15.0 - uTime * 1.1 + 1.5 * sin(vPos.x * 11.0 + uTime * 0.7));
  col += vec3(0.45, 0.65, 0.68) * pow(abs(c1 * c2), 3.0) * 0.4 * max(n.y, 0.0);

  col = mix(col, uWater, uHaze);
  if (alpha < 0.02) discard;
  finalColor = vec4(col * alpha, alpha) * vColor;
}
`;

/** The fragment shader of a species: the common head, its skin, then the light. */
export function fragment(skin) {
  return head + skin + main;
}
