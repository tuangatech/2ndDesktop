import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { profiles } from '../../scenes/fishtank/view/fish3d/profiles.js';
import { buildShape } from '../../scenes/fishtank/view/fish3d/shape.js';
import { createCrabShape } from '../../scenes/fishtank/view/fish3d/crabShape.js';
import { buildRayShape } from '../../scenes/fishtank/view/fish3d/rayShape.js';
import { buildReef } from '../../scenes/fishtank/view/reef3d/reefPlan.js';
import { curve, ellipsoidRings, resample } from '../../shared/three-d/curve.js';
import { IDENTITY, about, apply, chain, mul, skin, translate } from '../../shared/three-d/skin.js';
import { createBuilder } from '../../shared/three-d/tube.js';
import { f32, vec3 } from '../../shared/three-d/uniforms.js';
import {
  add,
  clamp,
  cross,
  dot,
  mix3,
  scale,
  smoothstep,
  sub,
  unit,
} from '../../shared/three-d/vec3.js';

// The shared 3D kit (DEC-146): the vector maths, curves, the tube builder and CPU skinning that the fish tank and the farm
// house use. The tank's pictures are pinned (golden graph hash, baseline pictures), so a change here that moves the tank's
// meshes must fail here first, with the meshes named.

const close = (a, b) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 12));

