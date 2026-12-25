import { describe, expect, it } from 'vitest';
import { apply, length, sub, twoBone } from '../animal3d/math3.js';
import { skin } from '../animal3d/skin3.js';
import { deerPose, deerShape, J as DJ, REST as DREST, GAIT } from '../animal3d/deer.js';
import { heronPose, heronShape, J as HJ, REST as HREST, STEP } from '../animal3d/heron.js';
import { duckPose, duckShape, J as UJ } from '../animal3d/duck.js';

const finite = (list) => list.every((n) => Number.isFinite(n));

describe('two bones', () => {
  it('reach a foot that is within reach, with the bones at their own lengths', () => {
    const hip = [0, 10, 0];
    const foot = [4, -20, 3];
    const { joint, end } = twoBone(hip, foot, 20, 18, [1, 0, 0]);
    expect(length(sub(end, foot))).toBeLessThan(1e-6);
    expect(length(sub(joint, hip))).toBeCloseTo(20, 5);
    expect(length(sub(end, joint))).toBeCloseTo(18, 5);
  });

  it('stretch straight toward a foot that is too far, without a bad number', () => {
    const { joint, end } = twoBone([0, 0, 0], [0, -100, 0], 20, 18, [1, 0, 0]);
    expect(finite([...joint, ...end])).toBe(true);
    expect(length(end)).toBeLessThanOrEqual(38);
  });
});

describe.each([
  ['a drake', () => duckShape('drake'), UJ],
  ['a hen', () => duckShape('hen'), UJ],
  ['a duckling', () => duckShape('duckling'), UJ],
  ['a doe', () => deerShape(0, false), DJ],
  ['a buck in winter', () => deerShape(1, true), DJ],
  ['a heron', () => heronShape(), HJ],
])('the mesh of %s', (_name, make) => {
  const { mesh } = make();

  it('has sound numbers, and fewer vertices than a 16-bit index can reach', () => {
    expect(mesh.count).toBeGreaterThan(300);
    expect(mesh.count).toBeLessThan(65536);
    expect(finite(Array.from(mesh.position))).toBe(true);
    expect(finite(Array.from(mesh.normal))).toBe(true);
    expect(finite(Array.from(mesh.colour))).toBe(true);
    expect(mesh.index.every((i) => i < mesh.count)).toBe(true);
  });
});

describe('the posed meshes', () => {
  it('skin to finite numbers in every pose of a long walk and flight', () => {
    const cases = [
      [duckShape('drake'), duckPose],
      [deerShape(0, true), deerPose],
      [heronShape(), heronPose],
    ];
    for (const [shape, pose] of cases) {
      const { mesh } = shape;
      const position = new Float32Array(mesh.count * 3);
      const normal = new Float32Array(mesh.count * 3);
      for (let s = 0; s < 40; s += 1.3) {
        const m = pose(shape, {
          seconds: s,
          heading: s * 0.7,
          walked: s * 60,
          gait: 1,
          stride: 1,
          walk: s % 1,
          open: 1,
          beat: s,
          stroke: 1,
          alert: 0.5,
          lower: 0.5,
          strike: 0.5,
          dabble: 0.3,
          look: 0.4,
        });
        skin(mesh, m, position, normal);
        expect(finite(Array.from(position))).toBe(true);
        expect(finite(Array.from(normal))).toBe(true);
      }
    }
  });
});

// where a foot is in the world: the end of the leg's rest pose, taken by the transform of its lower bone
const footOf = (m, joint, rest) => apply(m[joint], rest);

