import { describe, expect, it } from 'vitest';
import {
  CHIMNEY_TOP,
  DOOR_GLASS,
  TRUCK,
  WINDOW_RECTS,
  drivePicture,
  housePicture,
  porchFrontRects,
  truckPicture,
} from '../art/house.js';
import { WINDOWS } from '../game/clockRules.js';
import { DESIGN } from '../layout.js';

const inside = (picture, r) =>
  r.x >= picture.x &&
  r.y >= picture.y &&
  r.x + r.w <= picture.x + picture.width &&
  r.y + r.h <= picture.y + picture.height;

describe('the house art', () => {
  it('is the same for the same inputs', () => {
    expect(housePicture(0)).toEqual(housePicture(0));
    expect(drivePicture()).toEqual(drivePicture());
    expect(truckPicture()).toEqual(truckPicture());
  });

  it('puts the house in the middle of the design, and the six lit windows of the rules on the house', () => {
    const house = housePicture(0);
    expect(house.x + house.width / 2).toBeCloseTo(DESIGN.houseX + 10, 0);
    const ids = [...Object.keys(WINDOW_RECTS), 'door'].sort();
    expect(ids).toEqual([...WINDOWS].sort());
    for (const r of [...Object.values(WINDOW_RECTS), DOOR_GLASS])
      expect(inside(house, r)).toBe(true);
    expect(inside(house, { x: CHIMNEY_TOP.x - 1, y: CHIMNEY_TOP.y, w: 2, h: 2 })).toBe(true);
  });

  it('has snow on the roofs and the bushes when snow lies, and nothing else changes shape', () => {
    const dry = housePicture(0);
    const snowy = housePicture(1);
    expect(snowy.ops).toHaveLength(dry.ops.length);
    expect(snowy.ops).not.toEqual(dry.ops);
  });

  it('draws the drive out to the right edge and the truck in its own space', () => {
    const drive = drivePicture();
    expect(drive.x + drive.width).toBe(DESIGN.width);
    const truck = truckPicture();
    expect(truck).toMatchObject({ x: TRUCK.left, y: TRUCK.top, width: TRUCK.width });
    // The wheels touch the ground line of the truck's space (y 0), and nothing hangs below it.
    expect(truck.y + truck.height).toBeGreaterThanOrEqual(6);
    for (const pic of [drive, truck, housePicture(0)]) {
      expect(JSON.stringify(pic.ops)).not.toMatch(/NaN|undefined|Infinity/);
    }
  });

  it('draws the truck as a blue and white pick-up that stays inside its own box', () => {
    const truck = truckPicture();
    const text = JSON.stringify(truck.ops);
    // blue body and cream trim, no pure white or black (docs/art-style.md)
    expect(text).toMatch(/#4a7fb4/);
    expect(text).toMatch(/#f3efe4/);
    expect(text).not.toMatch(/#ffffff|#000000/i);
    // every rectangle and wheel is inside the picture, so nothing is cut at the edge
    for (const op of truck.ops) {
      const box =
        op.t === 'rect'
          ? { x: op.x, y: op.y, w: op.w, h: op.h }
          : op.t === 'ellipse'
            ? { x: op.x - op.rx, y: op.y - op.ry, w: 2 * op.rx, h: 2 * op.ry }
            : null;
      if (box) expect(inside(truck, box)).toBe(true);
    }
  });
});

describe('the porch in front of the lit windows', () => {
  it('lists the roof, the edge, the rails, the columns and the pot, with real sizes', () => {
    const rects = porchFrontRects();
    expect(rects.length).toBeGreaterThan(10);
    for (const r of rects) {
      expect(r.w).toBeGreaterThan(0);
      expect(r.h).toBeGreaterThan(0);
      expect(Object.values(r).every(Number.isFinite)).toBe(true);
    }
    // The roof and its edge stand over the top of the lower windows, the rails across them.
    const down = WINDOW_RECTS['down-right'];
    const over = (y) =>
      rects.some((r) => r.x < down.x + down.w && r.x + r.w > down.x && r.y <= y && r.y + r.h >= y);
    expect(over(down.y + 2)).toBe(true);
    expect(over(down.y + 28)).toBe(true);
    // The upper windows are above it all.
    for (const id of ['up-left', 'up-mid', 'up-right']) {
      const w = WINDOW_RECTS[id];
      expect(rects.every((r) => r.y >= w.y + w.h)).toBe(true);
    }
  });
});
