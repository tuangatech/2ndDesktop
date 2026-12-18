import { describe, expect, it } from 'vitest';
import { RIGS } from '../game/gait.js';
import { createAnimalPose } from '../game/animalPose.js';
import { apply, skin } from '../../../shared/three-d/skin.js';
import { JOINT, fetlockHeight, jointMatrices, legOf } from '../animal3d/skeleton.js';
import { JOINTS, PART, buildHorse } from '../animal3d/horseShape.js';
import { curve, resample } from '../../../shared/three-d/curve.js';
import { createBuilder } from '../../../shared/three-d/tube.js';

const rig = RIGS.horse3d;
const horse = buildHorse(rig);
const NEUTRAL = {
  drop: 0,
  rotation: 0,
  breath: 1,
  head: 0,
  reach: 0,
  ear: 0,
  tail: 0,
  legs: rig.legs.map((leg) => ({
    hip: [leg.x, -legOf(rig, leg).hip],
    thigh: 0,
    shin: 0,
  })),
};

describe('the tools of a shape', () => {
  it('a curve passes through its points and stays between them', () => {
    const f = curve([
      [0, 1],
      [2, 3],
      [5, 2],
    ]);
    expect(f(0)).toBe(1);
    expect(f(2)).toBe(3);
    expect(f(5)).toBe(2);
    expect(f(1)).toBeGreaterThan(1);
    expect(f(1)).toBeLessThan(3.5);
  });

  it('resampled rings start and end on the first and last control', () => {
    const rings = resample(
      [
        { p: [0, 0, 0], a: 1, b: 2 },
        { p: [1, 1, 0], a: 3, b: 3 },
        { p: [3, 1, 1], a: 0, b: 0 },
      ],
      9,
    );
    expect(rings[0].p).toEqual([0, 0, 0]);
    expect(rings[8].p[0]).toBeCloseTo(3, 9);
    expect(rings[8].a).toBe(0);
  });

  it('a tube of a straight path has unit normals that point away from the axis', () => {
    const b = createBuilder();
    b.tube(
      resample(
        [
          { p: [0, 0, 0], a: 0, b: 0 },
          { p: [1, 0, 0], a: 1, b: 2 },
          { p: [2, 0, 0], a: 1, b: 2 },
          { p: [3, 0, 0], a: 0, b: 0 },
        ],
        8,
      ),
      { segments: 8, skin: () => [0, 0, 0] },
    );
    const m = b.build();
    for (let i = 0; i < m.count; i++) {
      const k = i * 3;
      expect(Math.hypot(m.normal[k], m.normal[k + 1], m.normal[k + 2])).toBeCloseTo(1, 5);
      const y = m.position[k + 1];
      const z = m.position[k + 2];
      if (Math.hypot(y, z) > 0.1) {
        expect(m.normal[k + 1] * y + m.normal[k + 2] * z).toBeGreaterThan(0);
      }
    }
  });
});

describe('the horse', () => {
  it('has finite numbers, valid joints and indices in range, and fits 16-bit indices', () => {
    expect(horse.count).toBeLessThan(65536);
    for (const array of [horse.position, horse.normal, horse.shade, horse.wb]) {
      for (const v of array) expect(Number.isFinite(v)).toBe(true);
    }
    for (let i = 0; i < horse.count; i++) {
      expect(horse.ja[i]).toBeGreaterThanOrEqual(0);
      expect(horse.jb[i]).toBeLessThan(JOINT.count);
      expect(horse.wb[i]).toBeGreaterThanOrEqual(0);
      expect(horse.wb[i]).toBeLessThanOrEqual(1);
      expect(Object.values(PART)).toContain(horse.part[i]);
    }
    for (const v of horse.index) expect(v).toBeLessThan(horse.count);
    expect(horse.index.length % 3).toBe(0);
  });

  it('has unit normals, and the faces and the normals agree about which side is out', () => {
    let volume = 0;
    let agree = 0;
    let faces = 0;
    const P = horse.position;
    for (let i = 0; i < horse.count; i++) {
      const k = i * 3;
      expect(Math.hypot(horse.normal[k], horse.normal[k + 1], horse.normal[k + 2])).toBeCloseTo(
        1,
        4,
      );
    }
    for (let f = 0; f < horse.index.length; f += 3) {
      const [a, b, c] = [horse.index[f] * 3, horse.index[f + 1] * 3, horse.index[f + 2] * 3];
      const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
      const e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
      const n = [
        e1[1] * e2[2] - e1[2] * e2[1],
        e1[2] * e2[0] - e1[0] * e2[2],
        e1[0] * e2[1] - e1[1] * e2[0],
      ];
      if (Math.hypot(...n) < 1e-9) continue;
      volume += (P[a] * n[0] + P[a + 1] * n[1] + P[a + 2] * n[2]) / 6;
      const vn = [0, 1, 2].map(
        (d) => horse.normal[a + d] + horse.normal[b + d] + horse.normal[c + d],
      );
      faces++;
      if (n[0] * vn[0] + n[1] * vn[1] + n[2] * vn[2] > 0) agree++;
    }
    expect(volume).toBeGreaterThan(0);
    expect(agree / faces).toBeGreaterThan(0.97);
  });

  it('is as long, as high and as wide as the drawn horse, and stands on the ground', () => {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < horse.count; i++) {
      for (let d = 0; d < 3; d++) {
        lo[d] = Math.min(lo[d], horse.position[i * 3 + d]);
        hi[d] = Math.max(hi[d], horse.position[i * 3 + d]);
      }
    }
    expect(hi[0]).toBeGreaterThan(82); // the nose
    expect(hi[0]).toBeLessThan(95);
    expect(lo[0]).toBeGreaterThan(-70); // the tail
    expect(hi[1]).toBeGreaterThan(115); // the ears
    expect(hi[1]).toBeLessThan(135);
    expect(lo[1]).toBeGreaterThan(-2); // the soles
    expect(hi[2]).toBeGreaterThan(14);
    expect(lo[2]).toBeCloseTo(-hi[2], 0);
  });

  it('in the neutral pose is as it was built', () => {
    const matrices = jointMatrices(rig, JOINTS, NEUTRAL);
    const position = new Float32Array(horse.position.length);
    const normal = new Float32Array(horse.normal.length);
    skin(horse, matrices, position, normal);
    for (let i = 0; i < position.length; i++) {
      expect(position[i]).toBeCloseTo(horse.position[i], 3);
      expect(normal[i]).toBeCloseTo(horse.normal[i], 3);
    }
  });
});

