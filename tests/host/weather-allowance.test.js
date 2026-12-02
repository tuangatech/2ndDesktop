import { describe, expect, it } from 'vitest';
import {
  NETWORK_CHOICES,
  networkOf,
  networkView,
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
    const items = weatherMenuItems('simulated', 'Atlanta, GA', () => (asked += 1));
    expect(items.map((i) => i.label)).toEqual(['Use live weather...']);
    items[0].click();
    expect(asked).toBe(1);
  });

  it('says what is shown, in a line that is not a button, and not longer than a menu line', () => {
    expect(weatherMenuItems('live', 'Atlanta, GA')).toEqual([
      { label: 'Live weather for Atlanta, GA', enabled: false },
    ]);
    for (const state of ['waiting', 'never']) {
      const [item] = weatherMenuItems(state, 'Atlanta, GA');
      expect(item.enabled).toBe(false);
      expect(item.label.length).toBeLessThanOrEqual(60);
    }
    expect(weatherMenuItems('live', 'x'.repeat(100))[0].label).toHaveLength(60);
  });
});
