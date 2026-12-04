// The page of the Settings window (docs/platform/01 section 11.1, v0.3 V5). It draws the state the main process sends and
// asks for a change through `window.desktop2Settings` (app/main/preload-settings.cjs); a change applies at once, with no
// Apply button. Everything is drawn with textContent (no HTML from outside is ever parsed).

import { fitsInRow } from './choiceLayout.js';
import { cityLine, SEARCH_AFTER_MS } from './citySearch.js';

const api = window.desktop2Settings;
const params = new URLSearchParams(location.search);
if (params.get('theme') === 'dark' || params.get('theme') === 'light') {
  document.documentElement.dataset.theme = params.get('theme');
}

const nav = document.getElementById('sections');
const content = document.getElementById('content');
const heading = document.getElementById('heading');

let state = null;
let section = params.get('section') || 'general';
// What the last "Check now" and "Copy diagnostics" said; shown in their section until the window closes.
const notes = { check: '', checkOffer: false, checking: false, diagnostics: '' };
// The city box: what is typed, what was found, and whether the last choice took the yes to live weather back.
const city = { query: '', results: [], line: '', askAgain: false };
let searchTimer = null;
let searchNumber = 0;

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'text') node.textContent = value;
    else if (key === 'class') node.className = value;
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  for (const child of children) node.append(child);
  return node;
}

// A group is a rounded panel with a thin line between its rows, and a title over it when it has one. A row is one element, or
// a list of elements that belong together.
function panel(...rows) {
  return el(
    'div',
    { class: 'panel' },
    ...rows.map((row) => el('div', { class: 'item' }, ...[row].flat())),
  );
}

function group(title, ...rows) {
  return el('section', { class: 'group' }, el('h2', { text: title }), panel(...rows));
}

/** A group of radio buttons: its title is the legend of the fieldset. */
function choiceGroup(title, ...rows) {
  return el('fieldset', { class: 'choices group' }, el('legend', { text: title }), panel(...rows));
}

function toggle(key, label, { hint = '', disabled = false } = {}) {
  const input = el('input', { type: 'checkbox', checked: Boolean(state[key]), disabled });
  input.dataset.key = key;
  input.addEventListener('change', async () => {
    state = await api.set(key, input.checked);
    render();
  });
  const text = el('span', {}, label);
  if (hint) text.append(el('span', { class: 'muted hint', text: hint }));
  return el('label', { class: 'row' }, input, text);
}

function general() {
  const rows = [];
  if (state.mode === 'window') rows.push(toggle('alwaysOnTop', 'Always on top'));
  rows.push(
    toggle('launchAtLogin', 'Launch at login', {
      disabled: !state.canLaunchAtLogin,
      hint: state.canLaunchAtLogin ? '' : 'Only the installed app can start at login.',
    }),
    toggle('sound', 'Sound'),
  );
  const nodes = [panel(...rows)];
  if (state.mode === 'desktop') {
    const choices = state.whenCoveredChoices.map(({ word, label }) => {
      const input = el('input', {
        type: 'radio',
        name: 'whenCovered',
        checked: state.whenCovered === word,
      });
      input.dataset.key = `whenCovered-${word}`;
      input.addEventListener('change', async () => {
        state = await api.set('whenCovered', word);
        render();
      });
      return el('label', { class: 'row' }, input, el('span', { text: label }));
    });
    nodes.push(choiceGroup('When the desktop is covered', ...choices));
  }
  return nodes;
}

// ---- This scene (docs/platform/01 section 11.1 and 11.2) -----------------------------------------------------------------
// The host draws the scene's declared options: a checkbox for a toggle, a group of radio buttons (up to 4 values) or a menu
// for a choice, the same for a number with a fixed list, a slider for a number with limits (whole numbers only), and a text
// box for a text. A change applies at once; the main process checks it and answers with the state, so what is drawn is
// what was kept. A control that is not at its default has a small mark, and "Reset to defaults" returns them all.
const RADIO_LIMIT = 4;

