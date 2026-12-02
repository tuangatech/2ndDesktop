import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  cleanQuery,
  createCitySearch,
  parseSearch,
  searchUrl,
  SHOWN,
} from '../../app/main/weather/geocode.js';

// The city search (v0.3, V8b; docs/platform/02 section 11). The fixture is a recorded real answer for "Springfield"; no test
// reaches the provider.
const RECORDED = fs.readFileSync(
  new URL('./fixtures/open-meteo-geocoding-springfield.json', import.meta.url),
  'utf8',
);
const answer = (results) => JSON.stringify({ results });
const town = (over) => ({
  name: 'Oslo',
  latitude: 59.91273,
  longitude: 10.74609,
  feature_code: 'PPLC',
  admin1: 'Oslo',
  country: 'Norway',
  population: 580000,
  ...over,
});

describe('what is sent', () => {
  it('is the typed name, cleaned and encoded, to the search of the provider and nothing else', () => {
    expect(cleanQuery('  New\n  York\u0007 ')).toBe('New York');
    expect(cleanQuery(42)).toBe('');
    expect([...cleanQuery('x'.repeat(500))]).toHaveLength(60);
    expect(searchUrl('São Paulo&count=99')).toBe(
      'https://geocoding-api.open-meteo.com/v1/search?name=S%C3%A3o%20Paulo%26count%3D99&count=10&language=en',
    );
  });
});

describe('what is kept of an answer', () => {
  it('shows five towns of the recorded answer, equal names by population, rounded to 0.1 degree', () => {
    const found = parseSearch(RECORDED);
    expect(found).toHaveLength(SHOWN);
    expect(found[0].name).toBe('Springfield, Missouri, United States');
    const populations = JSON.parse(RECORDED)
      .results.filter((r) => r.name === 'Springfield' && r.feature_code.startsWith('PPL'))
      .map((r) => r.population ?? 0)
      .sort((a, b) => b - a);
    const shown = found.map(
      (f) =>
        JSON.parse(RECORDED).results.find(
          (r) =>
            Math.round(r.latitude * 10) / 10 === f.latitude &&
            Math.round(r.longitude * 10) / 10 === f.longitude,
        ).population ?? 0,
    );
    expect(shown).toEqual(populations.slice(0, SHOWN));
    for (const { latitude, longitude } of found) {
      expect(latitude).toBe(Math.round(latitude * 10) / 10);
      expect(longitude).toBe(Math.round(longitude * 10) / 10);
    }
  });

  it('leaves out what is no town, or has no usable coordinates, and does not repeat a name part', () => {
    const found = parseSearch(
      answer([
        town({ name: 'Oslo Airport', feature_code: 'AIRP' }),
        town({ name: 'Norway', feature_code: 'PCLI' }),
        town({ latitude: 'north' }),
        town({ longitude: 400 }),
        town({}),
      ]),
    );
    expect(found).toEqual([{ id: 0, name: 'Oslo, Norway', latitude: 59.9, longitude: 10.7 }]);
  });

  it('is empty when nothing is found, and refuses what is not the provider’s answer', () => {
    expect(parseSearch('{"generationtime_ms":0.5}')).toEqual([]);
    for (const bad of ['', '[', 'null', '{"results":7}', '{"error":true,"reason":"x"}']) {
      expect(() => parseSearch(bad), bad).toThrow();
    }
  });
});

describe('the search', () => {
  const ok = () => new Response(answer([town({})]));

  it('sends nothing when the player has not allowed it, or typed fewer than three letters', async () => {
    const fetch = vi.fn(async () => ok());
    let allowed = false;
    const search = createCitySearch({ fetch, allowed: () => allowed });
    expect(await search.search('Oslo')).toEqual({ status: 'off', results: [] });
    allowed = true;
    expect(await search.search(' Os ')).toEqual({ status: 'short', results: [] });
    expect(fetch).not.toHaveBeenCalled();
    expect((await search.search('Osl')).results).toEqual([{ id: 0, name: 'Oslo, Norway' }]);
  });

  it('gives a place only for a result of the last search', async () => {
    const search = createCitySearch({ fetch: async () => ok(), allowed: () => true });
    expect(search.pick(0)).toBeNull();
    await search.search('Oslo');
    expect(search.pick(0)).toEqual({ name: 'Oslo, Norway', latitude: 59.9, longitude: 10.7 });
    expect(search.pick(1)).toBeNull();
    expect(search.pick('0')).toBeNull();
    search.forget();
    expect(search.pick(0)).toBeNull();
  });

  it('keeps the results on show until a newer answer, and never uses a number twice', async () => {
    let release;
    const replies = [
      async () => ok(),
      () => new Promise((resolve) => (release = () => resolve(ok()))),
    ];
    const search = createCitySearch({ fetch: () => replies.shift()(), allowed: () => true });
    await search.search('Oslo');
    const running = search.search('Oslo ');
    expect(search.pick(0)?.name).toBe('Oslo, Norway'); // still on show
    release();
    expect((await running).results).toEqual([{ id: 1, name: 'Oslo, Norway' }]);
    expect(search.pick(0)).toBeNull();
    await search.search('Os'); // too short: the page shows nothing, so nothing can be chosen
    expect(search.pick(1)).toBeNull();
  });

  it('gives up the search before when a newer one starts', async () => {
    const signals = [];
    const release = [];
    const search = createCitySearch({
      fetch: (_url, { signal }) => {
        signals.push(signal);
        return new Promise((resolve) => release.push(() => resolve(ok())));
      },
      allowed: () => true,
    });
    const first = search.search('Osl');
    const second = search.search('Oslo');
    expect(signals[0].aborted).toBe(true);
    release[0]();
    release[1]();
    expect(await first).toEqual({ status: 'stale', results: [] });
    expect((await second).status).toBe('ok');
  });

  it('keeps nothing of an answer that comes after "Never" or after the yes was taken back', async () => {
    let allowed = true;
    const search = createCitySearch({
      fetch: async () => {
        allowed = false;
        return ok();
      },
      allowed: () => allowed,
    });
    expect((await search.search('Oslo')).status).toBe('off');
    expect(search.pick(0)).toBeNull();
  });

  it('says it failed, and logs neither what was typed nor what came back', async () => {
    const lines = [];
    for (const reply of [
      async () => new Response('', { status: 500 }),
      async () => new Response('<html>Oslo</html>'),
      async () => new Response('x'.repeat(100_000)),
      async () => {
        throw new TypeError('net::ERR_FAILED https://example/?name=Oslo');
      },
    ]) {
      const search = createCitySearch({
        fetch: reply,
        allowed: () => true,
        log: (line) => lines.push(line),
      });
      expect(await search.search('Oslo')).toEqual({ status: 'failed', results: [] });
    }
    expect(lines).toHaveLength(4);
    expect(lines.join(' ')).not.toMatch(/Oslo|http/i);
  });
});
