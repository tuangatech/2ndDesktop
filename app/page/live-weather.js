// The page of the dialog "Use live weather" (v0.3 V8c). It draws what the main process says and asks through
// `window.desktop2LiveWeather` (app/main/preload-live-weather.cjs). Only textContent: no HTML from outside is parsed.

import { cityLine, SEARCH_AFTER_MS, timeThere } from './citySearch.js';

const api = window.desktop2LiveWeather;
const theme = new URLSearchParams(location.search).get('theme');
if (theme === 'dark' || theme === 'light') document.documentElement.dataset.theme = theme;

const byId = (id) => document.getElementById(id);
const input = byId('city');
const results = byId('results');
const line = byId('line');
let searchTimer = null;
let searchNumber = 0;
let never = false;

/** The yes waits while the box holds text, so it is not given for another town than the one the player is looking for. */
function updateAllow() {
  byId('allow').disabled = never || input.value.trim() !== '';
}

/** Forgets what was typed and found; an answer still on its way is not shown. */
function dropSearch() {
  clearTimeout(searchTimer);
  searchNumber += 1;
  input.value = '';
  line.textContent = '';
  results.replaceChildren();
  updateAllow();
}

function draw(state) {
  if (!state) return;
  const place = document.createElement('strong');
  place.textContent = state.place;
  byId('place').replaceChildren(
    state.zone ? 'Weather and time for ' : 'Weather for ',
    place,
    `${state.isDefault ? ' (the default)' : timeThere(state.zone, Date.now())}.`,
  );
  byId('searching').hidden = state.never;
  byId('never').hidden = !state.never;
  never = state.never;
  updateAllow();
  if (never) dropSearch();
}

function showResults(found) {
  results.replaceChildren(
    ...found.map(({ id, name }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'action';
      button.textContent = name;
      button.addEventListener('click', async () => {
        const state = await api.chooseCity(id);
        dropSearch();
        draw(state);
        byId('allow').focus();
      });
      return button;
    }),
  );
}

input.addEventListener('input', () => {
  updateAllow();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    const mine = ++searchNumber;
    const answer = await api.searchCity(input.value);
    if (mine !== searchNumber || !answer || answer.status === 'stale') return;
    line.textContent = cityLine(answer);
    showResults(answer.results);
    // The answer can land under the bottom of the window.
    (answer.results.length > 0 ? results : line).scrollIntoView({ block: 'nearest' });
  }, SEARCH_AFTER_MS);
});
byId('cancel').addEventListener('click', () => api.close());
byId('allow').addEventListener('click', async () => {
  byId('problem').textContent = (await api.allow()) ? '' : 'That could not be saved. Try again.';
});

api.onState(draw);
api.getState().then(draw);