async function changeOption(id, value) {
  state = await api.setSceneOption(id, value);
  render();
}

function mark(option) {
  if (option.atDefault) return [];
  const dot = el('span', { class: 'mark', text: '●', title: 'Not at the default' });
  dot.setAttribute('role', 'img');
  dot.setAttribute('aria-label', 'Not at the default');
  return [dot];
}

function optionNotes(option) {
  const nodes = [];
  if (option.description) nodes.push(el('span', { class: 'muted hint', text: option.description }));
  if (option.applies === 'reload') {
    nodes.push(el('span', { class: 'muted hint', text: 'Changing this loads the scene again.' }));
  }
  return nodes;
}

function optionToggle(option) {
  const input = el('input', { type: 'checkbox', checked: option.value === true });
  input.dataset.key = `opt-${option.id}`;
  input.addEventListener('change', () => changeOption(option.id, input.checked));
  const text = el('span', {}, option.label, ...mark(option), ...optionNotes(option));
  return el('label', { class: 'row' }, input, text);
}

function optionList(option) {
  if (option.values.length <= RADIO_LIMIT) {
    const group = el(
      'fieldset',
      { class: 'choices' },
      el('legend', {}, option.label, ...mark(option)),
    );
    // The radios sit in a `div` of their own (a flex `fieldset` is unreliable in some browsers); the legend, the mark and the
    // description stay outside it.
    const list = el('div', {
      class: fitsInRow(option.values.map((v) => v.label)) ? 'choice-list inline' : 'choice-list',
    });
    for (const { value, label } of option.values) {
      const input = el('input', {
        type: 'radio',
        name: `opt-${option.id}`,
        checked: option.value === value,
      });
      input.dataset.key = `opt-${option.id}-${value}`;
      input.addEventListener('change', () => changeOption(option.id, value));
      list.append(el('label', { class: 'row' }, input, el('span', { text: label })));
    }
    group.append(list, ...optionNotes(option));
    return group;
  }
  const select = el('select', {});
  select.dataset.key = `opt-${option.id}`;
  option.values.forEach(({ value, label }, index) => {
    select.append(
      el('option', { value: String(index), text: label, selected: option.value === value }),
    );
  });
  select.addEventListener('change', () =>
    changeOption(option.id, option.values[Number(select.value)].value),
  );
  const title = el('span', {}, option.label, ...mark(option));
  return el('label', { class: 'field' }, title, select, ...optionNotes(option));
}

function optionSlider(option) {
  const unit = option.unit ? ` ${option.unit}` : '';
  const readout = el('span', { class: 'readout', text: `${option.value}${unit}` });
  const input = el('input', {
    type: 'range',
    min: String(option.min),
    max: String(option.max),
    step: String(option.step),
    value: String(option.value),
  });
  input.dataset.key = `opt-${option.id}`;
  input.addEventListener('input', () => (readout.textContent = `${input.value}${unit}`));
  input.addEventListener('change', () => changeOption(option.id, Number(input.value)));
  const title = el('span', {}, option.label, ...mark(option));
  return el(
    'label',
    { class: 'field' },
    title,
    el('span', { class: 'slider' }, input, readout),
    ...optionNotes(option),
  );
}

