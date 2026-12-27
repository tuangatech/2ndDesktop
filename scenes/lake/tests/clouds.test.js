import { describe, expect, it } from 'vitest';
import { cloudPicture } from '../art/weather.js';
import { horizonGlow, starField } from '../art/sky.js';
import { CLOUD_KINDS, cloudsAt, hazeTint } from '../game/life.js';

const WEATHER = { cloud: 1, wind: 0.2, precipitation: 0, storminess: 0 };
const numbersOf = (ops) =>
  JSON.stringify(ops)
    .match(/-?\d+\.?\d*(?:e-?\d+)?/g)
    .map(Number);

describe('the clouds of the lake', () => {
  it('come in six kinds, each a picture centred on itself with finite shapes', () => {
    expect(CLOUD_KINDS).toBe(6);
    const sizes = new Set();
    for (let kind = 0; kind < CLOUD_KINDS; kind++) {
      const p = cloudPicture(kind);
      expect(p.ops.length).toBeGreaterThan(2);
      expect(numbersOf(p.ops).every(Number.isFinite)).toBe(true);
      expect(p.x + p.width / 2).toBeCloseTo(0, 6); // centred, so a sprite put at a point sits on it
      expect(p.y + p.height / 2).toBeCloseTo(0, 6);
      expect(cloudPicture(kind)).toEqual(cloudPicture(kind)); // the same every time
      sizes.add(`${Math.round(p.width)}x${Math.round(p.height)}`);
    }
    expect(sizes.size).toBeGreaterThanOrEqual(5); // a cumulus, a puff, a stratus, a cirrus differ in shape
  });

  it('keep every lobe inside the picture, so no cloud is cut off', () => {
    for (const kind of [0, 1, 2, 5]) {
      const p = cloudPicture(kind);
      for (const op of p.ops.filter((o) => o.t === 'ellipse')) {
        expect(op.x - op.rx).toBeGreaterThanOrEqual(p.x - 1);
        expect(op.x + op.rx).toBeLessThanOrEqual(p.x + p.width + 1);
        expect(op.y - op.ry).toBeGreaterThanOrEqual(p.y - 1);
        expect(op.y + op.ry).toBeLessThanOrEqual(p.y + p.height + 1);
      }
    }
  });

  it('are placed by kind: the first to come is a high wisp, a stratus lies low, all nine are kinds that exist', () => {
    const all = cloudsAt(WEATHER, 100, 1920);
    expect(all).toHaveLength(9);
    for (const c of all) expect(c.kind).toBeLessThan(CLOUD_KINDS);
    expect(all[0].kind).toBe(4); // cirrus
    expect(all[0].y).toBeLessThan(155);
    for (const c of all.filter((x) => x.kind === 3)) expect(c.y).toBeGreaterThanOrEqual(250);
    expect(new Set(all.map((c) => c.kind)).size).toBe(CLOUD_KINDS); // an overcast sky has all six
  });
});

describe('the sky at sunset', () => {
  it('has a glow of three warm layers, wider than the screen', () => {
    const g = horizonGlow();
    expect(g.width).toBeGreaterThan(2000);
    expect(g.ops.filter((o) => o.t === 'glow')).toHaveLength(3);
    expect(g.x + g.width / 2).toBeCloseTo(0, 6);
  });

  it('lights a cloud pink at the golden hour and not by night', () => {
    const day = hazeTint({ night: 0, golden: 0 }, WEATHER);
    const dusk = hazeTint({ night: 0, golden: 1 }, WEATHER);
    const blue = (hex) => parseInt(hex.slice(5, 7), 16);
    expect(blue(dusk)).toBeLessThan(blue(day));
    expect(hazeTint({ night: 1, golden: 1 }, WEATHER)).toBe(
      hazeTint({ night: 1, golden: 0 }, WEATHER),
    );
  });

  it('gives the stars a tint: most white, some cool, a few warm', () => {
    const stars = starField();
    const count = (c) => stars.filter((s) => s.c === c).length;
    expect(count(0) + count(1) + count(2)).toBe(stars.length);
    expect(count(0)).toBeGreaterThan(count(1));
    expect(count(1)).toBeGreaterThan(count(2));
    expect(count(2)).toBeGreaterThan(0);
  });
});
