import { describe, expect, it } from 'vitest';
import { toRgb } from '../../../shared/colour.js';
import { moonDisc, starField, sunDisc } from '../art/sky.js';
import { landscape } from '../art/landscape.js';
import { LAKE_SKY } from '../art/palette.js';
import { DEPTH, SKY_PATH, arcPoint, lightAt } from '../game/light.js';

const MIN = 60_000;
const DAY = 1440 * MIN;
const smooth = (t) => t * t * (3 - 2 * t);

/** The nightness of `host.time`: 1 outside 40 minutes either side of sunrise and sunset, a smooth ramp inside. */
function nightness(m, rise, set) {
  const ramp = (a, b, t) => smooth(Math.min(1, Math.max(0, (t - a) / (b - a))));
  if (m < rise - 40 || m > set + 40) return 1;
  if (m < rise + 30) return 1 - ramp(rise - 40, rise + 30, m);
  if (m < set - 30) return 0;
  return ramp(set - 30, set + 40, m);
}

/** A snapshot of a day with the sun up from 6:00 for `len` minutes, at a minute of that day. */
function snapshot(minute, { len = 840, cloud = 0, storminess = 0, polar = null } = {}) {
  const rise = 360;
  const set = rise + len;
  const sun = polar
    ? { sunrise: null, sunset: null, polar }
    : { sunrise: rise * MIN, sunset: set * MIN, polar: null };
  return {
    ms: minute * MIN,
    local: { minuteOfDay: minute },
    daylight: {
      ...sun,
      dayLengthMinutes: polar === 'day' ? 1440 : polar === 'night' ? 0 : len,
      nightness: polar === 'night' ? 1 : polar === 'day' ? 0 : nightness(minute, rise, set),
    },
    weather: { kind: 'clear', cloud, storminess, precipitation: 0, fog: 0 },
  };
}

const luma = (hex) => toRgb(hex).reduce((a, b) => a + b, 0) / 3;
const rangeAt = (x) => landscape().range.find(([px]) => px >= x)[1];

describe('the sun and the moon on their way', () => {
  it('rise from behind the far range on the left and set behind it on the right', () => {
    for (const peak of [SKY_PATH.sun, SKY_PATH.moon]) {
      for (const [arc, x] of [
        [0, SKY_PATH.x0],
        [1, SKY_PATH.x1],
      ]) {
        const p = arcPoint(arc, peak);
        expect(p.x).toBe(x);
        expect(p.y).toBeGreaterThan(rangeAt(x) + 40); // the disc and most of its glow are hidden
      }
    }
  });

  it('climb to the top in the middle and never above the sky', () => {
    const top = arcPoint(0.5, SKY_PATH.sun);
    expect(top.x).toBe((SKY_PATH.x0 + SKY_PATH.x1) / 2);
    expect(top.y).toBeGreaterThan(60);
    expect(top.y).toBeLessThan(arcPoint(0.2, SKY_PATH.sun).y);
  });

  it('give a high sun in summer and a low one in winter, and the moon the other way', () => {
    const summer = lightAt(snapshot(780, { len: 900 }));
    const winter = lightAt(snapshot(660, { len: 540 }));
    expect(summer.sun.y).toBeLessThan(winter.sun.y);
    const summerNight = lightAt(snapshot(60, { len: 900 }));
    const winterNight = lightAt(snapshot(60, { len: 540 }));
    expect(winterNight.moon.y).toBeLessThan(summerNight.moon.y);
  });

  it('cross the sky in a polar day and a polar night, low, by the wall clock', () => {
    const early = lightAt(snapshot(300, { polar: 'day' }));
    const late = lightAt(snapshot(1200, { polar: 'day' }));
    expect(early.sun.alpha).toBeGreaterThan(0.9);
    expect(late.sun.x).toBeGreaterThan(early.sun.x);
    expect(early.sun.y).toBeGreaterThan(arcPoint(0.5, SKY_PATH.sun).y); // lower than a normal noon
    const night = lightAt(snapshot(300, { polar: 'night' }));
    expect(night.moon.alpha).toBeGreaterThan(0.9);
    expect(night.sun.alpha).toBe(0);
    expect(lightAt(snapshot(1200, { polar: 'night' })).moon.x).toBeGreaterThan(night.moon.x);
  });
});