function optionText(option) {
  const input = el('input', {
    type: 'text',
    value: option.value,
    maxLength: option.maxLength,
    spellcheck: false,
    autocomplete: 'off',
  });
  input.dataset.key = `opt-${option.id}`;
  const children = [el('span', {}, option.label, ...mark(option)), input];
  if (option.suggestions.length > 0) {
    const list = el('datalist', { id: `list-${option.id}` });
    for (const text of option.suggestions) list.append(el('option', { value: text }));
    input.setAttribute('list', list.id);
    children.push(list);
  }
  // What is typed is kept, so a stray Esc, Cmd+W or the close button never loses it: a short pause after the last key sends
  // it, the box being left or Enter sends it and draws the section again, and closing the window sends what is still waiting
  // (`flushTyping`). Until then the window does not draw over the box (`typing`), and a send while the box has the focus does
  // not draw either (the text would jump under the caret).
  const send = async (redraw) => {
    clearTimeout(pendingText.get(input)?.timer);
    pendingText.delete(input);
    const sent = input.value;
    state = await api.setSceneOption(option.id, sent);
    if (redraw || document.activeElement !== input) {
      delete input.dataset.typing;
      render();
    }
  };
  // An option that loads the scene again is sent only when the box is left, on Enter and when the window closes: a send at
  // every pause would reload the scene with half a word in it.
  const live = option.applies !== 'reload';
  input.addEventListener('input', () => {
    input.dataset.typing = '1';
    clearTimeout(pendingText.get(input)?.timer);
    pendingText.set(input, {
      send,
      timer: live ? setTimeout(() => send(false), TYPING_PAUSE_MS) : null,
    });
  });
  input.addEventListener('change', () => send(true));
  return el('label', { class: 'field' }, ...children, ...optionNotes(option));
}

// The text boxes that have something typed that is not sent yet, and how long a pause after a key counts as "done typing".
const pendingText = new Map();
const TYPING_PAUSE_MS = 400;
function flushTyping() {
  for (const { send } of [...pendingText.values()]) send(false);
}
addEventListener('pagehide', flushTyping);
addEventListener('beforeunload', flushTyping);

function optionControl(option) {
  if (option.type === 'toggle') return optionToggle(option);
  if (option.type === 'choice' || (option.type === 'number' && option.values)) {
    return optionList(option);
  }
  if (option.type === 'number') return optionSlider(option);
  return optionText(option);
}

// A menu of the "Try it" world group: "Live or simulated" (nothing pinned) first, then the choices; a change pins it at once.
function worldMenu(key, label, field, choices, current) {
  const select = el('select');
  select.dataset.key = key;
  select.append(
    el('option', { value: '', text: 'Live or simulated', selected: current === null }),
    ...choices.map(({ value, text }) =>
      el('option', { value: String(value), text, selected: current === value }),
    ),
  );
  select.addEventListener('change', async () => {
    const raw = select.value;
    const value = raw === '' ? null : field === 'temperatureC' ? Number(raw) : raw;
    state = await api.setWorldPreview({ [field]: value });
    render();
  });
  return el('label', { class: 'field' }, el('span', { text: label }), select);
}

const capital = (word) => word.charAt(0).toUpperCase() + word.slice(1);

// The season, the weather and the temperature a player may pin to see a scene in another time of the year (host.world.preview).
function worldTryIt() {
  const { world } = state;
  const stop = el('button', {
    class: 'action',
    type: 'button',
    text: 'Stop trying',
    disabled: !world.active,
  });
  stop.dataset.key = 'world-clear';
  stop.addEventListener('click', async () => {
    state = await api.setWorldPreview(null);
    render();
  });
  return [
    worldMenu(
      'world-season',
      'Season',
      'season',
      world.seasons.map((value) => ({ value, text: capital(value) })),
      world.season,
    ),
    worldMenu(
      'world-kind',
      'Weather',
      'kind',
      world.kinds.map((value) => ({ value, text: capital(value) })),
      world.kind,
    ),
    worldMenu(
      'world-temperature',
      'Temperature',
      'temperatureC',
      world.temperatures.map((value) => ({ value, text: `${value} °C` })),
      world.temperatureC,
    ),
    stop,
  ];
}

