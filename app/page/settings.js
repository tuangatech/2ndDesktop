// The page of the Settings window (docs/platform/01 section 11.1, v0.3 V5). It draws the state the main process sends and
// asks for a change through `window.desktop2Settings` (app/main/preload-settings.cjs); a change applies at once, with no
// Apply button. Everything is drawn with textContent (no HTML from outside is ever parsed).

import { fitsInRow } from './choiceLayout.js';
import {
  connectMarket,
  forgetRemoved,
  keyFine,
  marketScene,
  onlyThePriceTimeMoved,
} from './settings-market.js';
import { connectWeather, dropSearch, timeAndWeather } from './settings-weather.js';

const api = window.desktop2Settings;
const params = new URLSearchParams(location.search);
if (params.get('theme') === 'dark' || params.get('theme') === 'light') {
  document.documentElement.dataset.theme = params.get('theme');
}

const nav = document.getElementById('sections');
const content = document.getElementById('content');
const heading = document.getElementById('heading');

let state = null;
let section = 'general';
// What the last "Check now" and "Copy diagnostics" said; shown in their section until the window closes.
const notes = { check: '', checkOffer: false, checking: false, diagnostics: '' };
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

/** An on or off setting: a checkbox underneath, said and drawn as a switch at the right of its row (DEC-253). */
function switchBox(checked, { disabled = false } = {}) {
  const input = el('input', { type: 'checkbox', checked, disabled });
  input.setAttribute('role', 'switch');
  return input;
}

function toggle(key, label, { hint = '', disabled = false } = {}) {
  const input = switchBox(Boolean(state[key]), { disabled });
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
// The host draws the scene's declared options: a switch for a toggle, a group of radio buttons (up to 4 values) or a menu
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
  const input = switchBox(option.value === true);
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

function actionButton(key, text, onClick, props = {}) {
  const button = el('button', { class: 'action', type: 'button', text, ...props });
  button.dataset.key = key;
  button.addEventListener('click', onClick);
  return button;
}

function resetButton(options, props) {
  const reset = async () => {
    state = await api.resetSceneOptions();
    render();
  };
  const disabled = options.every((option) => option.atDefault);
  return actionButton('scene-reset', 'Reset to defaults', reset, { disabled, ...props });
}

function scene() {
  const { name, options } = state.scene;
  const nodes = name ? [el('p', { class: 'muted', text: name })] : [];
  if (!state.market) {
    return [...nodes, panel(...options.map(optionControl), resetButton(options))];
  }
  return marketScene(nodes, options, state.market, { optionControl, resetButton });
}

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

const DRAW = { general, scene, time: timeAndWeather, updates, about };

// While a button or a tick box is pressed, the section is not drawn again: the one under the pointer would be swapped and its
// click lost (leaving a text box saves it, and that draws). The drawing waits for the release.
const CLICKED = 'button, input[type="checkbox"], input[type="radio"], label.row';
let pressed = false;
let held = false;
function release() {
  pressed = false;
  // In a timer: the click comes with the release, and goes first.
  if (held) {
    held = false;
    setTimeout(render);
  }
}
addEventListener(
  'pointerdown',
  (event) => (pressed = event.button === 0 && Boolean(event.target.closest(CLICKED))),
  true,
);
addEventListener('pointerup', release, true);
addEventListener('pointercancel', release, true);
addEventListener('blur', release); // the window's own: a release outside it may never be told

function render() {
  if (!state) return;
  if (pressed) {
    held = true;
    return;
  }
  const active = document.activeElement;
  const focused = active?.dataset?.key ?? null;
  // What is selected in a text box, or where the caret is: a box that is drawn again keeps it.
  const selection =
    typeof active?.selectionStart === 'number'
      ? [active.selectionStart, active.selectionEnd]
      : null;
  // The header and the list say the same names: both come from `state.sections`.
  // A scene with no option has no "This scene": the window falls back to General, also when the scene changes under it.
  if (!state.sections.some(({ id }) => id === section)) section = 'general';
  heading.textContent = state.sections.find(({ id }) => id === section)?.title ?? '';
  nav.replaceChildren(
    ...state.sections.map(({ id, title }) => {
      const button = el('button', { type: 'button', text: title });
      button.dataset.key = `section-${id}`;
      if (id === section) button.setAttribute('aria-current', 'page');
      button.addEventListener('click', () => {
        if (section === 'time' && id !== 'time') dropSearch(); // a half-made change of the city is dropped
        if (id !== 'scene') forgetRemoved();
        section = id;
        render();
        content.focus();
      });
      return button;
    }),
  );
  content.replaceChildren(...(DRAW[section] ?? general)());
  if (!focused) return;
  const next = document.querySelector(`[data-key="${CSS.escape(focused)}"]`);
  next?.focus();
  if (selection) next?.setSelectionRange?.(...selection);
}

connectWeather({
  api,
  el,
  group,
  panel,
  choiceGroup,
  switchBox,
  toggle,
  render,
  getState: () => state,
  setState: (next) => {
    state = next;
  },
  getSection: () => section,
});
connectMarket({
  api,
  el,
  group,
  panel,
  actionButton,
  pendingText,
  render,
  getState: () => state,
  setState: (next) => {
    state = next;
  },
});

api.onState((next) => {
  const tick = state && onlyThePriceTimeMoved(state, next);
  state = next;
  if (tick) {
    const line = document.querySelector('.key-fine');
    if (line) line.textContent = keyFine(next.market.key.updated);
    return;
  }
  // Do not draw over a text box that holds something not sent yet: the typing would be lost.
  if (document.activeElement?.dataset?.typing) return;
  render();
});
api.getState().then((first) => {
  state = first;
  render();
});
