// The "Time and weather" section of the Settings page (DEC-108): real time or a simulated world, "Use live weather" and the
// city box. It moved out of settings.js whole, with nothing changed (B-61); the helpers and the state of the page are given by
// `connectWeather`, since they belong to the page.

import { cityLine, SEARCH_AFTER_MS } from './citySearch.js';

let api;
let el;
let group;
let panel;
let choiceGroup;
let switchBox;
let toggle;
let render;
let getState;
let setState;
let getSection;

/**
 * @param {object} page  what the page of Settings gives: its bridge, its drawing helpers, a new drawing, its state (read and
 *   replaced) and the section that is open
 */
export function connectWeather(page) {
  ({
    api,
    el,
    group,
    panel,
    choiceGroup,
    switchBox,
    toggle,
    render,
    getState,
    setState,
    getSection,
  } = page);
}

// The city box: what is typed (and whether anything was), what was found, and the guess of the main process (from the IP address).
const city = {
  query: '',
  results: [],
  resultsFor: '',
  line: '',
  touched: false,
  editing: false, // the pencil was clicked: the box holds the chosen city, selected, to be typed over
  guess: '',
  guessAsked: false,
};
let searchTimer = null;
let searchNumber = 0;

// ---- Time and weather (docs/platform/01 section 10.2 and 11.1, DEC-108) --------------------------------------------------
// Real time or simulated. Real time: the switch "Use live weather" and the city; what the weather provider gets is said
// next to the switch. Simulated: the season and, for a held season, the weather; nothing is sent.
const WORLD_MODES = [
  { value: 'real', label: 'Real time', hint: 'Today’s date and a real clock.' },
  { value: 'simulated', label: 'Simulated', hint: 'Made up on this computer. Nothing is sent.' },
];

async function changeWorld(key, value) {
  setState(await api.set(key, value));
  render();
}

function timeAndWeather() {
  const { world, network: view } = getState();
  if (!world || !view) return [panel(el('p', { text: 'Not available.' }))];
  const modes = el('div', { class: 'choice-list inline' });
  for (const { value, label } of WORLD_MODES) {
    const radio = el('input', { type: 'radio', name: 'worldMode', checked: world.mode === value });
    radio.dataset.key = `world-mode-${value}`;
    radio.addEventListener('change', () => changeWorld('worldMode', value));
    modes.append(el('label', { class: 'row' }, radio, el('span', { text: label })));
  }
  const { hint } = WORLD_MODES.find(({ value }) => value === world.mode);
  const show = choiceGroup('Show', [modes, el('p', { class: 'muted', text: hint })]);
  if (world.mode === 'real') return [show, ...realRows(view)];
  dropSearch(); // the main process has forgotten what it found
  return [show, ...simulatedRows(world)];
}

function worldList(key, label, choices, chosen) {
  const select = el('select', {});
  select.dataset.key = key;
  for (const { value, label: text } of choices) {
    select.append(el('option', { value, text, selected: value === chosen }));
  }
  const apiKey = key === 'world-season' ? 'worldSeason' : 'worldWeather';
  select.addEventListener('change', () => changeWorld(apiKey, select.value));
  return el('label', { class: 'field' }, el('span', { text: label }), select);
}

function simulatedRows(world) {
  const rows = [worldList('world-season', 'Season', world.seasons, world.season)];
  if (world.weathers.length > 0) {
    rows.push(worldList('world-weather', 'Weather', world.weathers, world.weather));
  }
  if (!world.shows) {
    rows.push(
      el('p', {
        class: 'status',
        role: 'status',
        text: 'The scene selected now does not show the season or the weather.',
      }),
    );
  }
  return [panel(...rows)];
}

