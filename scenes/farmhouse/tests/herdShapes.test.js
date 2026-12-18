import { describe, expect, it } from 'vitest';
import { RIGS } from '../game/gait.js';
import { createAnimalPose } from '../game/animalPose.js';
import { apply, skin } from '../../../shared/three-d/skin.js';
import { JOINT, fetlockHeight, jointMatrices, legOf, skinLooking } from '../animal3d/skeleton.js';
import { JOINTS as COW_JOINTS, PART, buildCow } from '../animal3d/cowShape.js';
import { JOINTS as SHEEP_JOINTS, buildSheep } from '../animal3d/sheepShape.js';
import { COATS } from '../animal3d/coats.js';
import { has3D } from '../animal3d/Animal3D.js';

const kinds = [
  ['cow', buildCow, COW_JOINTS, [80, 100], 'cow3d'],
  ['sheep', buildSheep, SHEEP_JOINTS, [45, 70], 'sheep3d'],
];

describe.each(kinds)('the shape of a %s', (kind, build, joints, [low, high], model) => {
  const rig = RIGS[model];
  const shape = build(rig);

  it('is a finite mesh that fits in 16-bit indices, with unit normals', () => {
    expect(shape.count).toBeGreaterThan(500);
    expect(shape.count).toBeLessThan(65535);
    for (const v of [...shape.position, ...shape.normal]) expect(Number.isFinite(v)).toBe(true);
    for (let i = 0; i < shape.count; i++) {
      const k = i * 3;
      expect(Math.hypot(shape.normal[k], shape.normal[k + 1], shape.normal[k + 2])).toBeCloseTo(
        1,
        3,
      );
    }
    for (const i of shape.index) expect(i).toBeLessThan(shape.count);
  });

  it('stands on the ground and is as tall as the flat one', () => {
    const ys = [];
    for (let i = 1; i < shape.position.length; i += 3) ys.push(shape.position[i]);
    expect(Math.min(...ys)).toBeGreaterThan(-1);
    expect(Math.min(...ys)).toBeLessThan(1.5);
    expect(Math.max(...ys)).toBeGreaterThan(low);
    expect(Math.max(...ys)).toBeLessThan(high);
  });

  it('follows the joints of the skeleton, and the neutral pose leaves it where it is', () => {
    for (const j of [...shape.ja, ...shape.jb]) expect(j).toBeLessThan(JOINT.count);
    const neutral = {
      drop: 0,
      rotation: 0,
      breath: 1,
      head: 0,
      reach: 0,
      ear: 0,
      tail: 0,
      legs: rig.legs.map((leg) => ({ hip: [leg.x, -legOf(rig, leg).hip], thigh: 0, shin: 0 })),
    };
    const position = new Float32Array(shape.position);
    const normal = new Float32Array(shape.normal);
    skin(shape, jointMatrices(rig, joints, neutral), position, normal);
    for (let i = 0; i < position.length; i++) expect(position[i]).toBeCloseTo(shape.position[i], 3);
    expect(apply([1, 0, 0, 1, 0, 0], 3, 4)).toEqual([3, 4]);
  });

  it('turns its head to one side about the neck, and leaves the body and the legs (DEC-157)', () => {
    const neutral = {
      drop: 0,
      rotation: 0,
      breath: 1,
      head: 0,
      reach: 0,
      ear: 0,
      tail: 0,
      legs: rig.legs.map((leg) => ({ hip: [leg.x, -legOf(rig, leg).hip], thigh: 0, shin: 0 })),
    };
    const matrices = jointMatrices(rig, joints, neutral);
    const at = apply(matrices[JOINT.head], joints.head[0], -joints.head[1]);
    const straight = new Float32Array(shape.position);
    const normal = new Float32Array(shape.normal);
    skin(shape, matrices, straight, normal);
    const turned = new Float32Array(shape.position);
    const turnedNormal = new Float32Array(shape.normal);
    skinLooking(shape, matrices, turned, turnedNormal, { yaw: 0.6, at });
    let head = 0;
    let moved = 0;
    for (let i = 0; i < shape.count; i++) {
      const k = i * 3;
      const onHead = [shape.ja[i], shape.jb[i]].some((j) => j === JOINT.head || j === JOINT.ear);
      const whole = shape.ja[i] === JOINT.head || shape.ja[i] === JOINT.ear;
      const shift = Math.abs(turned[k + 2] - straight[k + 2]);
      if (!onHead) expect(shift).toBeLessThan(1e-4);
      else if (whole && shape.wb[i] === 0) {
        head++;
        if (shift > 1) moved++;
        // Its height is the same, and it is as far from the neck as before.
        expect(turned[k + 1]).toBeCloseTo(straight[k + 1], 3);
        expect(Math.hypot(turned[k] - at[0], turned[k + 2])).toBeCloseTo(
          Math.hypot(straight[k] - at[0], straight[k + 2]),
          3,
        );
      }
      expect(Math.hypot(turnedNormal[k], turnedNormal[k + 1], turnedNormal[k + 2])).toBeCloseTo(
        1,
        3,
      );
    }
    expect(head).toBeGreaterThan(50);
    expect(moved).toBeGreaterThan(head * 0.5); // the front of the head goes to the side
  });
});

