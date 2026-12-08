import { describe, expect, it } from 'vitest';
import { HERD } from '../game/animals.js';
import {
  animalParts,
  animalPicture,
  coatKey,
  hayPicture,
  legKey,
  legPieces,
} from '../art/animals.js';
import { HORSE_LIFT, RIGS, legLength } from '../game/gait.js';

describe('the animal art', () => {
  it('has a picture for every animal of the herd, and five coats for the seven animals', () => {
    const coats = new Set(HERD.map(coatKey));
    expect(coats.size).toBe(5);
    for (const spec of HERD) {
      const picture = animalPicture(spec.kind, spec.coat);
      expect(picture.ops.length).toBeGreaterThanOrEqual({ horse: 1, cow: 3, sheep: 8 }[spec.kind]); // a horse's body is one oval: its head, legs and tail are other pictures
      expect(JSON.stringify(picture.ops)).not.toMatch(/NaN|undefined|Infinity/);
    }
  });

  it('carries no grass: the tufts at the feet belong to the field, so they do not move with the animal', () => {
    for (const [kind, coat] of [
      ['horse', 'brown'],
      ['cow', 'brown-white'],
      ['sheep', 'white'],
    ]) {
      const ops = animalPicture(kind, coat).ops;
      const green = ops.filter((op) => /^#(79974c|6a8d44|8da85a)$/i.test(op.fill ?? ''));
      expect(green).toEqual([]);
    }
  });

  it('draws each animal on the ground in its own space: hooves at y 0, the nose to the right', () => {
    for (const kind of ['horse', 'cow', 'sheep']) {
      const coat = { horse: 'brown', cow: 'brown-white', sheep: 'white' }[kind];
      const picture = animalPicture(kind, coat);
      expect(picture.y + picture.height).toBeGreaterThanOrEqual(6); // a little room under the hooves
      expect(picture.x).toBeLessThan(0);
      expect(picture.x + picture.width).toBeGreaterThan(40);
      expect(picture.pixelWidth).toBe(Math.round(picture.width * 1.5));
    }
  });

  it('gives the two horses and the two cows different coats, and a cow patches inside its body', () => {
    expect(animalPicture('horse', 'brown')).not.toEqual(animalPicture('horse', 'beige'));
    const brown = animalPicture('cow', 'brown-white');
    const tan = animalPicture('cow', 'tan-white');
    expect(brown).not.toEqual(tan);
    expect(brown.ops.some((op) => op.t === 'clip')).toBe(true);
  });

  it('draws each leg as two pieces, apart from the body, with the size the rig says', () => {
    expect(new Set(HERD.map(legKey)).size).toBe(4); // a horse's legs follow its coat; cows and sheep share theirs
    for (const [kind, coat] of [
      ['horse', 'brown'],
      ['horse', 'beige'],
      ['cow', 'brown-white'],
      ['sheep', 'white'],
    ]) {
      const rig = RIGS[kind];
      const legs = legPieces(kind, coat);
      for (const side of ['far', 'near']) {
        const { thigh, shin } = legs[side];
        // the upper piece hangs from the hip, the lower one from the knee, each down its own length
        expect(thigh.y).toBeLessThan(0);
        expect(thigh.y + thigh.height).toBeGreaterThan(rig.thigh);
        expect(shin.y).toBeLessThan(0);
        expect(shin.y + shin.height).toBeGreaterThan(rig.shin);
        for (const piece of [thigh, shin]) {
          expect(piece.ops.length).toBeGreaterThan(1);
          expect(JSON.stringify(piece.ops)).not.toMatch(/NaN|undefined|Infinity/);
        }
      }
      // hooves on the lower piece of the horses' and cows' near legs
      const hooves = (piece) => piece.ops.filter((op) => op.t === 'rect').length;
      expect(hooves(legs.near.shin)).toBe(kind === 'sheep' ? 1 : 2);
      expect(hooves(legs.far.shin)).toBe(1);
    }
    // the body picture has no leg rectangles left in it
    const bodyOps = animalPicture('cow', 'brown-white').ops.filter((op) => op.t === 'rect');
    expect(bodyOps).toHaveLength(0);
  });

  it('draws the head, the ear and the tail apart from the body, each with the joint it turns about', () => {
    for (const spec of HERD) {
      const parts = animalParts(spec.kind, spec.coat);
      for (const name of ['body', 'head', 'ear']) {
        expect(parts[name].ops.length).toBeGreaterThan(0);
        expect(JSON.stringify(parts[name].ops)).not.toMatch(/NaN|undefined|Infinity/);
      }
      // a sheep's tail is under its wool; the others have one
      expect(parts.tail === null).toBe(spec.kind === 'sheep');
      expect(parts.joints.tail === null).toBe(spec.kind === 'sheep');
      // each joint lies inside the picture of its part, or near its edge (the neck's base is in the body)
      const inside = (picture, [x, y], slack) =>
        x >= picture.x - slack &&
        x <= picture.x + picture.width + slack &&
        y >= picture.y - slack &&
        y <= picture.y + picture.height + slack;
      expect(inside(parts.head, parts.joints.head, 20)).toBe(true);
      expect(inside(parts.ear, parts.joints.ear, 8)).toBe(true);
      if (parts.tail) expect(inside(parts.tail, parts.joints.tail, 10)).toBe(true);
      expect(parts.head.ops.some((op) => op.t === 'clip')).toBe(false); // the patches stay on the body
    }
  });

  it('is the same every time, and the hay is a few heaps with straw', () => {
    expect(animalPicture('sheep', 'white')).toEqual(animalPicture('sheep', 'white'));
    const hay = hayPicture();
    expect(hay).toEqual(hayPicture());
    expect(hay.ops.filter((op) => op.t === 'ellipse')).toHaveLength(3);
    expect(hay.ops.filter((op) => op.t === 'path').length).toBeGreaterThan(10);
  });

  it('has a horse with long legs (the hips 12 units higher than in the first drawing) whose body sits on them', () => {
    expect(HORSE_LIFT).toBe(12);
    expect(RIGS.horse.hipRest).toBe(38 + HORSE_LIFT);
    expect(legLength(RIGS.horse)).toBeGreaterThan(50);
    // The hips are inside the body picture, so no gap shows between the body and the legs.
    const [body] = animalParts('horse', 'brown').body.ops;
    expect(-RIGS.horse.hipRest).toBeGreaterThan(body.y - body.ry);
    expect(-RIGS.horse.hipRest).toBeLessThan(body.y + body.ry);
    // The head, the ear and the tail turn about points of the same lifted body.
    const { joints } = animalParts('horse', 'brown');
    expect(joints.head[1]).toBe(-62 - HORSE_LIFT);
    expect(joints.ear[1]).toBe(-103 - HORSE_LIFT);
    expect(joints.tail[1]).toBe(-58 - HORSE_LIFT);
  });
});
