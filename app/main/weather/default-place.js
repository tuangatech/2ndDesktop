// The place the weather is for until the player types a city (v0.3, V8; DEC-60): the same numbers and name as `app/page/place.js`
// (a test holds them equal; the installed app does not ship the page's source, so the main process keeps its own copy until the
// place is saved in the settings and the page is told it).
export const DEFAULT_PLACE = Object.freeze({
  name: 'Atlanta, GA',
  latitude: 33.7,
  longitude: -84.4,
});
