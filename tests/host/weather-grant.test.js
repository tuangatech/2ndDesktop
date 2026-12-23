import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PLACE } from '../../app/main/weather/default-place.js';
import { hasPlaceGrant, hasWeatherGrant } from '../../app/main/weather/grant.js';
import { DEFAULT_PLACE as PAGE_PLACE } from '../../app/page/place.js';

// Who may have the live weather (v0.3, V7c): the manifest decides, never the scene's code.
describe('the weather grant', () => {
  it('needs the data kind weather@1 and a coarse place, both in the manifest', () => {
    const grant = { capabilities: { data: ['weather@1'], place: 'coarse', net: null } };
    expect(hasWeatherGrant(grant)).toBe(true);
    expect(hasWeatherGrant({ capabilities: { data: ['weather@1'], place: null } })).toBe(false);
    expect(hasWeatherGrant({ capabilities: { data: [], place: 'coarse' } })).toBe(false);
    expect(hasWeatherGrant({ capabilities: { data: ['weather@2'], place: 'coarse' } })).toBe(false);
    expect(hasWeatherGrant({ capabilities: { data: 'weather@1', place: 'coarse' } })).toBe(false);
    for (const nothing of [null, undefined, {}, { capabilities: null }, 5, 'weather@1'])
      expect(hasWeatherGrant(nothing)).toBe(false);
  });

  it('is held by the farm house and the lake, and not by the fish tank, the empty scene or the plain one', () => {
    const read = (id) =>
      JSON.parse(
        fs.readFileSync(new URL(`../../scenes/${id}/scene.json`, import.meta.url), 'utf8'),
      );
    expect(hasWeatherGrant(read('farmhouse'))).toBe(true);
    expect(hasWeatherGrant(read('lake'))).toBe(true);
    for (const id of ['fishtank', 'empty', 'plain']) expect(hasWeatherGrant(read(id))).toBe(false);
  });
});

describe('the default place of the main process', () => {
  it('is the page’s default place, until the place is saved in the settings (V8)', () => {
    expect(DEFAULT_PLACE).toEqual({
      name: PAGE_PLACE.name,
      latitude: PAGE_PLACE.latitude,
      longitude: PAGE_PLACE.longitude,
    });
  });
});

describe('the saved city', () => {
  it('is told only to a scene that declares a coarse place', () => {
    expect(hasPlaceGrant({ capabilities: { place: 'coarse' } })).toBe(true);
    for (const manifest of [null, {}, { capabilities: {} }, { capabilities: { place: 'exact' } }]) {
      expect(hasPlaceGrant(manifest)).toBe(false);
    }
  });
});
