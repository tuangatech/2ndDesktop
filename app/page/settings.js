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
let section = 'general';
// What the last "Check now" and "Copy diagnostics" said; shown in their section until the window closes.
const notes = { check: '', checkOffer: false, checking: false, diagnostics: '' };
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

// ---- The market board's key and holdings (DEC-249, DEC-251) ---------------------------------------------------------------
// Rows of their own, not scene options: an option is saved in settings.json and handed to the scene. The page is told only
// whether a key is saved. What is typed stays in `typed` until the main process has taken it, so a redraw keeps it.
const typed = { id: '', secret: '', symbol: '', shares: '' };
// What the last change answered with, and the place it is shown: 'key', 'add', 'compare' or 'row-SYMBOL'.
let said = { where: '', text: '' };
let testingKey = false;
// The holdings removed, by symbol, each offered back in its place until the section is left; the one added last is tinted.
const removed = new Map();
let added = null;
const TINT_MS = 1600;

/** Asks for one change; the answer brings the state and the line to show at `where`. */
async function askMarket(where, ask) {
  const answer = await ask();
  if (!answer) return false;
  state = answer.state;
  said = { where, text: answer.message };
  return answer.ok;
}

const messageAt = (where) => (said.where === where ? said.text : '');

function actionButton(key, text, onClick, props = {}) {
  const button = el('button', { class: 'action', type: 'button', text, ...props });
  button.dataset.key = key;
  button.addEventListener('click', onClick);
  return button;
}

/**
 * A text box of this section. While it holds something that is not sent yet (`data-typing`), a state that arrives is not
 * drawn over it; an empty or a saved box does not hold the window back.
 */
function marketBox(key, label, value, props = {}) {
  const input = el('input', {
    type: 'text',
    value,
    spellcheck: false,
    autocomplete: 'off',
    placeholder: label,
    ...props,
  });
  input.dataset.key = key;
  input.setAttribute('aria-label', label);
  return input;
}

/** What is typed into a box of something new is kept in `typed`; an empty box holds nothing. */
function keepDraft(input, field) {
  const note = () => (input.dataset.typing = input.value ? '1' : '');
  note();
  input.addEventListener('input', () => {
    typed[field] = input.value;
    note();
  });
}

/** A box for one of the fields of a new row or of the key; `submit` is what Enter does. */
function draftBox(field, key, label, submit, props) {
  const input = marketBox(key, label, typed[field], props);
  keepDraft(input, field);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) submit();
  });
  return input;
}

/** A box of something that is saved: sent when it is left, on Enter and when the window closes. */
function savedBox(key, label, value, where, change, props, { redraws = false } = {}) {
  const input = marketBox(key, label, value, props);
  const send = async (redraw) => {
    pendingText.delete(input);
    delete input.dataset.typing;
    const told = said.text;
    const ok = await askMarket(where, () => api.changeMarket(change(input.value)));
    // A refused value is drawn over with the saved one; a good share count stays as typed, so a click beside it is not lost.
    if (redraw || !ok || told) render();
  };
  input.addEventListener('input', () => {
    input.dataset.typing = '1';
    pendingText.set(input, { send, timer: null });
  });
  input.addEventListener('change', () => send(redraws));
  return input;
}

// Empty most of the time: it takes no room then (settings.css).
const statusLine = (where) =>
  el('p', { class: 'status said', role: 'status', text: messageAt(where) });

/** The group that holds a control, brought into the window: the key's group moves when a key is saved or removed. */
function showGroupOf(key) {
  document.querySelector(`[data-key="${key}"]`)?.closest('.group')?.scrollIntoView({
    block: 'nearest',
  });
}

/** A group whose title has something beside it. */
function headedGroup(title, beside, ...rows) {
  const head = el('div', { class: 'head' }, el('h2', { text: title }), ...beside);
  return el('section', { class: 'group' }, head, panel(...rows));
}

/** What is wrong with the saved key, or null. */
function keyProblem({ readable, refused }) {
  if (!readable) return 'The saved key cannot be read.';
  return refused ? 'Alpaca refuses the saved key.' : null;
}

/** The key's line when nothing is wrong: `updated` is the time of the prices while they arrive. */
function keyFine(updated) {
  if (!updated) return 'Saved, encrypted on this computer';
  return `Connected · ${updated.open ? `updated ${updated.time} ET` : `${updated.day} close`}`;
}

/**
 * Whether two states differ in the time of the prices alone. It moves every minute the market is open, and drawing the
 * section again for it would close a list that is open.
 */
function onlyThePriceTimeMoved(before, after) {
  const rest = (s) => JSON.stringify(s, (name, value) => (name === 'updated' ? !!value : value));
  return JSON.stringify(before) !== JSON.stringify(after) && rest(before) === rest(after);
}

