import { describe, expect, it } from 'vitest';
import {
  NETWORK_CHOICES,
  networkOf,
  networkView,
  shownWeather,
  weatherAllowed,
  weatherMenuItems,
  weatherState,
} from '../../app/main/weather/allowance.js';

// Whether the player has allowed live weather (v0.3, V8; DEC-88): the three choices of the network setting and the answer to
// "Use live weather". Pure.

describe('the network setting', () => {
  it('is Ask first when nothing (or something unknown) is saved', () => {
    expect(NETWORK_CHOICES).toEqual(['ask', 'allow', 'never']);
    for (const settings of [undefined, null, {}, { network: 'sometimes' }, { network: 7 }]) {
      expect(networkOf(settings)).toBe('ask');
    }
  });
});

describe('weatherAllowed', () => {
  it('asks first: nothing is sent until the player said yes, and a no stays a no', () => {
    expect(weatherAllowed({})).toBe(false);
    expect(weatherAllowed({ network: 'ask' })).toBe(false);
    expect(weatherAllowed({ consent: { weather: false } })).toBe(false);
    expect(weatherAllowed({ consent: { weather: true } })).toBe(true);
    expect(weatherAllowed({ network: 'ask', consent: { weather: true } })).toBe(true);
  });

  it('Allow lets the bundled scenes use the weather without a question', () => {
    expect(weatherAllowed({ network: 'allow' })).toBe(true);
    expect(weatherAllowed({ network: 'allow', consent: { weather: false } })).toBe(true);
  });

  it('Never sends nothing, whatever else is set, the stub of a test run included', () => {
    expect(weatherAllowed({ network: 'never' })).toBe(false);
    expect(weatherAllowed({ network: 'never', consent: { weather: true } })).toBe(false);
    expect(weatherAllowed({ network: 'never' }, { stub: true })).toBe(false);
  });

  it('counts a stub server of a development or test run as the consent, except against Never', () => {
    expect(weatherAllowed({}, { stub: true })).toBe(true);
    expect(weatherAllowed({ network: 'ask' }, { stub: true })).toBe(true);
    expect(weatherAllowed({ consent: { weather: 'yes' } })).toBe(false); // only a real true counts
  });
});

describe('weatherState', () => {
  it('names what the scene shows', () => {
    expect(weatherState({}, { live: false })).toBe('simulated');
    expect(weatherState({ consent: { weather: true } }, { live: false })).toBe('waiting');
    expect(weatherState({ consent: { weather: true } }, { live: true })).toBe('live');
    expect(weatherState({ network: 'never' }, { live: true })).toBe('never');
  });
});

describe('the section "Network and place"', () => {
  it('gives the three choices with their words, and the switch as the player set it', () => {
    const view = networkView({ consent: { weather: true } }, { live: true });
    expect(view.network).toBe('ask');
    expect(view.choices.map((c) => c.word)).toEqual(['ask', 'allow', 'never']);
    expect(view.choices.map((c) => c.label)).toEqual(['Ask first', 'Allow', 'Never']);
    expect(view).toMatchObject({ liveWeather: true, liveWeatherLocked: null, state: 'live' });
    expect(view.place).toBe('Atlanta, GA');
    expect(structuredClone(view)).toEqual(view);
  });

  it('names the saved city, and lets the city box search only when the weather is allowed', () => {
    const place = { name: 'Oslo, Norway', latitude: 59.9, longitude: 10.7 };
    expect(networkView({ place }, { live: false })).toMatchObject({
      place: 'Oslo, Norway',
      placeSaved: true,
      search: 'off',
    });
    expect(networkView({}, { live: false })).toMatchObject({ placeSaved: false, search: 'off' });
    expect(networkView({ consent: { weather: true } }, { live: false }).search).toBe('on');
    expect(networkView({ network: 'allow' }, { live: false }).search).toBe('on');
    expect(
      networkView({ network: 'never', consent: { weather: true } }, { live: false }).search,
    ).toBe('never');
  });

  it('says so when the selected scene does not show the weather, whatever the cache or the settings hold', () => {
    for (const settings of [{}, { consent: { weather: true } }, { network: 'never' }]) {
      expect(networkView(settings, { live: true, shows: false }).state).toBe('other');
    }
  });

  it('promises no question that nothing asks: the way in under Ask first is the switch (the dialog is V8b)', () => {
    const [ask] = networkView({}, { live: false }).choices;
    expect(ask.hint).toMatch(/Use live weather/);
    expect(ask.hint).not.toMatch(/asks once/);
  });

  it('locks the switch under Allow (on) and Never (off)', () => {
    expect(networkView({ network: 'allow' }, { live: false })).toMatchObject({
      liveWeather: true,
      liveWeatherLocked: 'allow',
    });
    expect(
      networkView({ network: 'never', consent: { weather: true } }, { live: false }),
    ).toMatchObject({ liveWeather: false, liveWeatherLocked: 'never', state: 'never' });
  });
});

