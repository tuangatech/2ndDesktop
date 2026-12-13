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
};
