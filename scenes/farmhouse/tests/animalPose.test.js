import { describe, expect, it } from 'vitest';
import { RIGS, poseAt } from '../game/gait.js';
import { secondaryAt } from '../game/secondary.js';
import { DOWN, TILT, createAnimalPose } from '../game/animalPose.js';

const KINDS = Object.keys(RIGS);
const walking = { pose: 'walk', scale: 1 };
const standing = { pose: 'stand', scale: 1 };
const grazing = { pose: 'graze', scale: 1 };

describe('the pose of an animal (DEC-127)', () => {
  it.each(KINDS)('%s: standing still does not advance the walk', (kind) => {
    const pose = createAnimalPose({ kind, phase: 0.4 });
    for (let i = 0; i < 30; i++) pose.update(standing, 100, 200, 1 / 15, i / 15);
    expect(pose.debug().phase).toBeCloseTo(0.4, 9);
    expect(pose.debug().swing).toBeCloseTo(0, 6);
  });

  it.each(KINDS)('%s: ground covered advances the phase and starts the walk', (kind) => {
    const pose = createAnimalPose({ kind, phase: 0 });
    pose.update(walking, 0, 0, 1 / 15, 0);
    for (let i = 1; i <= 30; i++) pose.update(walking, i * 3, 0, 1 / 15, i / 15);
    expect(pose.debug().phase).not.toBeCloseTo(0, 3);
    expect(pose.debug().swing).toBeGreaterThan(0.9);
  });

  it.each(KINDS)('%s: the frame is the gait and the small movements put together', (kind) => {
    const pose = createAnimalPose({ kind, phase: 0.25, seed: 7, index: 3 });
    let frame;
    for (let i = 0; i <= 20; i++) frame = pose.update(grazing, i * 2, 5, 1 / 15, 12 + i / 15);
    const d = pose.debug();
    const direct = poseAt(RIGS[kind], { phase: d.phase, swing: d.swing, tilt: d.tilt });
    const extra = secondaryAt(kind, {
      seconds: 12 + 20 / 15,
      seed: 7,
      index: 3,
      phase: d.phase,
      swing: d.swing,
      down: d.down,
    });
    expect(frame.drop).toBe(direct.drop);
    expect(frame.rotation).toBe(direct.tilt + extra.sway);
    expect(frame.legs).toEqual(direct.legs);
    for (const k of ['breath', 'head', 'reach', 'ear', 'tail']) expect(frame[k]).toBe(extra[k]);
  });

  it.each(KINDS)('%s: settle forgets the way and keeps what the pose asks for', (kind) => {
    const pose = createAnimalPose({ kind, phase: 0.6 });
    for (let i = 0; i < 40; i++) pose.update(walking, i * 4, 0, 1 / 15, i / 15);
    pose.settle(grazing);
    expect(pose.debug()).toMatchObject({
      phase: 0.6,
      swing: 0,
      tilt: TILT.graze,
      down: DOWN.graze,
    });
    pose.settle(walking);
    expect(pose.debug().swing).toBe(1);
  });

  it('a phase of more than one turn is brought back into one', () => {
    expect(createAnimalPose({ kind: 'horse', phase: 2.25 }).debug().phase).toBeCloseTo(0.25, 9);
  });
  it('a body drawn bigger counts the ground in its own size, so its hooves do not slide (DEC-135)', () => {
    const rig = RIGS.horse3d;
    const pose = createAnimalPose({ kind: 'horse', model: 'horse3d', phase: 0, size: 1.3 });
    expect(pose.rig).toBe(rig);
    pose.update(walking, 0, 0, 1 / 30, 0);
    pose.update(walking, 13, 0, 1 / 30, 1 / 30);
    // 13 units of the scene at scale 1 are 10 units of a body drawn 1.3 times bigger
    expect(pose.debug().phase).toBeCloseTo(10 / rig.stride, 9);
  });

  it('the 3D horse nods twice in a stride, the flat horse once', () => {
    const at = (kind, phase) =>
      secondaryAt(kind, { seconds: 3, seed: 1, index: 0, phase, swing: 1, down: 0 }).head;
    expect(at('horse3d', 0.1)).toBeCloseTo(at('horse3d', 0.6), 9);
    expect(at('horse', 0.1)).not.toBeCloseTo(at('horse', 0.6), 3);
  });
});
