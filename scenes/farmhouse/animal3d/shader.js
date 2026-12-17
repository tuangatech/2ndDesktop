// How the 3D animals are drawn (DEC-127): the vertex shader puts the posed mesh (animal units, y up, z towards the viewer)
// on the screen through the transforms Pixi gives the mesh (the scene places, mirrors and scales the box of the animal, as
// it did for the sprites), seen a little from above so that the body has depth; the fragment shader colours it per part and
// lights it with a soft, few-tone sun and a fill from the sky, to sit next to the flat painted farm.

export const vertex = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in float aPart;
in float aShade;
in vec3 aRest;
in vec3 aLeg;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform vec4 uColor;
uniform float uSlot;
uniform float uYaw;

out vec3 vNormal;
out vec3 vObject;
out vec4 vColor;
out float vShade;
out float vNear;
flat out int vPart;

const float TILT = 0.17; // how far from the side it is seen: a little from above

// The animal turned about its vertical axis to face the way it walks: 0 is to the right, a quarter turn is towards the
// viewer, a half turn is to the left (the nose, +x, goes to (cos, sin) in the ground's x and z).
vec3 heading(vec3 v) {
  float c = cos(uYaw);
  float s = sin(uYaw);
  return vec3(v.x * c - v.z * s, v.y, v.x * s + v.z * c);
}

void main() {
  vec3 p = heading(aPosition);
  float c = cos(TILT);
  float s = sin(TILT);
  // The screen's up and the depth, after the tilt.
  float up = p.y * c - p.z * s;
  float depth = p.y * s + p.z * c;
  vec3 clip = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(p.x, -up, 1.0);
  gl_Position = vec4(clip.xy, uSlot - depth * 0.0012, 1.0);

  // The normal on the screen: turned and tilted the same way.
  vec3 n = heading(aNormal);
  vNormal = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
  vObject = aRest; // where it is at rest, so that the patches stay on the animal
  vShade = aShade;
  // Which leg is nearer to the viewer, whichever way the animal faces: the near ones are lit, the far ones in shade.
  vNear = aLeg.z > 0.5 ? smoothstep(-12.0, 12.0, heading(vec3(aLeg.x, 0.0, aLeg.y)).z) : 1.0;
  vColor = uColor * uWorldColorAlpha;
  vPart = int(aPart + 0.5);
}
`;

export const fragment = `#version 300 es
in vec3 vNormal;
in vec3 vObject;
in vec4 vColor;
in float vShade;
in float vNear;
flat in int vPart;

uniform vec3 uCoat;
uniform vec3 uCoatDark;
uniform vec3 uHair;
uniform vec3 uHoof;
uniform vec3 uMuzzle;
uniform float uPatches;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uFill;

out vec4 finalColor;

void main() {
  vec3 n = normalize(vNormal);
  // The colour: the coat is lighter on the back and darker under the belly, as the flat horse was.
  float top = smoothstep(-0.7, 0.8, n.y);
  vec3 albedo = mix(uCoatDark, uCoat, top);
  // The patches of a cow (DEC-136): blobs of the hair's colour with ragged edges, on the body, the neck and the upper legs,
  // seen the same from both sides (they depend on x and y only); uPatches mirrors them, so the two cows differ. The
  // cow whose patches lie one way has a dark head with a white blaze down the face; the other's head is white, its ears
  // coloured.
  if (uPatches != 0.0 && (vPart == 0 || vPart == 1 || vPart == 7)) {
    vec2 q = vec2(vObject.x * uPatches, vObject.y);
    float blobs = 1.0 - length((q - vec2(-24.0, 72.0)) / vec2(17.0, 13.0));
    blobs = max(blobs, 1.0 - length((q - vec2(14.0, 77.0)) / vec2(12.0, 10.0)));
    blobs = max(blobs, 1.0 - length((q - vec2(-47.0, 58.0)) / vec2(9.0, 14.0)));
    blobs = max(blobs, 1.0 - length((q - vec2(30.0, 50.0)) / vec2(9.0, 10.0)));
    blobs = max(blobs, 1.0 - length((q - vec2(-5.0, 50.0)) / vec2(7.0, 6.0)));
    blobs = max(blobs, 1.0 - length((q - vec2(50.0, 77.0)) / vec2(9.0, 8.0)));
    blobs += 0.16 * sin(q.x * 0.37 + q.y * 0.21) * sin(q.y * 0.33 - q.x * 0.14)
           + 0.07 * sin(q.x * 0.9 - q.y * 0.7);
    if (vObject.y < 18.0) blobs = -1.0; // the lower legs are white
    if (vPart == 1 || vPart == 7) {
      float white = max(1.0 - smoothstep(2.0, 3.4, abs(vObject.z)), smoothstep(66.0, 60.0, vObject.y));
      blobs = uPatches > 0.0 ? mix(0.4, -1.0, white) : (vPart == 7 ? 1.0 : -1.0);
    }
    albedo = mix(albedo, uHair * mix(0.8, 1.0, top), smoothstep(0.0, 0.1, blobs));
  }
  if (vPart == 2) albedo = mix(uCoatDark * 0.92, uCoat * 0.85, top * 0.5);
  else if (vPart == 8) {
    // A horse's leg: the body's coat where it leaves the body, the leg's shade lower down, then the colour of the mane
    // from the knee to the hoof.
    vec3 leg = mix(albedo, mix(uCoatDark * 0.92, uCoat * 0.85, top * 0.5), smoothstep(46.0, 36.0, vObject.y));
    albedo = mix(leg, uHair * 0.95, smoothstep(31.0, 21.0, vObject.y));
  }
  else if (vPart == 9) albedo = mix(vec3(0.88, 0.83, 0.71), vec3(0.42, 0.38, 0.33), smoothstep(84.0, 90.5, vObject.y));
  else if (vPart == 3) albedo = uHair;
  else if (vPart == 4) albedo = uHoof;
  else if (vPart == 7 && uPatches == 0.0) albedo = mix(uCoatDark, uCoat, 0.4);
  else if (vPart == 6) albedo = uMuzzle;
  else if (vPart == 5) albedo = vec3(0.1, 0.08, 0.07);
  albedo *= mix(0.74, 1.0, vNear); // the far legs

  // A soft sun in three tones (the half-lambert, stepped a little, so it reads like the flat art), and the sky's fill.
  float d = dot(n, normalize(uSunDir)) * 0.5 + 0.5;
  float ramp = smoothstep(0.28, 0.5, d) * 0.5 + smoothstep(0.55, 0.82, d) * 0.5;
  vec3 col = albedo * (uFill * (0.85 + 0.15 * n.y) + uSunColor * (0.18 + 0.82 * ramp) * 0.72);
  // Under the belly and where a leg meets the body.
  col *= mix(1.0, 0.8, clamp(-n.y, 0.0, 1.0));
  col *= vShade;
  // The edge facing the sun glows a little.
  float rim = pow(1.0 - max(n.z, 0.0), 3.0) * max(dot(n.xy, normalize(uSunDir.xy)), 0.0);
  col += uSunColor * rim * 0.18;
  if (vPart == 5) col += vec3(0.6) * pow(max(n.z * 0.9 + n.y * 0.4, 0.0), 14.0);
  finalColor = vec4(col, 1.0) * vColor;
}
`;