function realRows(view) {
  const input = switchBox(view.liveWeather);
  input.dataset.key = 'liveWeather';
  const note = el('p', { class: 'status', role: 'status', text: '' });
  input.addEventListener('change', async () => {
    // A yes needs a city: the one the player chose, or the guess that is still in the box (the main process keeps it).
    if (input.checked && !view.placeSaved && !(city.guess && !city.touched)) {
      input.checked = false;
      note.textContent = 'Choose your city first: type its name above and click it in the list.';
      return;
    }
    setState(await api.set('liveWeather', input.checked));
    render();
  });
  const live = el(
    'label',
    { class: 'row' },
    input,
    el(
      'span',
      {},
      'Use live weather',
      el('span', {
        class: 'muted hint',
        text: 'Open-Meteo gets your city and your IP address.',
      }),
    ),
  );
  const status = el('p', { class: 'status', role: 'status', text: view.status });
  const groups = [group('City', ...placeRows(view)), group('Live weather', [live, status, note])];
  // The label of the city, its time and its weather: for a scene that is told the city, once a city is chosen (DEC-161).
  if (getState().placeLabelShows && view.placeSaved) {
    groups.push(
      group(
        'Label',
        toggle('placeLabelAlways', 'Keep the city, time and weather on the desktop', {
          hint: 'A small line at the bottom left. Without it, the line shows for a minute after you choose a city or turn on live weather.',
        }),
      ),
    );
  }
  return groups;
}

// The city: a search of three letters or more, 300 ms after the typing stops. Only the results and the line under the box are
// drawn again while typing, so the box keeps its text and the keyboard. With no city chosen the box starts with the guess of
// the main process (the IP address); it is kept by the switch, or replaced by typing.
function placeRows(view) {
  askGuess(view);
  // A chosen city is shown in the box, which is locked; the pencil unlocks it with the name selected.
  const shown = view.placeSaved && !city.editing;
  if (shown) return [chosenCity(view)];
  const guessed = !view.placeSaved && Boolean(city.guess) && !city.touched;
  const input = el('input', {
    type: 'search',
    maxLength: 60,
    value: city.touched ? city.query : guessed ? city.guess : city.editing ? view.place : '',
  });
  input.dataset.key = 'city';
  input.dataset.typing = 'true';
  input.setAttribute('aria-label', 'City');
  input.placeholder = 'City';
  const found = el('div', { class: 'city-results' });
  const line = el('p', { class: 'muted', role: 'status' });
  const draw = () => {
    line.textContent = city.line;
    // A new answer can land while a town of the old list has the focus (Down pressed within the pause after a letter): the
    // focus stays at the same place in the new list, or goes back to the box when the list is empty.
    const at = [...found.children].indexOf(document.activeElement);
    found.replaceChildren(
      ...city.results.map(({ id, name }) => {
        const button = el('button', { class: 'action', type: 'button', text: name });
        button.dataset.key = `city-result-${id}`;
        button.addEventListener('click', () => changePlace(() => api.chooseCity(id)));
        return button;
      }),
    );
    if (at >= 0) {
      const kept = /** @type {HTMLElement | undefined} */ (
        found.children[Math.min(at, found.children.length - 1)]
      );
      (kept ?? input).focus();
    }
  };
  input.addEventListener('input', () => {
    city.query = input.value;
    city.touched = true;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      const mine = ++searchNumber;
      const sent = city.query;
      const answer = await api.searchCity(sent);
      if (mine !== searchNumber || !answer || answer.status === 'stale') return;
      city.results = answer.results;
      city.resultsFor = sent;
      city.line = cityLine(answer);
      draw();
      // The answer can land under the bottom of the window.
      (city.results.length > 0 ? found : line).scrollIntoView({ block: 'nearest' });
    }, SEARCH_AFTER_MS);
  });
  // Arrow keys: Down in the box goes to the first town, Down and Up move along the list, Up from the first goes back to the box.
  // Enter and Space on a town choose it (it is a button). The towns are drawn again when a new search answers (`draw` keeps
  // the focus where it was).
  input.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing)
      return;
    if (event.key === 'ArrowDown') {
      const first = found.querySelector('button');
      if (!first) return;
      event.preventDefault();
      first.focus();
    } else if (event.key === 'Enter') {
      // Enter chooses the first town, but only of the answer to what is in the box now: after another letter the list on the
      // screen is the one of the letters before, and Enter does nothing until the new answer is there.
      const [first] = city.results;
      if (!first || city.resultsFor !== input.value) return;
      event.preventDefault();
      changePlace(() => api.chooseCity(first.id));
    }
  });
  // While a town has the focus Escape goes back to the box, and the main process is told not to close the window for it.
  found.addEventListener('focusin', () => api.escapeIsMine(true));
  found.addEventListener('focusout', () => api.escapeIsMine(false));
  found.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      input.focus();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const towns = [...found.querySelectorAll('button')];
    const at = towns.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
    if (at < 0) return;
    event.preventDefault();
    if (event.key === 'ArrowDown') towns[Math.min(at + 1, towns.length - 1)].focus();
    else if (at === 0) input.focus();
    else towns[at - 1].focus();
  });
  draw();
  const box = [input];
  if (guessed) {
    // The line is about the guess that fills the box: the first letter typed makes it untrue, so it goes (the box is not drawn
    // again while typing).
    const guessLine = el('p', {
      class: 'muted',
      text: 'Guessed from your IP address. Turn on live weather to use it, or type another city.',
    });
    input.addEventListener('input', () => guessLine.remove());
    box.push(guessLine);
  }
  box.push(line, found);
  return [box];
}