describe('vec3', () => {
  it('adds, subtracts, scales and takes the dot and cross products', () => {
    expect(add([1, 2, 3], [1, 1, 1])).toEqual([2, 3, 4]);
    expect(add([1, 2, 3], [1, 1, 1], -2)).toEqual([-1, 0, 1]);
    expect(sub([1, 2, 3], [1, 1, 1])).toEqual([0, 1, 2]);
    expect(scale([1, 2, 3], 2)).toEqual([2, 4, 6]);
    expect(dot([1, 2, 3], [4, 5, 6])).toBe(32);
    expect(cross([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]);
  });

  it('gives a direction of length 1, and a vector of no length as it is or as the fallback', () => {
    close(unit([3, 0, 4]), [0.6, 0, 0.8]);
    expect(unit([0, 0, 0])).toEqual([0, 0, 0]);
    expect(unit([0, 0, 0], [1, 0, 0])).toEqual([1, 0, 0]);
    expect(unit([1e-12, 0, 0], [0, 1, 0])).toEqual([0, 1, 0]);
  });

  it('clamps, mixes and steps smoothly', () => {
    expect(clamp(2)).toBe(1);
    expect(clamp(-1)).toBe(0);
    expect(clamp(5, 0, 10)).toBe(5);
    expect(mix3([0, 0, 0], [2, 4, 6], 0.5)).toEqual([1, 2, 3]);
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
    expect(smoothstep(0, 1, 2)).toBe(1);
  });
});

describe('curve', () => {
  it('passes through its points and is flat outside them', () => {
    const f = curve([
      [0, 1],
      [1, 3],
      [2, 2],
    ]);
    expect(f(0)).toBe(1);
    expect(f(1)).toBe(3);
    expect(f(2)).toBe(2);
    expect(f(-5)).toBe(1);
    expect(f(9)).toBe(2);
  });

  it('gives a number, not NaN, where two points share an x', () => {
    const f = curve([
      [0, 1],
      [0, 2],
      [1, 2],
    ]);
    expect(Number.isFinite(f(0))).toBe(true);
    expect(Number.isFinite(f(0.5))).toBe(true);
  });

  it('resamples rings along a path from the first control ring to the last', () => {
    const rings = resample(
      [
        { p: [0, 0, 0], a: 1, b: 1 },
        { p: [5, 1, 0], a: 2, b: 1 },
        { p: [10, 0, 0], a: 1, b: 3 },
      ],
      9,
    );
    expect(rings).toHaveLength(9);
    close(rings[0].p, [0, 0, 0]);
    close(rings[8].p, [10, 0, 0]);
    expect(rings[8].b).toBeCloseTo(3, 12);
  });

  it('gives an ellipsoid whose first and last rings are poles', () => {
    const rings = ellipsoidRings([0, 0, 0], [2, 1, 1], 5);
    expect(rings[0]).toEqual({ p: [-2, 0, 0], a: 0, b: 0 });
    expect(rings[4].a).toBe(0);
    expect(rings[2].a).toBeCloseTo(1, 12);
  });
});

describe('the tube builder and skinning', () => {
  const tube = () => {
    const builder = createBuilder();
    builder.tube(
      [
        { p: [0, 0, 0], a: 1, b: 1 },
        { p: [4, 0, 0], a: 1, b: 1 },
        { p: [8, 0, 0], a: 1, b: 1 },
      ],
      { segments: 6, skin: (t) => [0, 1, t] },
    );
    return builder.build();
  };

  it('builds rings of vertices, two triangles a quad, and normals that point out of the tube', () => {
    const mesh = tube();
    expect(mesh.count).toBe(18);
    expect(mesh.index).toHaveLength(2 * 6 * 2 * 3);
    for (let i = 0; i < mesh.count; i++) {
      const p = [mesh.position[i * 3], mesh.position[i * 3 + 1], mesh.position[i * 3 + 2]];
      const n = [mesh.normal[i * 3], mesh.normal[i * 3 + 1], mesh.normal[i * 3 + 2]];
      expect(dot(n, [0, p[1], p[2]])).toBeGreaterThan(0);
    }
    expect(Array.from(mesh.wb.slice(0, 6))).toEqual([0, 0, 0, 0, 0, 0]);
    expect(Array.from(mesh.wb.slice(12))).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it('leaves a mesh at rest under the identity and moves each vertex with its joints by weight', () => {
    const mesh = tube();
    const position = new Float32Array(mesh.position.length);
    const normal = new Float32Array(mesh.normal.length);
    skin(mesh, [IDENTITY, IDENTITY], position, normal);
    expect(Array.from(position)).toEqual(Array.from(mesh.position));
    // The second joint moves 10 to the right (y down in a transform); the middle ring follows it half way.
    skin(mesh, [IDENTITY, translate(10, 0)], position, normal);
    expect(position[0]).toBeCloseTo(mesh.position[0], 5);
    expect(position[6 * 3]).toBeCloseTo(mesh.position[6 * 3] + 5, 5);
    expect(position[12 * 3]).toBeCloseTo(mesh.position[12 * 3] + 10, 5);
  });

  it('chains 2D transforms in the order of Pixi, y down', () => {
    // A quarter turn about (1, 0): the point (2, 0) goes to (1, 1) in y down, which is (1, -1) with y up.
    close(apply(about(Math.PI / 2, 1, 0), 2, 0), [1, -1]);
    expect(chain(translate(1, 2), translate(3, 4))).toEqual(translate(4, 6));
    expect(mul(IDENTITY, translate(1, 2))).toEqual(translate(1, 2));
  });
});

describe('uniforms', () => {
  it('are in the form Shader.from takes', () => {
    expect(f32(2)).toEqual({ value: 2, type: 'f32' });
    expect(vec3([1, 2, 3])).toEqual({ value: new Float32Array([1, 2, 3]), type: 'vec3<f32>' });
  });
});

// The fish tank's meshes as they were built before the kit was shared (DEC-146), hashed. They are in the pinned pictures:
// a change that moves one of them is a change of the tank's look and needs its own decision.
const hash = (value) => {
  const h = crypto.createHash('sha256');
  const walk = (v) => {
    if (ArrayBuffer.isView(v)) h.update(Buffer.from(v.buffer, v.byteOffset, v.byteLength));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      for (const key of Object.keys(v).sort()) {
        h.update(key);
        walk(v[key]);
      }
    } else h.update(String(v));
  };
  walk(value);
  return h.digest('hex').slice(0, 16);
};

describe("the fish tank's meshes", () => {
  it('are built to exactly the numbers they had before the kit was shared', () => {
    const fish = Object.fromEntries(
      Object.keys(profiles).map((id) => [id, hash(buildShape(profiles[id]))]),
    );
    expect(fish).toEqual({
      clownfish: '81d5316dff35f48d',
      bluetang: '571f592832a04e4e',
      angelfish: 'e704f075e1ec8193',
      copperband: '25b7dcc0d2e72ffe',
    });
    expect(hash(createCrabShape())).toBe('93695a608bcd2bfa');
    expect(hash(buildRayShape())).toBe('a73fdf112bec576a');
    // The reef is the 3D rock (DEC-123), built differently from the first pin. The hash of its points (where they are, their
    // colours, how they sway) moved once since the kit was merged, on purpose: DEC-175 took out the two long weeds and put two
    // kelps on the sand. Since DEC-164 the indices are 16 bits; since DEC-170 the stone's triangles face out and the tubes are
    // closed at the tip, so the triangles are pinned apart (the last line).
    const reef = buildReef(20261121);
    const points = Object.fromEntries(
      Object.entries(reef).map(([name, { positions, colors, flex }]) => [
        name,
        { positions, colors, flex },
      ]),
    );
    expect(hash(points)).toBe('9d95c310dac2d34f');
    for (const part of Object.values(reef)) part.indices = Uint32Array.from(part.indices);
    // This one is of the whole rock, the balls a fish swims round too: DEC-199 added balls round the weeds and tubes.
    expect(hash(reef)).toBe('f64684a219fd59e9');
  });
});