describe('the skeleton follows the gait', () => {
  const pose = createAnimalPose({
    kind: 'horse',
    model: 'horse3d',
    phase: 0.1,
    seed: 5,
    index: 1,
    size: 1.3,
  });
  const frames = [];
  for (let i = 0; i < 90; i++) {
    const animal = { pose: i < 60 ? 'walk' : 'graze', scale: 1 };
    frames.push(pose.update(animal, i * 3, 0, 1 / 15, 20 + i / 15));
  }

  it('puts every knee, fetlock and hoof where the gait puts it', () => {
    for (const frame of frames) {
      const matrices = jointMatrices(rig, JOINTS, frame);
      rig.legs.forEach((leg, i) => {
        const posed = frame.legs[i];
        const { knee, sole } = legOf(rig, leg);
        const k = apply(matrices[JOINT.shin + i], leg.x, knee);
        expect(k[0]).toBeCloseTo(posed.knee[0], 4);
        expect(k[1]).toBeCloseTo(-posed.knee[1], 4);
        const fet = apply(matrices[JOINT.shin + i], leg.x, fetlockHeight(rig, leg));
        expect(fet[0]).toBeCloseTo(posed.fetlock[0], 4);
        expect(fet[1]).toBeCloseTo(-posed.fetlock[1], 4);
        const f = apply(matrices[JOINT.hoof + i], leg.x, sole);
        expect(f[0]).toBeCloseTo(posed.foot[0], 4);
        expect(f[1]).toBeCloseTo(-posed.foot[1], 4);
      });
    }
  });

  it('keeps the bones as long as they are', () => {
    for (const frame of frames) {
      const matrices = jointMatrices(rig, JOINTS, frame);
      rig.legs.forEach((leg, i) => {
        const { hip, upper, lower, knee: kneeY, sole } = legOf(rig, leg);
        const h = apply(matrices[JOINT.thigh + i], leg.x, hip);
        const knee = apply(matrices[JOINT.shin + i], leg.x, kneeY);
        const foot = apply(matrices[JOINT.shin + i], leg.x, sole);
        expect(Math.hypot(knee[0] - h[0], knee[1] - h[1])).toBeCloseTo(upper, 4);
        expect(Math.hypot(foot[0] - knee[0], foot[1] - knee[1])).toBeCloseTo(lower, 4);
      });
    }
  });

  it('never sinks a hoof below the ground, and one of them touches it, through the whole walk', () => {
    const position = new Float32Array(horse.position.length);
    const normal = new Float32Array(horse.normal.length);
    for (const frame of frames) {
      skin(horse, jointMatrices(rig, JOINTS, frame), position, normal);
      let low = Infinity;
      for (let i = 0; i < horse.count; i++) {
        if (horse.part[i] === PART.hoof) {
          low = Math.min(low, position[i * 3 + 1]);
        }
      }
      expect(low).toBeGreaterThan(-1.5); // a hoof that carries weight stands flat, it does not dig in
      expect(low).toBeLessThan(1.5);
    }
  });

  it('moves the head with the reach and the ear with the head', () => {
    const frame = { ...NEUTRAL, reach: 10, head: 0.4, ear: 0.2 };
    const m = jointMatrices(rig, JOINTS, frame);
    // The base of the neck stays where it turns, lowered by the reach.
    const base = apply(m[JOINT.head], JOINTS.head[0], -JOINTS.head[1]);
    expect(base[0]).toBeCloseTo(JOINTS.head[0], 6);
    expect(base[1]).toBeCloseTo(-JOINTS.head[1] - 10, 6);
    // The ear root turns with the head, and then about itself.
    const root = apply(m[JOINT.ear], JOINTS.ear[0], -JOINTS.ear[1]);
    const withHead = apply(m[JOINT.head], JOINTS.ear[0], -JOINTS.ear[1]);
    expect(root[0]).toBeCloseTo(withHead[0], 6);
    expect(root[1]).toBeCloseTo(withHead[1], 6);
  });
});
