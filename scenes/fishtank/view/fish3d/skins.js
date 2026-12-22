// The skin of each 3D fish, as GLSL for shader.js: LENGTH (the body's share of the fish's length), IRIS,
// bodySkin(u, y, n) and finSkin(part, a, b), where a runs across the rays of a fin and b from its root to its edge.
// The colours of the stage are uBody, uFin and uAccent.

export const skins = {
  clownfish: `
const float LENGTH = 0.79;
const vec3 IRIS = vec3(0.78, 0.42, 0.08);
const vec3 ORANGE = vec3(0.95, 0.40, 0.04);
const vec3 DARK = vec3(0.07, 0.04, 0.03);
const vec3 WHITE = vec3(0.93, 0.94, 0.90);

vec3 bodySkin(float u, float y, inout vec3 n) {
  vec3 albedo = mix(ORANGE * vec3(1.05, 1.18, 1.5), ORANGE * vec3(0.82, 0.68, 0.7), smoothstep(-0.14, 0.17, y));
  albedo = mix(albedo, ORANGE * 0.55, smoothstep(0.1, 0.19, y) * 0.5);
  // Three white bands edged in black.
  float d1 = abs(u - (0.245 - 1.1 * (y - 0.02) * (y - 0.02))) - 0.043;
  float d2 = abs(u - (0.585 - 0.085 * exp(-pow((y - 0.035) / 0.065, 2.0)))) - 0.052 - 0.048 * abs(y);
  float d3 = abs(u - 0.93) - 0.038;
  float d = min(d1, min(d2, d3));
  albedo = mix(albedo, DARK, below(0.017, d));
  albedo = mix(albedo, WHITE, below(0.0, d));
  scales(vec2(52.0, 46.0), 0.22, u, albedo, n);
  // Gill cover and mouth.
  float gill = abs(u - (0.315 - 2.4 * (y + 0.005) * (y + 0.005)));
  albedo *= 1.0 - 0.4 * below(0.005, gill) * smoothstep(-0.13, -0.08, y) * (1.0 - smoothstep(0.07, 0.12, y));
  albedo = mix(albedo, DARK, below(0.004, abs(y + 0.032 - u * 0.12)) * below(0.06, u) * 0.7);
  return albedo * uBody;
}

vec4 finSkin(int part, float a, float b) {
  float ray = rays(a, part == 1 ? 17.0 : part == 2 ? 21.0 : part == 3 ? 11.0 : 9.0);
  vec3 albedo = mix(ORANGE * vec3(1.0, 0.95, 0.9), ORANGE * vec3(1.08, 1.5, 2.0), b) * (1.0 - 0.13 * ray);
  float edge = 1.0 - below(0.82, b);
  float rim = 1.0 - below(0.95, b);
  albedo = mix(mix(albedo, DARK, edge), WHITE * 0.85, rim);
  float alpha = mix(0.90, 0.99, max(ray, edge));
  if (part == 4) alpha *= mix(1.0, 0.78, b);
  return vec4(albedo * uFin, mix(alpha, 0.35, rim));
}
`,
  bluetang: `
const float LENGTH = 0.8;
const vec3 IRIS = vec3(0.72, 0.6, 0.18);
const vec3 BLUE = vec3(0.13, 0.33, 0.85);
const vec3 INK = vec3(0.02, 0.045, 0.16);
const vec3 GOLD = vec3(1.0, 0.82, 0.08);

float oval(float u, float y, vec2 centre, vec2 radius) {
  return length(vec2(u, y) / radius - centre / radius) - 1.0;
}

vec3 bodySkin(float u, float y, inout vec3 n) {
  vec3 albedo = mix(BLUE * vec3(1.6, 1.35, 1.1), BLUE * vec3(0.75, 0.72, 0.86), smoothstep(-0.18, 0.16, y));
  // The black marking: from the eye along the back to the tail, with a blue oval inside it.
  float outer = max(oval(u, y, vec2(0.55, 0.055), vec2(0.37, 0.145)), -0.62 * (y + 0.05) / 0.1);
  float inner = oval(u, y, vec2(0.55, 0.012), vec2(0.165, 0.058));
  float mark = below(0.0, outer) * (1.0 - below(0.0, inner));
  float stalk = below(0.02, abs(y - 0.012)) * (1.0 - below(0.82, u));
  albedo = mix(albedo, INK, max(mark, stalk));
  scales(vec2(62.0, 56.0), 0.24, u, albedo, n);
  // Gill cover and mouth.
  float gill = abs(u - (0.33 - 1.8 * y * y));
  albedo *= 1.0 - 0.35 * below(0.004, gill) * (1.0 - smoothstep(0.05, 0.1, y)) * smoothstep(-0.17, -0.1, y);
  albedo = mix(albedo, INK, below(0.004, abs(y + 0.012 - u * 0.08)) * below(0.055, u) * 0.8);
  // The yellow wedge at the tail root.
  albedo = mix(albedo, GOLD, (1.0 - below(0.9, u)) * below(0.05 * (u - 0.86) / 0.14 + 0.004, abs(y)));
  return albedo * uBody;
}

vec4 finSkin(int part, float a, float b) {
  float ray = rays(a, part == 1 ? 19.0 : part == 2 ? 26.0 : part == 3 ? 17.0 : 9.0);
  vec3 albedo;
  float alpha = mix(0.93, 0.99, ray);
  if (part == 1) {
    // A yellow tail with a dark top and bottom edge.
    albedo = mix(GOLD * vec3(0.95, 0.9, 1.0), GOLD, b);
    albedo = mix(albedo, INK, below(0.11, min(a, 1.0 - a)) * smoothstep(0.15, 0.4, b));
  } else if (part == 4) {
    albedo = mix(BLUE * 1.3, GOLD, smoothstep(0.35, 0.75, b));
    alpha *= mix(0.95, 0.8, b);
  } else {
    albedo = mix(BLUE * vec3(0.9, 0.9, 1.0), BLUE * vec3(1.5, 1.35, 1.15), b);
    if (part == 2 || part == 3) albedo = mix(albedo, INK, 1.0 - below(0.84, b));
  }
  return vec4(albedo * (1.0 - 0.14 * ray) * uFin, alpha);
}
`,
  angelfish: `
const float LENGTH = 0.72;
const vec3 IRIS = vec3(0.6, 0.3, 0.1);

// The three soft bands, through the eye, over the middle and near the tail; they lean back at the top.
float bands() {
  float x = vRest.x + 0.07 * vRest.y;
  float d = min(min(abs(x - 0.33), abs(x - 0.11)), abs(x + 0.1));
  return (1.0 - smoothstep(0.022, 0.046, d)) * (1.0 - smoothstep(0.24, 0.42, abs(vRest.y)));
}

vec3 bodySkin(float u, float y, inout vec3 n) {
  vec3 albedo = uBody * mix(1.1, 0.82, smoothstep(-0.16, 0.2, y));
  albedo = mix(albedo, uAccent * 0.8, bands());
  scales(vec2(46.0, 40.0), 0.26, u, albedo, n);
  float gill = abs(u - (0.34 - 1.4 * y * y));
  albedo *= 1.0 - 0.3 * below(0.004, gill) * (1.0 - smoothstep(0.08, 0.14, abs(y)));
  albedo = mix(albedo, uAccent * 0.5, below(0.0035, abs(y + 0.004)) * below(0.05, u) * 0.8);
  return albedo;
}

vec4 finSkin(int part, float a, float b) {
  float ray = rays(a, part == 1 ? 15.0 : part == 5 ? 2.0 : 17.0);
  vec3 albedo = uFin * mix(0.78, 0.94, b) * (1.0 - 0.14 * ray);
  albedo = mix(albedo, uAccent * 0.8, bands() * (part == 1 ? 0.0 : 0.85));
  float alpha = mix(0.96, 0.8, b * b);
  return vec4(albedo, mix(alpha, 0.98, ray * 0.6));
}
`,
  copperband: `
const float LENGTH = 0.8;
const vec3 IRIS = vec3(0.9, 0.55, 0.15);
const vec3 SILVER = vec3(0.9, 0.9, 0.9);
const vec3 ORG = vec3(0.95, 0.52, 0.1);
const vec3 DKO = vec3(0.3, 0.12, 0.03);

vec3 bodySkin(float u, float y, inout vec3 n) {
  vec3 albedo = SILVER * mix(0.78, 1.0, smoothstep(-0.28, 0.3, y)) * vec3(0.97, 0.99, 1.04);
  // The beak is pale.
  albedo = mix(albedo, vec3(0.95, 0.94, 0.9), 1.0 - smoothstep(0.2, 0.3, u));
  // Band B and band C, with dark lines in them.
  float dyb = y - 0.1;
  float db = abs(u - (0.635 + 0.5 * dyb * dyb));
  float uc = 0.465 - 0.2 * max(y - 0.05, 0.0);
  float dc = abs(u - uc);
  float ud = 0.36 + 0.26 * min(y - 0.053, 0.0);
  float dd = abs(u - ud);
  float bars = max(max(below(0.028, db), below(0.028, dc)), below(0.014, dd));
  float lines = max(below(0.004, abs(db - 0.016)), max(below(0.004, abs(dc - 0.014)), below(0.004, abs(dc + 0.0) - 0.0 + 0.0 * dd)));
  vec3 bar = mix(ORG * vec3(0.95, 0.9, 0.85), ORG * vec3(0.8, 0.62, 0.5), smoothstep(0.0, 0.03, max(db, dc)));
  albedo = mix(albedo, bar, bars);
  albedo = mix(albedo, DKO, max(below(0.003, abs(db - 0.0)), max(below(0.003, abs(dc - 0.012)), below(0.003, abs(dc + 0.012)))) * bars * 0.85);
  // Fine stripes on the forehead.
  float forehead = max(below(0.004, abs(u - (0.205 + 0.79 * (y - 0.03)))), below(0.004, abs(u - (0.235 + 0.79 * (y - 0.03)))));
  forehead *= step(0.03, y) * (1.0 - step(0.16, y));
  albedo = mix(albedo, ORG * 0.85, forehead * 0.9);
  // The rear of the body is orange, with the eye spot.
  float ua = 0.8 - 0.1 * y;
  float rear = 1.0 - below(ua, u);
  rear = smoothstep(0.0, 1.0, rear);
  vec3 orange = mix(ORG * vec3(1.05, 1.1, 1.0), ORG * vec3(0.9, 0.7, 0.6), smoothstep(0.78, 0.97, u));
  // A light crescent near the rim.
  orange = mix(orange, vec3(0.96, 0.92, 0.84), 0.75 * below(0.012, abs(u - 0.9 - 0.0 * y)) * below(0.18, abs(y - 0.0)) * 0.0);
  albedo = mix(albedo, orange, rear);
  vec2 oc = vec2((u - 0.874) * LENGTH / 0.04, (y - 0.328) / 0.05);
  float ring = 1.0 - below(1.18, length(oc));
  albedo = mix(albedo, vec3(0.93, 0.95, 0.98), (1.0 - below(1.18, length(oc))) * 0.0 + below(1.18, length(oc)));
  albedo = mix(albedo, vec3(0.02), below(1.0, length(oc)));
  // The dark bar at the tail root.
  albedo = mix(albedo, DKO * 0.7, smoothstep(0.965, 0.98, u) * (1.0 - smoothstep(0.985, 0.995, u)));
  scales(vec2(60.0, 48.0), 0.2, u, albedo, n);
  // Gill cover.
  float ug = 0.465 - 2.8 * max(0.0, -y - 0.04);
  albedo *= 1.0 - 0.18 * below(0.004, abs(u - ug)) * step(u, 0.48) * (1.0 - step(0.22, ug + 0.0) * 0.0) * step(-0.14, y) * step(y, 0.12);
  albedo = mix(albedo, vec3(0.3, 0.28, 0.25), below(0.004, abs(y + 0.0 - u * 0.0 - 0.0 - (0.0))) * 0.0);
  return albedo * uBody;
}

vec4 finSkin(int part, float a, float b) {
  float ray = rays(a, part == 1 ? 14.0 : part == 2 ? 12.0 : part == 3 ? 8.0 : 8.0);
  vec3 albedo;
  float alpha = mix(0.9, 0.99, ray);
  if (part == 1) {
    albedo = mix(vec3(0.9, 0.9, 0.92), vec3(0.42, 0.48, 0.6), smoothstep(0.25, 0.85, b));
    albedo *= 1.0 - 0.1 * ray;
  } else if (part == 4) {
    albedo = vec3(0.95);
    alpha = mix(0.16, 0.5, ray);
  } else if (part == 5) {
    albedo = mix(vec3(0.98, 0.8, 0.12), vec3(1.0, 0.95, 0.7), smoothstep(0.7, 1.0, b));
  } else {
    albedo = mix(vec3(0.95, 0.6, 0.14), vec3(1.0, 0.82, 0.25), b) * (1.0 - 0.12 * ray);
  }
  return vec4(albedo * uFin, alpha);
}
`,
};
