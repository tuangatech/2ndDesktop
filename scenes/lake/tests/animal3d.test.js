import { describe, expect, it } from 'vitest';
import { apply, length, sub, twoBone } from '../animal3d/math3.js';
import { skin } from '../animal3d/skin3.js';
import { deerPose, deerShape, J as DJ, REST as DREST, GAIT } from '../animal3d/deer.js';
import { heronPose, heronShape, J as HJ, REST as HREST, STEP } from '../animal3d/heron.js';
import { duckPose, duckShape, J as UJ } from '../animal3d/duck.js';
import { BEAT as BB, J as BJ, butterflyPose, butterflyShape } from '../animal3d/butterfly.js';
import { J as FIJ, fishPose, fishShape, leapAt, riseAt } from '../animal3d/fish.js';
import { J as GJ, REST as GREST, goosePose, gooseShape } from '../animal3d/goose.js';
import {
  BEAT,
  COPIES,
  J as FJ,
  WJ,
  dragonflyParts,
  dragonflyPose,
  dragonflyShape,
  dragonflyWingPose,
  dragonflyWingShape,
} from '../animal3d/dragonfly.js';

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
  ['the body of a blue darner', () => dragonflyShape('blue'), FJ],
  ['the body of a red skimmer', () => dragonflyShape('red'), FJ],
  ['the wings of a blue darner', () => dragonflyWingShape('blue'), WJ],
  ['the wings of a red skimmer', () => dragonflyWingShape('red'), WJ],
  ['a monarch', () => butterflyShape('monarch'), BJ],
  ['a sulphur', () => butterflyShape('sulphur'), BJ],
  ['a goose', () => gooseShape(), GJ],
  ['a bass', () => fishShape('bass'), FIJ],
  ['a trout', () => fishShape('trout'), FIJ],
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
      [dragonflyShape('blue'), dragonflyPose],
      [dragonflyWingShape('red'), dragonflyWingPose],
      [butterflyShape('monarch'), butterflyPose],
      [butterflyShape('sulphur'), butterflyPose],
      [gooseShape(), goosePose],
      [fishShape('bass'), fishPose],
      [fishShape('trout'), fishPose],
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
    expect(muzzle(1)[1]).toBeLessThan(12);
    expect(muzzle(0.5)[1]).toBeLessThan(muzzle(0)[1]);
    expect(muzzle(1)[1]).toBeLessThan(muzzle(0.5)[1]);
  });

  it('keeps all four feet on the ground, the legs straight, and the fore feet apart, one ahead of the other (it does not kneel)', () => {
    const m = deerPose(shape, { seconds: 1, heading: 0, gait: 0, lower: 1 });
    for (let i = 0; i < 4; i++) {
      const foot = footOf(m, DJ.lower[i], DREST.leg[i].end);
      expect(Math.abs(foot[1])).toBeLessThan(2);
      const r = DREST.leg[i];
      const hip = apply(m[DJ.upper[i]], r.hip);
      const bones = length(sub(r.joint, r.hip)) + length(sub(r.end, r.joint));
      expect(length(sub(foot, hip)) / bones).toBeGreaterThan(0.93);
    }
    const x = (i) => footOf(m, DJ.lower[i], DREST.leg[i].end)[0];
    expect(x(2) - x(3)).toBeGreaterThan(20);
  });
});