function scene() {
  const { name, options } = state.scene;
  const nodes = name ? [el('p', { class: 'muted', text: name })] : [];
  const tryIt = options.filter((item) => item.session);
  if (options.length === 0 && !state.world.available) {
    nodes.push(panel(el('p', { text: 'This scene has no options.' })));
    return nodes;
  }
  const rows = options.filter((item) => !item.session).map(optionControl);
  // "Reset to defaults" is above "Try it": it returns the scene's options (the session options of "Try it" too), and the world pins are ended by "Stop trying".
  if (options.length > 0) {
    const reset = el('button', {
      class: 'action',
      type: 'button',
      text: 'Reset to defaults',
      disabled: options.every((option) => option.atDefault),
    });
    reset.dataset.key = 'scene-reset';
    reset.addEventListener('click', async () => {
      state = await api.resetSceneOptions();
      render();
    });
    rows.push(reset);
  }
  if (rows.length > 0) nodes.push(panel(...rows));
  if (tryIt.length > 0 || state.world.available) {
    const note = el('p', {
      class: 'muted',
      text:
        tryIt.length > 0
          ? 'Not saved. Back when the app starts, or with “Reset to defaults” (the options) and “Stop trying” (the world).'
          : 'Not saved. Back when the app starts, or with “Stop trying”.',
    });
    const world = state.world.available ? worldTryIt() : [];
    nodes.push(group('Try it', note, ...tryIt.map(optionControl), ...world));
  }
  return nodes;
}

// ---- Network and place (docs/platform/02 section 5, DEC-88) ---------------------------------------------------------------
// The network setting and the switch "Use live weather". What the weather provider gets is said here, next to the switch.
function network() {
  const view = state.network;
  if (!view) return [panel(el('p', { text: 'Not available.' }))];
  const choices = view.choices.map(({ word, label, hint }) => {
    const input = el('input', { type: 'radio', name: 'network', checked: view.network === word });
    input.dataset.key = `network-${word}`;
    input.addEventListener('change', async () => {
      state = await api.set('network', word);
      render();
    });
    return el(
      'label',
      { class: 'row' },
      input,
      el('span', {}, label, el('span', { class: 'muted hint', text: hint })),
    );
  });
  const input = el('input', {
    type: 'checkbox',
    checked: view.liveWeather,
    disabled: view.liveWeatherLocked !== null,
  });
  input.dataset.key = 'liveWeather';
  input.addEventListener('change', async () => {
    state = await api.set('liveWeather', input.checked);
    render();
  });
  const why =
    view.liveWeatherLocked === 'allow'
      ? 'On, because the network setting is Allow.'
      : view.liveWeatherLocked === 'never'
        ? 'Off, because the network setting is Never.'
        : '';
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
        text: `Once an hour, while a scene that shows the weather is chosen, the app sends Open-Meteo your place, rounded to about 11 km. Open-Meteo also sees your IP address and may keep both for up to 90 days. The place is ${view.place}; you can ${view.placeSaved ? 'change it' : 'choose your city'} below.${why ? ' ' + why : ''}`,
      }),
    ),
  );
  const status = el('p', { class: 'status', role: 'status', text: STATE_TEXT[view.state] });
  return [
    choiceGroup('Network', ...choices),
    group('Live weather', live, status),
    group('Place', ...placeRows(view)),
  ];
}