function keyGroup({ key }) {
  if (key.saved) {
    const forget = async () => {
      await askMarket('key', () => api.removeMarketKey());
      render();
      showGroupOf('market-key-id');
    };
    const wrong = keyProblem(key);
    const dot = el('span', { class: wrong ? 'dot bad' : 'dot' });
    dot.setAttribute('aria-hidden', 'true');
    const text = wrong
      ? el('span', { class: 'warn', text: `${wrong} Remove it and enter it again.` })
      : el('span', { class: 'muted key-fine', text: keyFine(key.updated) });
    const line = el(
      'div',
      { class: 'line' },
      el('span', { class: 'name', text: 'Alpaca key' }),
      dot,
      text,
      actionButton('market-key-remove', 'Remove key', forget, { class: 'link end' }),
    );
    return el('section', { class: 'group' }, panel([line, statusLine('key')]));
  }
  const submit = async () => {
    if (testingKey) return;
    testingKey = true;
    said = { where: 'key', text: 'Asking Alpaca...' };
    render();
    try {
      if (await askMarket('key', () => api.saveMarketKey(typed.id, typed.secret))) {
        Object.assign(typed, { id: '', secret: '' });
      }
    } finally {
      testingKey = false;
    }
    render();
    showGroupOf('market-key-remove');
  };
  return group('Connect Alpaca', [
    el('p', {
      class: 'muted',
      text: 'Use the key of a paper (practice) account, so that a leaked key cannot place a real order.',
    }),
    el(
      'div',
      { class: 'entry' },
      draftBox('id', 'market-key-id', 'Key ID', submit, { maxLength: 200 }),
      draftBox('secret', 'market-key-secret', 'Secret', submit, {
        type: 'password',
        maxLength: 200,
      }),
      actionButton('market-key-save', 'Save and test', submit, {
        class: 'action primary',
        disabled: testingKey,
      }),
    ),
    statusLine('key'),
  ]);
}

/** A holding's row, and under it what a change of it was answered with. */
function holdingRow({ symbol, shares, favourite, unknown }) {
  const where = `row-${symbol}`;
  const star = el('input', {
    type: 'checkbox',
    class: 'star',
    checked: favourite,
    title: 'Favourite',
  });
  star.dataset.key = `market-favourite-${symbol}`;
  star.setAttribute('aria-label', `${symbol} is a favourite`);
  star.addEventListener('change', async () => {
    const change = { action: 'favourite', symbol, on: star.checked };
    await askMarket(where, () => api.changeMarket(change));
    render();
  });
  const name = el('span', { class: 'symbol' }, symbol);
  if (unknown) name.append(el('span', { class: 'tag', text: 'no prices found' }));
  const count = savedBox(
    `market-shares-${symbol}`,
    `Shares of ${symbol}`,
    String(shares),
    where,
    (value) => ({ action: 'shares', symbol, shares: value }),
    { class: 'shares', inputMode: 'decimal', maxLength: 17 },
  );
  const drop = async (event) => {
    // The second click of a double click: the rows may have moved, and it would take another one.
    if (event.detail > 1) return;
    // The row as it is saved now: the count may have changed since this was drawn.
    const was = state.market.holdings.find((row) => row.symbol === symbol);
    if (await askMarket(where, () => api.changeMarket({ action: 'remove', symbol }))) {
      if (was) removed.set(symbol, was);
    }
    render();
    document.querySelector(`[data-key="${CSS.escape(`market-undo-${symbol}`)}"]`)?.focus();
  };
  const remove = actionButton(`market-remove-${symbol}`, '×', drop, {
    class: 'drop',
    title: 'Remove',
  });
  remove.setAttribute('aria-label', `Remove ${symbol}`);
  const row = el('div', { class: 'holding' }, star, name, count, remove);
  const age = added?.symbol === symbol ? performance.now() - added.at : TINT_MS;
  if (age < TINT_MS) {
    row.classList.add('new');
    row.style.animationDelay = `-${Math.round(age)}ms`; // a row drawn again goes on where it was
  }
  return messageAt(where) ? [row, statusLine(where)] : [row];
}

/** Stands where the removed row was, so the rows under it do not move. */
function undoLine({ symbol, shares, favourite }) {
  const restore = async () => {
    const change = { action: 'add', symbol, shares, favourite };
    const ok = await askMarket('add', () => api.changeMarket(change));
    if (ok) {
      removed.delete(symbol);
      added = { symbol, at: performance.now() };
    }
    render();
    // The keyboard stays at the row that is back.
    const star = CSS.escape(`market-favourite-${symbol}`);
    if (ok) document.querySelector(`[data-key="${star}"]`)?.focus();
  };
  const undo = actionButton(`market-undo-${symbol}`, 'Undo', restore, { class: 'link' });
  undo.setAttribute('aria-label', `Undo removing ${symbol}`);
  const text = `Removed ${symbol} (${shares} ${shares === 1 ? 'share' : 'shares'}).`;
  return el('div', { class: 'undo' }, el('span', { text }), undo);
}