describe('the deer grazing', () => {
  const shape = deerShape(0, false);
  const posed = (extra) => deerPose(shape, { seconds: 1, heading: 0, gait: 0, ...extra });
  const muzzle = (graze) => apply(posed({ graze })[DJ.head], [84, 109, 0]);
  // how straight a leg is: the foot's distance from the hip over the two bones' length (1 is a straight leg)
  const straight = (m, i) => {
    const r = DREST.leg[i];
    const hip = apply(m[DJ.upper[i]], r.hip);
    const foot = apply(m[DJ.lower[i]], r.end);
    const bones = length(sub(r.joint, r.hip)) + length(sub(r.end, r.joint));
    return length(sub(foot, hip)) / bones;
  };

  it('puts its head to the grass by degrees, the shoulders a little lower', () => {
    expect(muzzle(1)[1]).toBeLessThan(20);
    expect(muzzle(0.5)[1]).toBeLessThan(muzzle(0)[1]);
    expect(muzzle(1)[1]).toBeLessThan(muzzle(0.5)[1]);
    const withers = (graze) => apply(posed({ graze })[DJ.body], [31, 88, 0])[1];
    expect(withers(1)).toBeLessThan(withers(0) - 4);
  });

  it('keeps all four legs straight and all four feet on the ground', () => {
    const m = posed({ graze: 1 });
    for (let i = 0; i < 4; i++) {
      expect(straight(m, i)).toBeGreaterThan(0.94);
      expect(Math.abs(footOf(m, DJ.lower[i], DREST.leg[i].end)[1])).toBeLessThan(2);
    }
  });

  it('the drink wins where both are asked', () => {
    expect(posed({ lower: 1, graze: 1 })).toEqual(posed({ lower: 1 }));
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

describe('the dragonfly', () => {
  const wings = dragonflyWingShape('blue');
  const body = dragonflyShape('blue');
  // the tip of the right fore wing (joint 1), at rest: out along +z from its root
  const tipOf = (m, wing = 1, copy = 1) =>
    apply(m[WJ.of(wing, copy)], [0.6, 0.6, wing % 2 ? 5 : -5]);

  it('is made of a solid body and see-through wings, in the order they are drawn', () => {
    const parts = dragonflyParts('blue');
    expect(parts.map((p) => p.glass)).toEqual([false, true]);
    expect(parts[0].alpha).toBe(1);
    expect(parts[1].alpha).toBeLessThan(0.8);
  });

  it('lifts the wings together in the upstroke and lowers them in the downstroke, left and right alike', () => {
    for (const wing of [0, 1, 2, 3]) {
      // the hind wings are a little behind the fore wings, so their upstroke is that much later
      const late = wing > 1 ? BEAT.lag : 0;
      const up = dragonflyWingPose(wings, { beat: 0.25 - late });
      const down = dragonflyWingPose(wings, { beat: 0.75 - late });
      expect(tipOf(up, wing)[1]).toBeGreaterThan(tipOf(down, wing)[1] + 1);
    }
    const up = dragonflyWingPose(wings, { beat: 0.25 });
    // the two sides are mirror images
    expect(tipOf(up, 0)[1]).toBeCloseTo(tipOf(up, 1)[1], 5);
    expect(tipOf(up, 0)[2]).toBeCloseTo(-tipOf(up, 1)[2], 5);
  });

  it('beats the hind wings a little after the fore wings', () => {
    const m = dragonflyWingPose(wings, { beat: 0.25 });
    expect(Math.abs(tipOf(m, 1)[1] - tipOf(m, 3)[1])).toBeGreaterThan(0.5);
  });

  it('shows one copy of each wing, or a fan of three when it flies fast', () => {
    const still = dragonflyWingPose(wings, { beat: 0.2, blur: 0 });
    const fan = dragonflyWingPose(wings, { beat: 0.2, blur: 1 });
    for (const wing of [0, 1, 2, 3]) {
      // a hidden copy has shrunk to a point
      expect(still[WJ.of(wing, 0)][0]).toBe(0);
      expect(fan[WJ.of(wing, 0)][0]).not.toBe(0);
      const spread = [0, 1, 2].map((c) => tipOf(fan, wing, c)[1]);
      expect(Math.max(...spread) - Math.min(...spread)).toBeGreaterThan(0.8);
    }
    expect(COPIES).toBe(3);
  });

  it('rests with the wings flat out to the sides', () => {
    const m = dragonflyWingPose(wings, { beat: 0.3, settle: 1 });
    for (const wing of [0, 1, 2, 3]) {
      const tip = tipOf(m, wing);
      expect(Math.abs(tip[1] - 0.6)).toBeLessThan(0.7);
      expect(Math.abs(tip[2])).toBeGreaterThan(4.5);
    }
  });

  it('hangs the body at its height, turns it to its heading, and curls the tail down', () => {
    const m = dragonflyPose(body, { lift: 30, heading: Math.PI / 2, curl: 0 });
    const nose = apply(m[FJ.root], [2, 0, 0]);
    expect(nose[1]).toBeCloseTo(30, 5);
    expect(nose[2]).toBeGreaterThan(1.9); // heading pi/2 faces the viewer
    const flat = dragonflyPose(body, { curl: 0 });
    const curled = dragonflyPose(body, { curl: 1 });
    const end = (m) => apply(m[FJ.tail[2]], [-7.6, -0.3, 0]);
    expect(end(curled)[1]).toBeLessThan(end(flat)[1] - 1.5);
  });
});

describe('the butterfly', () => {
  const monarch = butterflyShape('monarch');
  const sulphur = butterflyShape('sulphur');
  // the tip of a wing, at rest: out along z from its root (fore wings 4.2 cm long, hind wings 3.1)
  const tipOf = (m, wing) =>
    apply(m[BJ.wing(wing)], [0.5, 0.17, (wing % 2 ? 1 : -1) * (wing > 1 ? 3 : 4.2)]);

  it('is one skinned mesh of a few thousand vertices, the sulphur smaller than the monarch', () => {
    expect(monarch.mesh.count).toBeLessThan(6500);
    const span = (shape) => {
      let most = 0;
      for (let i = 2; i < shape.mesh.position.length; i += 3)
        most = Math.max(most, shape.mesh.position[i]);
      return 2 * most;
    };
    expect(span(monarch)).toBeGreaterThan(8);
    expect(span(monarch)).toBeLessThan(10);
    expect(span(sulphur)).toBeCloseTo(span(monarch) * 0.62, 1);
  });

  it('beats its wings up and down, left and right as mirror images, the hind ones a little late', () => {
    const up = butterflyPose(monarch, { beat: 0.25 });
    const down = butterflyPose(monarch, { beat: 0.75 });
    for (const wing of [0, 1, 2, 3])
      expect(tipOf(up, wing)[1]).toBeGreaterThan(tipOf(down, wing)[1] + 1);
    expect(tipOf(up, 0)[1]).toBeCloseTo(tipOf(up, 1)[1], 5);
    expect(tipOf(up, 0)[2]).toBeCloseTo(-tipOf(up, 1)[2], 5);
    expect(BB.lag).toBeGreaterThan(0);
  });

  it('glides with the wings still in a V when the stroke is 0', () => {
    const a = butterflyPose(monarch, { beat: 0.1, stroke: 0 });
    const b = butterflyPose(monarch, { beat: 0.6, stroke: 0 });
    expect(tipOf(a, 1)).toEqual(tipOf(b, 1));
    expect(tipOf(a, 1)[1]).toBeGreaterThan(0.17 + 0.8); // raised above the body
  });

  it('shuts the wings up over the back when it rests, and spreads them flat to bask', () => {
    const shut = butterflyPose(monarch, { fold: 1, beat: 0.3 });
    for (const wing of [0, 1, 2, 3]) {
      const tip = tipOf(shut, wing);
      expect(tip[1]).toBeGreaterThan(2.4);
      expect(Math.abs(tip[2])).toBeLessThan(1.2);
    }
    const flat = butterflyPose(monarch, { stroke: 0, mean: 0 });
    for (const wing of [0, 1, 2, 3])
      expect(Math.abs(tipOf(flat, wing)[1] - 0.17)).toBeLessThan(0.3);
  });

  it('puts out its proboscis only when it feeds', () => {
    const away = butterflyPose(monarch, { feed: 0 });
    const out = butterflyPose(monarch, { feed: 1 });
    expect(Math.abs(away[BJ.probe][0])).toBeLessThan(0.01); // shrunk to nothing
    expect(out[BJ.probe][0]).toBeGreaterThan(0.9);
    const tip = (m) => apply(m[BJ.probe], [1.55, -0.62, 0]);
    expect(tip(out)[1]).toBeLessThan(0);
  });

  it('hangs at its height, faces its heading, and bends the abdomen down', () => {
    const m = butterflyPose(monarch, { lift: 20, heading: Math.PI / 2 });
    const nose = apply(m[BJ.root], [1, 0, 0]);
    expect(nose[1]).toBeCloseTo(20, 5);
    expect(nose[2]).toBeGreaterThan(0.9);
    const flat = butterflyPose(monarch, { curl: 0 });
    const curled = butterflyPose(monarch, { curl: 1 });
    const end = (p) => apply(p[BJ.abd[1]], [-2.1, -0.15, 0]);
    expect(end(curled)[1]).toBeLessThan(end(flat)[1] - 0.3);
  });
});

describe('the goose', () => {
  const shape = gooseShape();
  const wing = (m, side) => apply(m[GJ.hand[side]], [-16, 43.2, side ? 82 : -82]);
  const head = (m) => apply(m[GJ.head], GREST.head);

  it('is a few thousand vertices, 100 cm long with its neck and about 170 cm across the wings', () => {
    expect(shape.mesh.count).toBeLessThan(4000);
    const at = (axis) => {
      let low = Infinity;
      let high = -Infinity;
      for (let i = axis; i < shape.mesh.position.length; i += 3) {
        low = Math.min(low, shape.mesh.position[i]);
        high = Math.max(high, shape.mesh.position[i]);
      }
      return high - low;
    };
    expect(at(0)).toBeGreaterThan(90);
    expect(at(0)).toBeLessThan(110);
    expect(at(2)).toBeGreaterThan(160);
    expect(at(2)).toBeLessThan(180);
  });

  it('beats its wings up and down, the two as mirror images', () => {
    const up = goosePose(shape, { open: 1, beat: 0.25, stroke: 1 });
    const down = goosePose(shape, { open: 1, beat: 0.75, stroke: 1 });
    for (const side of [0, 1]) expect(wing(up, side)[1]).toBeGreaterThan(wing(down, side)[1] + 30);
    expect(wing(up, 0)[1]).toBeCloseTo(wing(up, 1)[1], 3);
    expect(wing(up, 0)[2]).toBeCloseTo(-wing(up, 1)[2], 3);
  });

  it('holds the wings out in a glide whatever the beat, a little above level', () => {
    const a = goosePose(shape, { open: 1, beat: 0.1, stroke: 0 });
    const b = goosePose(shape, { open: 1, beat: 0.6, stroke: 0 });
    expect(wing(a, 1)[1]).toBeCloseTo(wing(b, 1)[1], 6);
    expect(wing(a, 1)[2]).toBeGreaterThan(70);
  });

  it('folds the wings away on the flanks when it floats, and shows no folded wing in the air', () => {
    const afloat = goosePose(shape, { open: 0 });
    const flying = goosePose(shape, { open: 1 });
    const flat = (m) => [0, 1, 2, 4, 5, 6, 8, 9, 10].every((i) => m[i] === 0);
    expect(flat(afloat[GJ.arm[0]])).toBe(true);
    expect(flat(afloat[GJ.hand[1]])).toBe(true);
    expect(flat(afloat[GJ.stowed])).toBe(false);
    expect(flat(flying[GJ.stowed])).toBe(true);
    expect(flat(flying[GJ.hand[1]])).toBe(false);
  });

  it('stretches its neck out forward in flight, and holds it up when it is alert', () => {
    const afloat = head(goosePose(shape, { open: 0, neck: 0 }));
    const flying = head(goosePose(shape, { open: 1, neck: 1 }));
    const alert = head(goosePose(shape, { open: 0, neck: 0, alert: 1 }));
    expect(flying[0]).toBeGreaterThan(afloat[0] + 8);
    expect(flying[1]).toBeLessThan(afloat[1] - 8);
    expect(alert[1]).toBeGreaterThan(afloat[1] + 1);
    expect(
      length(sub(flying, apply(goosePose(shape, { open: 1, neck: 1 })[GJ.body], [24, 41, 0]))),
    ).toBeLessThan(60);
  });

  it('tucks its feet back under the tail in flight, and hangs them forward to land', () => {
    const foot = (m) => apply(m[GJ.shin[1]], GREST.leg[1].end);
    const tucked = foot(goosePose(shape, { open: 1, lift: 100 }));
    const hung = foot(goosePose(shape, { open: 1, lift: 100, dangle: 1 }));
    expect(tucked[0]).toBeLessThan(GREST.leg[1].hip[0] - 15);
    expect(hung[0]).toBeGreaterThan(GREST.leg[1].hip[0] + 5);
    expect(hung[1]).toBeLessThan(tucked[1] - 8);
  });
});

describe('the fish', () => {
  const bounds = (shape, frame) => {
    const { mesh } = shape;
    const position = new Float32Array(mesh.count * 3);
    const normal = new Float32Array(mesh.count * 3);
    skin(mesh, fishPose(shape, frame), position, normal);
    let low = Infinity;
    let high = -Infinity;
    for (let i = 1; i < position.length; i += 3) {
      low = Math.min(low, position[i]);
      high = Math.max(high, position[i]);
    }
    return { low, high, position };
  };

  it('is about as long as a real one, nose to tail', () => {
    for (const [kind, cm] of [
      ['bass', 38],
      ['trout', 42],
    ]) {
      const { mesh } = fishShape(kind);
      let min = Infinity;
      let max = -Infinity;
      for (let i = 0; i < mesh.count; i++) {
        min = Math.min(min, mesh.position[i * 3]);
        max = Math.max(max, mesh.position[i * 3]);
      }
      expect(max - min).toBeGreaterThan(cm);
      expect(max - min).toBeLessThan(cm * 1.3);
    }
  });

  it('bends when it curls and its tail swings when it beats, with its length kept about the same', () => {
    const shape = fishShape('bass');
    const straight = bounds(shape, {});
    const curled = bounds(shape, { curl: 1 });
    const beating = bounds(shape, { beat: 0.25, stroke: 1 });
    const moved = (a, b) => a.position.some((v, i) => Math.abs(v - b.position[i]) > 1);
    expect(moved(straight, curled)).toBe(true);
    expect(moved(straight, beating)).toBe(true);
    // a curl brings the tail round: the fish is shorter nose to tail than a straight one
    const span = (r) => {
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < r.position.length; i += 3) {
        lo = Math.min(lo, r.position[i]);
        hi = Math.max(hi, r.position[i]);
      }
      return hi - lo;
    };
    expect(span(curled)).toBeLessThan(span(straight) - 5);
  });

  it('opens its mouth by dropping the lower jaw', () => {
    const shape = fishShape('trout');
    const shut = fishPose(shape, { gape: 0 })[FIJ.jaw];
    const open = fishPose(shape, { gape: 1 })[FIJ.jaw];
    const tip = [shape.kind.jaw.pivot[0] + shape.kind.jaw.length, 0, 0];
    expect(apply(open, tip)[1]).toBeLessThan(apply(shut, tip)[1] - 1.5);
  });

  it.each(['bass', 'trout'])('a %s leaps out of the water and falls back into it', (kind) => {
    const shape = fishShape(kind);
    let top = -Infinity;
    const edge = (p) => {
      const a = leapAt(p, kind, 40, 38);
      return bounds(shape, { ...a.frame, lift: a.lift }).high;
    };
    for (let p = 0; p <= 1.0001; p += 0.05) {
      const a = leapAt(p, kind, 40, 38);
      expect(finite([a.dx, a.lift, ...Object.values(a.frame)])).toBe(true);
      top = Math.max(top, a.lift);
    }
    expect(top).toBeGreaterThan(30);
    // it leaves with its nose out and its tail under, and comes back the same way round in
    expect(edge(0)).toBeGreaterThan(0);
    expect(leapAt(0, kind).lift).toBeLessThan(0);
    expect(leapAt(1, kind).lift).toBeLessThan(0);
    expect(leapAt(0.1, kind).frame.pitch).toBeGreaterThan(0.5);
    expect(leapAt(0.9, kind).frame.pitch).toBeLessThan(-0.5);
  });

  it('rises to a fly with most of its body under the water the whole time', () => {
    const shape = fishShape('trout');
    for (let p = 0; p <= 1.0001; p += 0.1) {
      const a = riseAt(p);
      expect(a.lift).toBeLessThan(0);
      expect(bounds(shape, { ...a.frame, lift: a.lift }).high).toBeLessThan(14);
    }
    expect(bounds(shape, { ...riseAt(0.4).frame, lift: riseAt(0.4).lift }).high).toBeGreaterThan(0);
  });
});
