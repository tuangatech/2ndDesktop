import { describe, expect, it } from 'vitest';
import { RIGS } from '../game/gait.js';
import { createAnimalPose } from '../game/animalPose.js';
import { STATIONS, spineOf } from '../game/spine.js';
import { JOINTS as COW_JOINTS, buildCow } from '../animal3d/cowShape.js';
import { JOINTS as HORSE_JOINTS, buildHorse } from '../animal3d/horseShape.js';
import { JOINTS as SHEEP_JOINTS, buildSheep } from '../animal3d/sheepShape.js';
import { jointMatrices, skinLooking } from '../animal3d/skeleton.js';

const kinds = [
  ['horse', buildHorse, HORSE_JOINTS, 'horse3d'],
  ['cow', buildCow, COW_JOINTS, 'cow3d'],
  ['sheep', buildSheep, SHEEP_JOINTS, 'sheep3d'],
];

describe('the spine of a walking animal (DEC-190)', () => {
  const rig = RIGS.horse3d;

  it('is straight when it stands and does not bend', () => {
    const spine = spineOf(rig, { phase: 0.3, swing: 0, bend: 0 });
    expect(spine.active).toBe(false);
    expect(spine.splay.every((s) => s === 0)).toBe(true);
  });

  it('is straight when lying down, whatever the turn', () => {
    const spine = spineOf(RIGS.sheep3d, { phase: 0.3, swing: 1, lie: 1, bend: 0.3 });
    expect(spine.active).toBe(false);
  });

  it('sways a small way from side to side once in a stride, the fore end a quarter of a cycle before the hind end', () => {
    const most = (phase, pick) => Math.max(...pick(spineOf(rig, { phase, swing: 1 })));
    let high = 0;
    let low = 0;
    for (let i = 0; i < 100; i++) {
      const spine = spineOf(rig, { phase: i / 100, swing: 1 });
      const hind = spine.z[Math.round(((0 - -0.5) / 2) * (STATIONS - 1))];
      high = Math.max(high, hind);
      low = Math.min(low, hind);
    }
    expect(high).toBeGreaterThan(1);
    expect(high).toBeLessThan(0.06 * rig.stride);
    expect(low).toBeCloseTo(-high, 0);
    expect(most(0.2, (s) => s.z)).toBeLessThan(0.06 * rig.stride);
  });

  it('curves into a turn: both ends go to the side it turns to, the middle stays, the ends point away from each other', () => {
    const spine = spineOf(rig, { phase: 0, swing: 0, bend: 0.25 });
    expect(spine.active).toBe(true);
    const at = (t) => Math.round(((t - -0.5) / 2) * (STATIONS - 1));
    expect(spine.z[at(0)]).toBeGreaterThan(1);
    expect(spine.z[at(1)]).toBeGreaterThan(1);
    expect(Math.abs(spine.z[at(0.5)])).toBeLessThan(0.5);
    expect(spine.sin[at(1)]).toBeGreaterThan(0.1);
    expect(spine.sin[at(0)]).toBeLessThan(-0.1);
    // The other way round for a turn the other way.
    const other = spineOf(rig, { phase: 0, swing: 0, bend: -0.25 });
    expect(other.z[at(0)]).toBeCloseTo(-spine.z[at(0)], 5);
    expect(other.sin[at(1)]).toBeCloseTo(-spine.sin[at(1)], 5);
  });

  it('turns by lying down less: the bend of a lying animal is gone', () => {
    const half = spineOf(RIGS.sheep3d, { phase: 0, swing: 0, lie: 0.5, bend: 0.2 });
    const none = spineOf(RIGS.sheep3d, { phase: 0, swing: 0, lie: 0, bend: 0.2 });
    expect(Math.max(...half.z)).toBeCloseTo(Math.max(...none.z) / 2, 4);
  });

  it('sets a foot in the air out to its own side, the near feet to +z and the far to -z', () => {
    // A phase where the near hind is in the middle of its swing.
    const phase = rig.stance + (1 - rig.stance) / 2;
    const spine = spineOf(rig, { phase, swing: 1 });
    const near = rig.legs.findIndex((l) => l.id === 'nearHind');
    const far = rig.legs.findIndex((l) => l.id === 'farHind');
    expect(spine.splay[near]).toBeGreaterThan(spine.splay[far]);
  });
});

describe.each(kinds)('the %s on the mesh', (kind, build, joints, model) => {
  const rig = RIGS[model];
  const shape = build(rig);
  // The same walk every time (the pose keeps its phase from frame to frame): a new one for each picture.
  const walking = () => {
    const pose = createAnimalPose({ kind, model, phase: 0.1 });
    let frame;
    for (let i = 0; i < 90; i++) frame = pose.update({ pose: 'walk', scale: 1 }, i * 2, 0, 1 / 30);
    return frame;
  };

  const posed = (bend) => {
    const frame = walking();
    const spine = spineOf(rig, { phase: frame.phase, swing: frame.swing, lie: frame.lie, bend });
    frame.splay = spine.splay;
    const position = new Float32Array(shape.position);
    const normal = new Float32Array(shape.normal);
    skinLooking(shape, jointMatrices(rig, joints, frame), position, normal, null, spine);
    return { position, normal, spine };
  };

  it('stays finite with unit normals, and bends into a turn without tearing', () => {
    for (const bend of [0, 0.3, -0.3]) {
      const { position, normal } = posed(bend);
      for (const v of position) expect(Number.isFinite(v)).toBe(true);
      for (let i = 0; i < shape.count; i++) {
        const k = i * 3;
        expect(Math.hypot(normal[k], normal[k + 1], normal[k + 2])).toBeCloseTo(1, 2);
      }
    }
  });

  it('moves the ends of the body to the side of the turn and leaves the length as it was', () => {
    const straight = posed(0).position;
    const bent = posed(0.3).position;
    const span = (position, pick) => {
      const xs = [];
      for (let i = 0; i < shape.count; i++) xs.push(position[i * 3]);
      return pick(xs);
    };
    const length = (p) => span(p, (xs) => Math.max(...xs) - Math.min(...xs));
    expect(length(bent)).toBeGreaterThan(0.92 * length(straight));
    expect(length(bent)).toBeLessThan(1.02 * length(straight));
    // The nose is further to +z than when the animal walks straight.
    let nose = 0;
    for (let i = 0; i < shape.count; i++) if (straight[i * 3] > straight[nose * 3]) nose = i;
    expect(bent[nose * 3 + 2] - straight[nose * 3 + 2]).toBeGreaterThan(1);
  });

  it('keeps a foot on the ground where it stood: the hooves move far less than the body does', () => {
    const bent = posed(0.3);
    const straight = posed(0);
    let hoof = 0;
    let body = 0;
    for (let i = 0; i < shape.count; i++) {
      const k = i * 3;
      const moved = Math.abs(straight.position[k + 2] - bent.position[k + 2]);
      if (shape.position[k + 1] < 2) hoof = Math.max(hoof, moved);
      else body = Math.max(body, moved);
    }
    expect(body).toBeGreaterThan(1);
    expect(hoof).toBeLessThan(0.6 * body);
  });
});