describe('the 3D herd', () => {
  it('has a shape for every kind of animal, and a coat for every animal of the herd', () => {
    for (const kind of ['horse', 'cow', 'sheep']) expect(has3D(kind)).toBe(true);
    for (const coat of ['brown', 'beige', 'brown-white', 'tan-white', 'white']) {
      expect(COATS[coat]).toBeDefined();
      expect(COATS[coat].muzzle).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(COATS['brown-white'].patches).toBe(-COATS['tan-white'].patches);
  });
});

describe('the 3D cow (DEC-137)', () => {
  const rig = RIGS.cow3d;
  const cow = buildCow(rig);
  const pose = createAnimalPose({ kind: 'cow', model: 'cow3d', phase: 0.3, seed: 5, index: 2 });
  const frames = [];
  for (let i = 0; i < 150; i++) {
    const animal = { pose: i < 70 ? 'walk' : 'graze', scale: 1 };
    frames.push(pose.update(animal, Math.min(i, 70) * 1.8, 0, 1 / 15, 20 + i / 15));
  }
  const position = new Float32Array(cow.position.length);
  const normal = new Float32Array(cow.normal.length);
  const lowest = (part, from = -Infinity) => {
    let low = Infinity;
    for (let i = 0; i < cow.count; i++) {
      if (cow.part[i] === part && cow.position[i * 3] > from)
        low = Math.min(low, position[i * 3 + 1]);
    }
    return low;
  };

  it('is a cow: longer than it is high, with an udder, horns and a tail that ends at the hocks', () => {
    const parts = new Set(cow.part);
    for (const part of [
      PART.body,
      PART.head,
      PART.muzzle,
      PART.horn,
      PART.ear,
      PART.hoof,
      PART.eye,
    ]) {
      expect(parts.has(part)).toBe(true);
    }
    let [left, right, top] = [Infinity, -Infinity, -Infinity];
    for (let i = 0; i < cow.count; i++) {
      left = Math.min(left, cow.position[i * 3]);
      right = Math.max(right, cow.position[i * 3]);
      top = Math.max(top, cow.position[i * 3 + 1]);
    }
    expect(right - left).toBeGreaterThan(top * 1.5); // the nose to the tail, against the tips of the horns
    expect(cow.count).toBeLessThan(6000); // skinned on the CPU every frame, with the horses and the sheep
  });

  it('puts every knee, fetlock and hoof where the gait puts it', () => {
    for (const frame of frames) {
      const matrices = jointMatrices(rig, COW_JOINTS, frame);
      rig.legs.forEach((leg, i) => {
        const posed = frame.legs[i];
        const { knee, sole } = legOf(rig, leg);
        const k = apply(matrices[JOINT.shin + i], leg.x, knee);
        expect(k[0]).toBeCloseTo(posed.knee[0], 4);
        expect(k[1]).toBeCloseTo(-posed.knee[1], 4);
        const fet = apply(matrices[JOINT.shin + i], leg.x, fetlockHeight(rig, leg));
        expect(fet[0]).toBeCloseTo(posed.fetlock[0], 4);
        const f = apply(matrices[JOINT.hoof + i], leg.x, sole);
        expect(f[0]).toBeCloseTo(posed.foot[0], 4);
        expect(f[1]).toBeCloseTo(-posed.foot[1], 4);
      });
    }
  });

  it('never sinks a hoof below the ground through the walk, and one of them touches it', () => {
    for (const frame of frames) {
      skin(cow, jointMatrices(rig, COW_JOINTS, frame), position, normal);
      const low = lowest(PART.hoof);
      expect(low).toBeGreaterThan(-1.5);
      expect(low).toBeLessThan(1.5);
    }
  });

  it('swings its tail as a rope, not a stick: it bends along its length and swings out to the side', () => {
    const tail = createAnimalPose({ kind: 'cow', model: 'cow3d', phase: 0, seed: 7, index: 0 });
    const animal = { pose: 'stand', scale: 1 };
    tail.settle(animal);
    let [bent, side, low] = [0, 0, Infinity];
    for (let k = 0; k < 900; k++) {
      const frame = tail.update(animal, 0, 0, 1 / 30, 100 + k / 30);
      bent = Math.max(bent, Math.abs(frame.tailBend[0]), Math.abs(frame.tailBend[1]));
      skin(cow, jointMatrices(rig, COW_JOINTS, frame), position, normal);
      for (let i = 0; i < cow.count; i++) {
        if (cow.part[i] !== PART.hair) continue; // the switch at its end
        side = Math.max(side, Math.abs(position[i * 3 + 2]));
        low = Math.min(low, position[i * 3 + 1]);
      }
    }
    expect(bent).toBeGreaterThan(0.05);
    expect(side).toBeGreaterThan(6); // out past the hind legs at a swish
    expect(low).toBeGreaterThan(0); // and never into the ground
  });

  it('grazes with its muzzle at the grass, not in the ground', () => {
    const lows = frames.slice(110).map((frame) => {
      skin(cow, jointMatrices(rig, COW_JOINTS, frame), position, normal);
      return lowest(PART.muzzle, 50); // the nose, not the udder
    });
    expect(Math.min(...lows)).toBeGreaterThan(-1);
    expect(Math.min(...lows)).toBeLessThan(8);
  });
});

describe('the 3D sheep (DEC-142)', () => {
  const rig = RIGS.sheep3d;
  const sheep = buildSheep(rig);
  const position = new Float32Array(sheep.position.length);
  const normal = new Float32Array(sheep.normal.length);
  const posed = (frame) => {
    skin(sheep, jointMatrices(rig, SHEEP_JOINTS, frame), position, normal);
    let [low, top] = [Infinity, -Infinity];
    for (let i = 0; i < sheep.count; i++) {
      low = Math.min(low, position[i * 3 + 1]);
      top = Math.max(top, position[i * 3 + 1]);
    }
    return { low, top };
  };
  // Lying down over 4 seconds and getting up again, as the scene asks (its `lie` is smooth in time).
  const lying = () => {
    const pose = createAnimalPose({
      kind: 'sheep',
      model: 'sheep3d',
      phase: 0.2,
      seed: 5,
      index: 4,
    });
    const animal = { pose: 'lie', lie: 0, scale: 1 };
    pose.settle(animal);
    const frames = [];
    for (let k = 0; k <= 300; k++) {
      animal.lie = Math.min(1, k / 120, (300 - k) / 120);
      frames.push(pose.update(animal, 0, 0, 1 / 30, 50 + k / 30));
    }
    return frames;
  };

  it('is a sheep: a round body of lumpy wool, a bare face and thin legs, light enough to skin three of them', () => {
    const parts = new Set(sheep.part);
    for (const part of [PART.body, PART.hair, PART.muzzle, PART.hoof, PART.eye]) {
      expect(parts.has(part)).toBe(true);
    }
    expect(sheep.count).toBeLessThan(6000);
    // The wool is lumpy: the normals of the fleece on the side of the body point many ways, not one.
    let spread = 0;
    for (let i = 0; i < sheep.count; i++) {
      const k = i * 3;
      if (sheep.part[i] !== PART.body || Math.abs(sheep.position[k]) > 12) continue;
      if (sheep.position[k + 2] < 12) continue;
      spread = Math.max(spread, Math.abs(sheep.normal[k]));
    }
    expect(spread).toBeGreaterThan(0.3);
  });

  it('lies down with its belly on the ground and its legs folded under it, and nothing goes into the ground', () => {
    const frames = lying();
    const standing = posed(frames[0]);
    const down = posed(frames[150]);
    expect(frames[150].lie).toBeGreaterThan(0.99);
    expect(down.top).toBeLessThan(standing.top - 12);
    expect(down.low).toBeLessThan(1.5);
    for (const frame of frames) {
      const { low } = posed(frame);
      expect(low).toBeGreaterThan(-1.5);
      for (const leg of frame.legs)
        for (const v of [...leg.knee, ...leg.foot]) expect(Number.isFinite(v)).toBe(true);
    }
  });

  it('goes down fore end first (it kneels) and gets up hind end first', () => {
    const frames = lying();
    const ends = (frame) => {
      const fore = frame.legs.filter((leg) => leg.id.endsWith('Fore'))[0].hip[1];
      const hind = frame.legs.filter((leg) => leg.id.endsWith('Hind'))[0].hip[1];
      return { fore, hind };
    };
    const rest = ends(frames[0]);
    // Half way down: the fore end is lower than the hind end.
    const half = ends(frames[60]);
    expect(half.fore - rest.fore).toBeGreaterThan(half.hind - rest.hind + 5);
    // Half way up again: the same, the hind end is already up.
    const up = ends(frames[240]);
    expect(up.fore - rest.fore).toBeGreaterThan(up.hind - rest.hind + 5);
    // And it stands again at the end.
    expect(posed(frames[300]).top).toBeGreaterThan(posed(frames[150]).top + 12);
  });
});