// The city: a search of three letters or more, 300 ms after the typing stops. Only the results and the line under the box are
// drawn again while typing, so the box keeps its text and the keyboard.
function placeRows(view) {
  const where = [
    el(
      'p',
      {},
      view.placeTime === 'city'
        ? 'The weather, the season and the time are for '
        : 'The weather and the season are for ',
      el('strong', { text: view.place }),
      view.placeSaved ? (PLACE_TIME_END[view.placeTime] ?? '.') : ' (the default).',
    ),
  ];
  const rows = [where];
  // The note is about the choice just made: once live weather is on again it is done with, also if it is turned off later.
  if (view.liveWeather) city.askAgain = false;
  if (city.askAgain && view.liveWeatherLocked === null) {
    where.push(
      el('p', {
        class: 'status',
        role: 'status',
        text: 'Your yes was for the place before. Turn on “Use live weather” again to send the new one.',
      }),
    );
  }
  // The main process forgets what it found when the search is not allowed: the page does too.
  if (view.search !== 'on') dropSearch();
  if (view.search === 'on') {
    const input = el('input', { type: 'search', maxLength: 60, value: city.query });
    input.dataset.key = 'city';
    input.dataset.typing = 'true';
    input.setAttribute('aria-label', 'City');
    input.placeholder = 'City';
    const found = el('div', { class: 'city-results' });
    const line = el('p', { class: 'muted', role: 'status' });
    const draw = () => {
      line.textContent = city.line;
      found.replaceChildren(
        ...city.results.map(({ id, name }) => {
          const button = el('button', { class: 'action', type: 'button', text: name });
          button.dataset.key = `city-result-${id}`;
          button.addEventListener('click', () => changePlace(() => api.chooseCity(id)));
          return button;
        }),
      );
    };
    input.addEventListener('input', () => {
      city.query = input.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(async () => {
        const mine = ++searchNumber;
        const answer = await api.searchCity(city.query);
        if (mine !== searchNumber || !answer || answer.status === 'stale') return;
        city.results = answer.results;
        city.line = cityLine(answer);
        draw();
        // The answer can land under the bottom of the window.
        (city.results.length > 0 ? found : line).scrollIntoView({ block: 'nearest' });
      }, SEARCH_AFTER_MS);
    });
    draw();
    rows.push([
      input,
      el('p', {
        class: 'muted',
        text: 'Type the name in English, three letters or more. What you type is sent to Open-Meteo’s search, which uses place names from GeoNames.',
      }),
      line,
      found,
    ]);
  } else {
    rows.push(
      el('p', {
        class: 'muted',
        text:
          view.search === 'never'
            ? 'The city search is off, because the network setting is Never.'
            : `Turn on “Use live weather” above to search for ${view.placeSaved ? 'another' : 'your'} city.`,
      }),
    );
  }
  if (view.placeSaved) {
    const back = el('button', { class: 'action', type: 'button', text: 'Use the default place' });
    back.dataset.key = 'city-default';
    back.addEventListener('click', () => changePlace(() => api.useDefaultPlace()));
    rows.push(back);
  }
  return rows;
}

/** How the sentence about a chosen city ends when its time is not the one shown (DEC-105). */
const PLACE_TIME_END = {
  computer: '; the time of day is this computer’s.',
  unknown: '; the time of day is this computer’s. Choose the city again to use its time.',
};

/** Forgets the typed text and what was found; an answer still on its way is not shown. */
function dropSearch() {
  clearTimeout(searchTimer);
  searchNumber += 1;
  Object.assign(city, { query: '', results: [], line: '' });
}

async function changePlace(ask) {
  const hadYes = state.network.liveWeather;
  state = await ask();
  dropSearch();
  city.askAgain = hadYes && !state.network.liveWeather;
  render();
}

const STATE_TEXT = {
  live: 'The scene shows live weather now.',
  waiting:
    'Live weather is on. No answer has come yet; the scene shows simulated weather until one does.',
  simulated: 'The scene shows simulated weather.',
  never: 'The scene shows simulated weather. Nothing is sent.',
  other: 'The scene selected now does not show the weather, so nothing is asked for it.',
};

function updates() {
  const version = [el('p', { text: `You have version ${state.version}.` })];
  if (state.updateVersion) {
    version.push(el('p', { text: `Version ${state.updateVersion} is available.` }), download());
  }
  // The section is drawn again on every change, so "disabled while it checks" is kept in `notes` and drawn from there
  // (a button disabled by hand would be thrown away with the old section and a double click would send two checks).
  const check = el('button', {
    class: 'action',
    type: 'button',
    text: 'Check now',
    disabled: notes.checking,
  });
  check.dataset.key = 'check';
  check.addEventListener('click', async () => {
    if (notes.checking) return;
    notes.checking = true;
    notes.check = 'Checking...';
    notes.checkOffer = false;
    render();
    try {
      const answer = await api.checkNow();
      notes.check = `${answer.message} ${answer.detail}`;
      notes.checkOffer = answer.offerDownload;
    } finally {
      notes.checking = false;
    }
    render();
  });
  const checked = [check];
  if (notes.check) {
    checked.push(el('p', { class: 'status', role: 'status', text: notes.check }));
    if (notes.checkOffer && !state.updateVersion) checked.push(download());
  }
  const tell = toggle('updateCheck', 'Tell me about updates', {
    hint: 'Once a day the app asks this project’s download page for the newest version number. It only tells you; it installs nothing.',
  });
  return [panel(tell, version, checked)];
}