function holdingsGroup({ holdings, maxHoldings, maxFavourites }) {
  const add = async () => {
    const change = { action: 'add', symbol: typed.symbol, shares: typed.shares };
    const ok = await askMarket('add', () => api.changeMarket(change));
    if (ok) {
      added = { symbol: change.symbol.trim().toUpperCase(), at: performance.now() };
      removed.delete(added.symbol);
      Object.assign(typed, { symbol: '', shares: '' });
    }
    render();
    if (ok) document.querySelector('[data-key="market-symbol"]')?.focus();
  };
  const count = draftBox('shares', 'market-shares', 'Shares', add, {
    class: 'shares',
    inputMode: 'decimal',
    maxLength: 17,
  });
  // Enter after a symbol goes on to its shares.
  const next = () => (typed.shares ? add() : typed.symbol && count.focus());
  const symbol = draftBox('symbol', 'market-symbol', 'Symbol', next, {
    maxLength: 8,
    placeholder: 'Add a symbol',
  });
  // The row to add with comes first, so it stays where it is however long the list gets.
  const adding = el(
    'div',
    { class: 'holding adding' },
    el('span'),
    symbol,
    count,
    actionButton('market-add', 'Add', add),
  );

  // Every removed row keeps its line: one that went would move the rows under the pointer.
  const gone = [...removed.values()].filter(
    (row) => !holdings.some((held) => held.symbol === row.symbol),
  );
  const rows = [...holdings, ...gone]
    .sort((a, b) => a.symbol.localeCompare(b.symbol))
    .flatMap((row) => (gone.includes(row) ? [undoLine(row)] : holdingRow(row)));
  const head = holdings.length
    ? el(
        'div',
        { class: 'columns' },
        el('span', { text: '★' }),
        el('span', { text: 'Symbol' }),
        el('span', { class: 'shares', text: 'Shares' }),
      )
    : el('p', { class: 'muted', text: 'No holdings yet. Add a symbol and its shares.' });

  const starred = holdings.filter((row) => row.favourite).length;
  const counts = `${holdings.length} of ${maxHoldings} · ★ ${starred} of ${maxFavourites}`;
  const node = headedGroup(
    'Holdings',
    [el('span', { class: 'count', text: counts })],
    [adding, statusLine('add')],
    [el('div', {}, head, ...rows)],
  );
  node.append(
    el('p', {
      class: 'muted foot',
      text: `The board shows your starred holdings; with none starred, the first ${maxFavourites} from A to Z.`,
    }),
  );
  return node;
}

function compareGroup({ references }) {
  const boxes = references.map(({ symbol, unknown }, index) => {
    const change = (value) => ({ action: 'reference', index, symbol: value });
    const props = { class: unknown ? 'ref unknown' : 'ref', maxLength: 8, placeholder: 'None' };
    // Drawn again after a change, for the symbol in capitals.
    return savedBox(
      `market-reference-${index}`,
      `Reference ${index + 1}`,
      symbol,
      'compare',
      change,
      props,
      { redraws: true },
    );
  });
  const rows = [
    el(
      'div',
      { class: 'line' },
      el('span', { class: 'name', text: 'Compare with' }),
      ...boxes,
      el('span', { class: 'muted end', text: 'Empty hides the line' }),
    ),
  ];
  const missing = references.filter((row) => row.unknown).map((row) => row.symbol);
  if (missing.length) {
    rows.push(el('p', { class: 'warn', text: `No prices found for ${missing.join(' and ')}.` }));
  }
  rows.push(statusLine('compare'));
  return el('section', { class: 'group' }, panel(rows));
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
  const changed = options.some((option) => !option.atDefault);
  const board = headedGroup(
    'Board',
    changed ? [resetButton(options, { class: 'link end' })] : [],
    ...options.map(optionControl),
  );
  const key = keyGroup(state.market);
  const rest = [holdingsGroup(state.market), compareGroup(state.market)];
  // With no key that works, the key comes first; after that it is one quiet line at the end.
  const { saved } = state.market.key;
  if (saved && !keyProblem(state.market.key)) return [...nodes, board, ...rest, key];
  return [...nodes, key, ...rest, board];
}

// ---- Time and weather (docs/platform/01 section 10.2 and 11.1, DEC-108) --------------------------------------------------
// Real time or simulated. Real time: the switch "Use live weather" and the city; what the weather provider gets is said
// next to the switch. Simulated: the season and, for a held season, the weather; nothing is sent.
const WORLD_MODES = [
  { value: 'real', label: 'Real time', hint: 'Today’s date and a real clock.' },
  { value: 'simulated', label: 'Simulated', hint: 'Made up on this computer. Nothing is sent.' },
];

async function changeWorld(key, value) {
  state = await api.set(key, value);
  render();
}

function timeAndWeather() {
  const { world, network: view } = state;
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
    state = await api.set('liveWeather', input.checked);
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
  if (state.placeLabelShows && view.placeSaved) {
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
    if (!city.touched && section === 'time') render();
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
  state = await ask();
  dropSearch();
  render();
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
        if (id !== 'scene') removed.clear();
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
