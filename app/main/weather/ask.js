// The dialog behind the tray item "Use live weather..." (v0.3, V8c; docs/platform/02 section 11, DEC-103): the city and the
// yes in one window. The typed letters are sent to the search as soon as the player types, before the yes (the dialog says so
// above the box); under Never nothing is sent. Nothing is saved until "Use live weather" is pressed. Plain Node: the fetch and
// the two writes are given by the caller.

import { networkOf } from './allowance.js';
import { placeOf } from './default-place.js';
import { createCitySearch } from './geocode.js';

/**
 * @param {object} options
 * @param {(url: string, init: object) => Promise<Response>} options.fetch  the fetch of the weather session
 * @param {() => {network?: string, place?: object}} options.settings  the saved settings now
 * @param {(place: {name: string, latitude: number, longitude: number}) => boolean} options.choosePlace  saves the place
 * @param {() => boolean} options.allowWeather  saves the yes
 * @param {(line: string) => void} [options.log]
 */
export function createAskDialog({ fetch, settings, choosePlace, allowWeather, log = () => {} }) {
  const maySend = () => networkOf(settings()) !== 'never';
  const search = createCitySearch({ fetch, allowed: maySend, log });
  // The town picked in the dialog, as the main process found it: a later search does not take it away.
  let chosen = null;

  const view = () => {
    const place = chosen ?? placeOf(settings());
    return {
      never: !maySend(),
      place: place.name,
      isDefault: !chosen && !settings().place,
      ...(place.zone && { zone: place.zone }),
    };
  };

  return {
    view,
    search: (typed) => search.search(typed),
    /** A town of the last search, by its number; an unknown number changes nothing. */
    choose(id) {
      chosen = search.pick(id) ?? chosen;
      return view();
    },
    /**
     * "Use live weather": the place first, then the yes, so the yes is never saved for another place than the one shown.
     * @returns {boolean} true when both are saved
     */
    allow() {
      if (!maySend()) return false;
      if (chosen && !choosePlace(chosen)) return false;
      return allowWeather();
    },
    /** The network setting may have changed: a search on its way is given up under Never. */
    changed() {
      if (!maySend()) search.forget();
    },
    /** The window was closed: nothing is kept. */
    close() {
      search.forget();
      chosen = null;
    },
  };
}