function openMeteoLink() {
  const link = el('button', { class: 'action', type: 'button', text: 'Open open-meteo.com' });
  link.dataset.key = 'open-meteo';
  link.addEventListener('click', () => api.openOpenMeteo());
  return link;
}

function download() {
  const button = el('button', { class: 'action', type: 'button', text: 'Open the download page' });
  button.addEventListener('click', () => api.openDownloadPage());
  return button;
}

function about() {
  const table = el(
    'table',
    {},
    el('thead', {}, el('tr', {}, ...['What', 'To whom', 'When'].map((t) => el('th', { text: t })))),
    el(
      'tbody',
      {},
      ...state.leaves.map((row) =>
        el(
          'tr',
          {},
          el('td', { text: row.what }),
          el('td', { text: row.to }),
          el('td', { text: row.when }),
        ),
      ),
    ),
  );
  const copy = el('button', { class: 'action', type: 'button', text: 'Copy diagnostics' });
  copy.dataset.key = 'diagnostics';
  copy.addEventListener('click', async () => {
    notes.diagnostics = (await api.copyDiagnostics())
      ? 'Copied to the clipboard.'
      : 'Could not copy.';
    render();
  });
  const report = el('button', { class: 'action', type: 'button', text: 'Send error report...' });
  report.addEventListener('click', () => api.sendErrorReport());
  const said = notes.diagnostics
    ? [el('p', { class: 'status', role: 'status', text: notes.diagnostics })]
    : [];
  return [
    el('p', { text: `2ndDesktop, version ${state.version}.` }),
    group(
      'What can leave your computer',
      table,
      el('p', { class: 'muted', text: state.leavesNote }),
    ),
    group(
      'Your data',
      el('p', {
        text: `Your saved progress and settings stay on this computer, in: ${state.dataFolder}`,
      }),
    ),
    group(
      'Credits',
      el('ul', {}, ...state.credits.map((line) => el('li', { text: line }))),
      openMeteoLink(),
    ),
    group(
      'For a problem',
      el('p', {
        class: 'muted',
        text: '“Copy diagnostics” puts a short text about this computer and the app on the clipboard, for you to paste where you like. “Send error report...” shows what would be shared and lets you decide.',
      }),
      [el('div', { class: 'actions' }, copy, report), ...said],
    ),
  ];
}

const DRAW = { general, scene, network, updates, about };

function render() {
  if (!state) return;
  const focused = document.activeElement?.dataset?.key ?? null;
  // The header and the list say the same names: both come from `state.sections`.
  heading.textContent = state.sections.find(({ id }) => id === section)?.title ?? '';
  nav.replaceChildren(
    ...state.sections.map(({ id, title }) => {
      const button = el('button', { type: 'button', text: title });
      button.dataset.key = `section-${id}`;
      if (id === section) button.setAttribute('aria-current', 'page');
      button.addEventListener('click', () => {
        section = id;
        render();
        content.focus();
      });
      return button;
    }),
  );
  content.replaceChildren(...(DRAW[section] ?? general)());
  if (focused) document.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus();
}

api.onSection((id) => {
  section = id;
  render();
});
api.onState((next) => {
  state = next;
  // A yes given outside this section (the dialog) ends the note about the old one.
  if (next.network?.liveWeather) city.askAgain = false;
  // Do not draw over a text box that is being typed in: the typing would be lost.
  if (document.activeElement?.dataset?.typing) return;
  render();
});
api.getState().then((first) => {
  state = first;
  render();
});
