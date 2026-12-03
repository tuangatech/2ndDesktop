import { describe, expect, it, vi } from 'vitest';
import { createAskDialog } from '../../app/main/weather/ask.js';

// The dialog "Use live weather" (v0.3, V8c; DEC-103): what it sends and what it saves. The fetch is a fake: no test reaches the
// provider.
const town = (name, latitude, longitude) => ({
  name,
  latitude,
  longitude,
  feature_code: 'PPL',
  country: 'Testland',
});
const answer = (...towns) => new Response(JSON.stringify({ results: towns }));

function make({ settings = {}, saves = true, fetch } = {}) {
  const writes = [];
  const state = { settings };
  const deps = {
    fetch: fetch ?? vi.fn(async () => answer(town('Oslo', 59.91, 10.75))),
    settings: () => state.settings,
    choosePlace: vi.fn((place) => {
      writes.push(['place', place.name]);
      return saves;
    }),
    allowWeather: vi.fn(() => {
      writes.push(['yes']);
      return true;
    }),
  };
  return { dialog: createAskDialog(deps), deps, writes, state };
}

describe('the dialog "Use live weather"', () => {
  it('shows the saved place, or the default one', () => {
    expect(make().dialog.view()).toEqual({ never: false, place: 'Atlanta, GA', isDefault: true });
    const saved = { place: { name: 'Hanoi, Vietnam', latitude: 21, longitude: 105.8 } };
    expect(make({ settings: saved }).dialog.view()).toEqual({
      never: false,
      place: 'Hanoi, Vietnam',
      isDefault: false,
    });
  });

  it('searches before the yes under Ask first, and saves nothing until the button', async () => {
    const { dialog, deps, writes } = make();
    const found = await dialog.search('Oslo');
    expect(found.status).toBe('ok');
    expect(deps.fetch).toHaveBeenCalledTimes(1);
    dialog.choose(found.results[0].id);
    expect(dialog.view()).toEqual({ never: false, place: 'Oslo, Testland', isDefault: false });
    expect(writes).toEqual([]);
  });

  it('saves the place first, then the yes', async () => {
    const { dialog, writes } = make();
    dialog.choose((await dialog.search('Oslo')).results[0].id);
    expect(dialog.allow()).toBe(true);
    expect(writes).toEqual([['place', 'Oslo, Testland'], ['yes']]);
  });

  it('saves only the yes when no town was picked', () => {
    const { dialog, writes } = make();
    expect(dialog.allow()).toBe(true);
    expect(writes).toEqual([['yes']]);
  });

  it('saves no yes when the place cannot be saved: the yes would be for the old place', async () => {
    const { dialog, deps } = make({ saves: false });
    dialog.choose((await dialog.search('Oslo')).results[0].id);
    expect(dialog.allow()).toBe(false);
    expect(deps.allowWeather).not.toHaveBeenCalled();
  });

  it('keeps the picked town through a later search, and through a number it does not know', async () => {
    const answers = [answer(town('Oslo', 59.91, 10.75)), answer(town('Bergen', 60.39, 5.32))];
    const { dialog, writes } = make({ fetch: vi.fn(async () => answers.shift()) });
    const first = await dialog.search('Oslo');
    dialog.choose(first.results[0].id);
    await dialog.search('Bergen');
    dialog.choose(first.results[0].id); // no longer on offer
    dialog.choose(999);
    dialog.allow();
    expect(writes).toEqual([['place', 'Oslo, Testland'], ['yes']]);
  });

  it('forgets the picked town when the window is closed', async () => {
    const { dialog, writes } = make();
    dialog.choose((await dialog.search('Oslo')).results[0].id);
    dialog.close();
    expect(dialog.view().place).toBe('Atlanta, GA');
    dialog.allow();
    expect(writes).toEqual([['yes']]);
  });

  it('sends nothing and saves nothing under Never', async () => {
    const { dialog, deps, writes } = make({ settings: { network: 'never' } });
    expect(dialog.view().never).toBe(true);
    expect(await dialog.search('Oslo')).toEqual({ status: 'off', results: [] });
    expect(dialog.allow()).toBe(false);
    expect(deps.fetch).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });

  it('gives up a search on its way when the setting becomes Never', async () => {
    let signal;
    const { dialog, state } = make({
      fetch: vi.fn(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            signal = init.signal;
            signal.addEventListener('abort', () => reject(new Error('aborted')));
          }),
      ),
    });
    const running = dialog.search('Oslo');
    state.settings = { network: 'never' };
    dialog.changed();
    expect(signal.aborted).toBe(true);
    expect((await running).results).toEqual([]);
  });
});