describe('the light of the day', () => {
  it('dims the sunset glow under cloud, and has none at noon or by night', () => {
    const clear = lightAt(snapshot(360 + 840));
    const grey = lightAt(snapshot(360 + 840, { cloud: 1 }));
    expect(clear.glow).toBeGreaterThan(0.3);
    expect(grey.glow).toBeCloseTo(clear.glow * 0.1, 6);
    expect(lightAt(snapshot(780)).glow).toBe(0);
    expect(lightAt(snapshot(0)).glow).toBe(0);
  });

  it('is the day palette at noon, with the sun up and no stars', () => {
    const noon = lightAt(snapshot(780));
    expect(noon.sky.top).toBe(LAKE_SKY.day[0]);
    expect(noon.sky.horizon).toBe(LAKE_SKY.day[1]);
    expect(noon.sun.alpha).toBe(1);
    expect(noon.moon.alpha).toBe(0);
    expect(noon.stars).toBe(0);
    expect(noon.grade).toBe('#ffffff');
  });

  it('is the night palette at midnight, with the moon and the stars', () => {
    const night = lightAt(snapshot(0));
    expect(night.sky.top).toBe(LAKE_SKY.night[0]);
    expect(night.sun.alpha).toBe(0);
    expect(night.moon.alpha).toBe(1);
    expect(night.stars).toBe(1);
    expect(luma(night.grade)).toBeLessThan(luma('#ffffff') * 0.6);
  });

  it('is warm and low around sunrise and sunset', () => {
    const dusk = lightAt(snapshot(360 + 840));
    expect(dusk.tod.golden).toBeGreaterThan(0.9);
    const [r, , b] = toRgb(dusk.grade);
    expect(r).toBeGreaterThan(b);
    expect(dusk.sun.scale).toBeGreaterThan(1.3);
  });

  it('hides the sun and the stars behind cloud and greys the sky', () => {
    const clear = lightAt(snapshot(780));
    const grey = lightAt(snapshot(780, { cloud: 1 }));
    expect(grey.sun.alpha).toBeLessThan(clear.sun.alpha * 0.2);
    expect(grey.sky.top).not.toBe(clear.sky.top);
    expect(lightAt(snapshot(0, { cloud: 1 })).stars).toBe(0);
    expect(luma(lightAt(snapshot(780, { cloud: 1, storminess: 1 })).grade)).toBeLessThan(
      luma(grey.grade),
    );
  });

  it('keeps the far land lighter than the near land at night, and the same by day', () => {
    const night = lightAt(snapshot(0)).tints;
    expect(luma(night.mountains)).toBeGreaterThan(luma(night.ridge));
    expect(luma(night.ridge)).toBeGreaterThan(luma(night.forest));
    expect(luma(night.forest)).toBeGreaterThan(luma(night.banks));
    const day = lightAt(snapshot(780)).tints;
    for (const name of Object.keys(DEPTH)) expect(day[name]).toBe(day.banks);
  });

  it('never jumps: nothing changes by much from one minute to the next, all day and night', () => {
    let before = lightAt(snapshot(0));
    for (let m = 1; m <= 1440; m++) {
      const now = lightAt(snapshot(m % 1440));
      for (const [a, b] of [
        [before.sky.top, now.sky.top],
        [before.sky.horizon, now.sky.horizon],
        [before.grade, now.grade],
        [before.tints.mountains, now.tints.mountains],
      ]) {
        const step = Math.max(...toRgb(a).map((v, i) => Math.abs(v - toRgb(b)[i])));
        expect(step).toBeLessThan(6); // the quickest change (dusk) is about 4 levels a minute
      }
      for (const body of ['sun', 'moon']) {
        expect(Math.abs(now[body].alpha - before[body].alpha)).toBeLessThan(0.06);
        if (before[body].alpha > 0 && now[body].alpha > 0)
          expect(Math.abs(now[body].x - before[body].x)).toBeLessThan(6);
      }
      expect(Math.abs(now.stars - before.stars)).toBeLessThan(0.05);
      before = now;
    }
  });

  it('has the sun and the moon up in turn: never both bright', () => {
    for (let m = 0; m < 1440; m += 5) {
      const light = lightAt(snapshot(m));
      expect(Math.min(light.sun.alpha, light.moon.alpha)).toBeLessThan(0.55);
    }
  });

  it('is a function of the snapshot alone', () => {
    expect(lightAt(snapshot(500))).toEqual(lightAt(snapshot(500)));
    expect(DAY).toBe(86_400_000);
  });
});

describe('the pictures of the sky', () => {
  it('has the same stars for the same seed, inside the unit square, thicker at the top', () => {
    const stars = starField();
    expect(starField()).toEqual(stars);
    expect(starField(78)).not.toEqual(stars);
    for (const s of stars) {
      expect(s.u).toBeGreaterThanOrEqual(0);
      expect(s.u).toBeLessThanOrEqual(1);
      expect(s.v).toBeGreaterThanOrEqual(0);
      expect(s.v).toBeLessThanOrEqual(1);
    }
    expect(stars.filter((s) => s.v < 0.5).length).toBeGreaterThan(stars.length * 0.6);
  });

  it('draws the discs around their own centre at a size a 4K screen can show', () => {
    for (const picture of [sunDisc(), moonDisc()]) {
      expect(picture.x).toBe(-picture.width / 2);
      expect(picture.pixelWidth).toBeGreaterThanOrEqual(picture.width);
    }
  });
});