/** A pencil drawn here: the tip at the bottom left, the eraser at the top right. */
function pencilIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [name, value] of Object.entries({
    viewBox: '0 0 24 24',
    width: '14',
    height: '14',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  })) {
    svg.setAttribute(name, value);
  }
  for (const d of ['M16 3l5 5L8 21H3v-5z', 'M14 5l5 5']) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

/** The chosen city in a box nobody types in, with the pencil to change it, and a note when its time is not followed. */
function chosenCity(view) {
  const input = el('input', { type: 'search', readOnly: true, value: view.place });
  input.dataset.key = 'city-shown';
  input.setAttribute('aria-label', 'City');
  const pencil = el('button', { class: 'pencil', type: 'button' }, pencilIcon());
  pencil.dataset.key = 'city-edit';
  pencil.title = 'Change the city';
  pencil.setAttribute('aria-label', 'Change the city');
  pencil.addEventListener('click', () => {
    city.editing = true;
    render();
    const box = document.querySelector('[data-key="city"]');
    if (box instanceof HTMLInputElement) {
      box.focus();
      box.select();
    }
  });
  const rows = [el('div', { class: 'city-shown' }, input, pencil)];
  const note = PLACE_TIME_NOTE[view.placeTime];
  if (note) rows.push(el('p', { class: 'muted', text: note }));
  return rows;
}

/** The guess of the city (IP address): asked once while the window is open, when no city is chosen, and drawn when it comes. */
function askGuess(view) {
  // A scene that does not show the weather has no use for a city: nothing is asked for it (the section is drawn again when the
  // scene changes, and then the guess comes).
  if (view.placeSaved || city.guessAsked || view.state === 'other') return;
  city.guessAsked = true;
  api.guessCity().then((answer) => {
    if (!answer?.name) return;
    city.guess = answer.name;
    // Only a box nobody has typed in is drawn again; a typed one keeps its letters.
    if (!city.touched && getSection() === 'time') render();
  });
}

/** What is said under the box when the time shown is not the city's (DEC-105); a city whose time is followed needs no words. */
const PLACE_TIME_NOTE = {
  computer: 'The time of day is this computer’s.',
  unknown: 'The time of day is this computer’s. Choose the city again to use its time.',
};

/** Forgets the typed text and what was found; an answer still on its way is not shown. */
function dropSearch() {
  clearTimeout(searchTimer);
  searchNumber += 1;
  Object.assign(city, {
    query: '',
    results: [],
    resultsFor: '',
    line: '',
    touched: false,
    editing: false,
  });
}

async function changePlace(ask) {
  setState(await ask());
  dropSearch();
  render();
}

export { dropSearch, timeAndWeather };