describe('the deer on foot', () => {
  const shape = deerShape(0, false);
  const walk = (walked, extra = {}) =>
    deerPose(shape, { seconds: 1, heading: 0, walked, gait: 1, ...extra });

  it('stands on four feet that are all at the ground, whatever the heading', () => {
    for (const heading of [0, 1, 2.5, -1.2]) {
      const m = deerPose(shape, { seconds: 3, heading, gait: 0 });
      for (let i = 0; i < 4; i++) {
        const foot = footOf(m, DJ.lower[i], DREST.leg[i].end);
        expect(foot[1]).toBeLessThan(2);
        expect(foot[1]).toBeGreaterThan(-2);
      }
    }
  });

  it('walks with feet that never go below the ground, and at least three of them down at once', () => {
    for (let w = 0; w < GAIT.stride * 2; w += 3) {
      const m = walk(w);
      const ys = [0, 1, 2, 3].map((i) => footOf(m, DJ.lower[i], DREST.leg[i].end)[1]);
      expect(Math.min(...ys)).toBeGreaterThan(-1.5);
      expect(ys.filter((y) => y < 1.5).length).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps a foot that is down still on the ground while the body goes by', () => {
    // two moments a little apart: a foot in a stance is at the same place in the world once the body's move is added
    const a = walk(100);
    const b = walk(106);
    let fixed = 0;
    for (let i = 0; i < 4; i++) {
      const fa = footOf(a, DJ.lower[i], DREST.leg[i].end);
      const fb = footOf(b, DJ.lower[i], DREST.leg[i].end);
      if (fa[1] < 1 && fb[1] < 1 && Math.abs(fb[0] + 6 - fa[0]) < 0.6) fixed++;
    }
    expect(fixed).toBeGreaterThanOrEqual(2);
  });

  it('lifts a foot in the swing', () => {
    let top = 0;
    for (let w = 0; w < GAIT.stride; w += 2)
      top = Math.max(top, footOf(walk(w), DJ.lower[3], DREST.leg[3].end)[1]);
    expect(top).toBeGreaterThan(GAIT.lift * 0.6);
  });
});

describe('the heron on foot', () => {
  const shape = heronShape();

  it('stands with both feet on the ground', () => {
    const m = heronPose(shape, { seconds: 2, heading: 1, gait: 0 });
    for (let i = 0; i < 2; i++) {
      const y = footOf(m, HJ.foot[i] ?? HJ.shin[i], HREST.leg[i].end)[1];
      expect(Math.abs(y)).toBeLessThan(2);
    }
  });

  it('steps high: a foot rises by about STEP.lift, and always one is down', () => {
    let top = 0;
    for (let w = 0; w < STEP.stride * 2; w += 1.5) {
      const m = heronPose(shape, { seconds: 2, heading: 0, walked: w, gait: 1 });
      const ys = [0, 1].map((i) => footOf(m, HJ.foot[i] ?? HJ.shin[i], HREST.leg[i].end)[1]);
      expect(Math.min(...ys)).toBeLessThan(1.5);
      top = Math.max(top, ...ys);
    }
    expect(top).toBeGreaterThan(STEP.lift * 0.6);
  });
});

describe('the deer drinking', () => {
  const shape = deerShape(0, false);
  const muzzle = (lower) =>
    apply(deerPose(shape, { seconds: 1, heading: 0, gait: 0, lower })[DJ.head], [84, 109, 0]);

  it('puts its muzzle to the ground, and the head comes down by degrees', () => {
    expect(muzzle(1)[1]).toBeLessThan(8);
    expect(muzzle(0.5)[1]).toBeLessThan(muzzle(0)[1]);
    expect(muzzle(1)[1]).toBeLessThan(muzzle(0.5)[1]);
  });

  it('keeps all four feet on the ground while it does', () => {
    const m = deerPose(shape, { seconds: 1, heading: 0, gait: 0, lower: 1 });
    for (let i = 0; i < 4; i++) {
      const foot = footOf(m, DJ.lower[i], DREST.leg[i].end);
      expect(Math.abs(foot[1])).toBeLessThan(2);
    }
  });
});

describe('the heron in the air', () => {
  const shape = heronShape();
  const pose = (extra) =>
    heronPose(shape, {
      seconds: 1,
      heading: 0,
      open: 1,
      beat: 0.3,
      stroke: 1,
      tuck: 1,
      lift: 60,
      ...extra,
    });
  const unit = (v) => v.map((n) => n / length(v));
  const cosine = (a, b) => unit(a).reduce((sum, n, i) => sum + n * unit(b)[i], 0);

  it('trails its legs straight back, the feet going on in the line of the shin', () => {
    const m = pose({});
    for (let i = 0; i < 2; i++) {
      const r = HREST.leg[i];
      const hip = apply(m[HJ.thigh[i]], r.hip);
      const knee = apply(m[HJ.thigh[i]], r.joint);
      const ankle = apply(m[HJ.shin[i]], r.end);
      const toe = apply(m[HJ.foot[i]], [r.end[0] + 10, r.end[1], r.end[2]]);
      expect(cosine(sub(knee, hip), sub(ankle, knee))).toBeGreaterThan(0.98);
      expect(cosine(sub(ankle, knee), sub(toe, ankle))).toBeGreaterThan(0.95);
      expect(ankle[0]).toBeLessThan(hip[0] - 30);
    }
  });

  it('lets them hang and reach forward and down to land', () => {
    const m = pose({ dangle: 1 });
    const r = HREST.leg[0];
    const knee = apply(m[HJ.thigh[0]], r.joint);
    const ankle = apply(m[HJ.shin[0]], r.end);
    const toe = apply(m[HJ.foot[0]], [r.end[0] + 10, r.end[1], r.end[2]]);
    expect(ankle[1]).toBeLessThan(knee[1]);
    expect(toe[0]).toBeGreaterThan(ankle[0]);
    expect(toe[1]).toBeLessThan(ankle[1]);
  });
});