describe('the tray lines for a scene that reads the weather', () => {
  it('offers "Use live weather..." while it is simulated, and calls back when chosen', () => {
    let asked = 0;
    const items = weatherMenuItems({ state: 'simulated' }, () => (asked += 1));
    expect(items.map((i) => i.label)).toEqual(['Use live weather...']);
    items[0].click();
    expect(asked).toBe(1);
  });

  it('says what is shown, in a line that is not a button, and not longer than a menu line', () => {
    const line = (place) => weatherMenuItems({ state: 'live', place });
    expect(line('Atlanta, GA')).toEqual([
      { label: 'Live weather for Atlanta, GA', enabled: false },
    ]);
    for (const state of ['waiting', 'never']) {
      const [item] = weatherMenuItems({ state, place: 'Atlanta, GA' });
      expect(item.enabled).toBe(false);
      expect(item.label.length).toBeLessThanOrEqual(60);
    }
    expect(line('x'.repeat(100))[0].label).toHaveLength(60);
  });
});

// M-29: the words say what the scene shows, not only whether a table exists (DEC-105, DEC-106).
describe('what the scene shows, in words', () => {
  const london = {
    consent: { weather: true },
    place: {
      name: 'London, England, United Kingdom',
      latitude: 51.5,
      longitude: -0.1,
      zone: 'Europe/London',
    },
  };
  const noon = Date.UTC(2026, 11, 4, 19, 0); // 19:00 in London, 14:00 in New York
  const now = { live: true, ms: noon, computerZone: 'America/New_York', locale: 'en-US' };
  // Newer ICU writes a narrow no-break space before PM.
  const plain = (text) => text.replace(/\s/g, ' ');
  const words = (settings, more = {}) => {
    const inputs = { ...now, ...more };
    const view = networkView(settings, inputs);
    const [item] = weatherMenuItems(shownWeather(settings, inputs));
    return { state: view.state, status: plain(view.status), tray: plain(item.label) };
  };

  it('names the city, its time and how far it is, while the live weather is shown', () => {
    expect(words(london)).toEqual({
      state: 'live',
      status:
        'The scene shows the live weather and the time in London (7:00 PM, 5 hours ahead of this computer).',
      tray: 'Live weather for London, 7:00 PM there',
    });
    const status = (computerZone) => words(london, { computerZone }).status;
    expect(status('Asia/Kolkata')).toContain('(7:00 PM, 5 hours 30 minutes behind this computer)');
    expect(status('Europe/Berlin')).toContain('(7:00 PM, 1 hour behind this computer)');
    expect(status('Asia/Kathmandu')).toContain('5 hours 45 minutes behind');
  });

  it('writes the time the way of the locale', () => {
    expect(words(london, { locale: 'de-DE' }).tray).toBe('Live weather for London, 19:00 there');
  });

  it('leaves the bracket out when both clocks show the same time', () => {
    expect(words(london, { computerZone: 'Europe/Lisbon' })).toEqual({
      state: 'live',
      status: 'The scene shows the live weather and the time in London.',
      tray: 'Live weather for London, England, United Kingdom',
    });
  });

  it('says nothing about the time for the default place or a city saved without a zone', () => {
    const { zone, ...place } = london.place;
    expect(zone).toBe('Europe/London');
    for (const settings of [{ consent: { weather: true } }, { ...london, place }]) {
      expect(words(settings).status).toBe('The scene shows live weather now.');
      expect(words(settings).tray).toMatch(/^Live weather for (Atlanta, GA|London, England)/);
    }
  });

  it('says Fast when the scene runs a calendar of its own, with or without an answer', () => {
    const calendar = { label: 'Seasons', value: 'Fast' };
    for (const live of [true, false]) {
      expect(words(london, { calendar, live })).toEqual({
        state: 'fast',
        status: 'Seasons is Fast in This scene, so it shows simulated weather.',
        tray: 'Simulated weather (Seasons is Fast)',
      });
    }
  });

  it('says what "Try it" pins, which comes before Fast', () => {
    expect(words(london, { preview: { kind: 'snow' } })).toEqual({
      state: 'trying',
      status: 'You are trying snow in This scene. Stop trying to see the live weather again.',
      tray: 'Trying snow',
    });
    const preview = { season: 'winter', kind: 'storm', temperatureC: -5 };
    expect(words(london, { preview }).tray).toBe('Trying winter, a storm, -5 °C');
    expect(words(london, { preview: { temperatureC: 0 } }).tray).toBe('Trying 0 °C');
    const calendar = { label: 'Seasons', value: 'Fast' };
    expect(words(london, { preview: { kind: 'fog' }, calendar }).status).toBe(
      'You are trying fog in This scene. Seasons is Fast too, so stopping shows simulated weather.',
    );
    expect(words(london, { preview: {} }).state).toBe('live');
  });

  it('keeps the words of Never and of no consent, whatever is tried', () => {
    const preview = { kind: 'snow' };
    expect(words({ ...london, network: 'never' }, { preview }).tray).toBe(
      'Simulated weather (the network is set to Never)',
    );
    expect(words({ place: london.place }, { preview })).toMatchObject({
      status: 'The scene shows simulated weather.',
      tray: 'Use live weather...',
    });
  });
});
