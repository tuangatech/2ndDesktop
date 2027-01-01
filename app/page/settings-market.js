// The market board's part of the Settings page (DEC-249, DEC-251): the key, the holdings and the two references, drawn in the
// section "This scene". It moved out of settings.js whole, with nothing changed (step 4 of the review of the market board);
// the helpers and the state of the page are given by `connectMarket`, since they belong to the page.

let api;
let el;
let group;
let panel;
let actionButton;
let pendingText;
let render;
let getState;
let setState;

/**
 * @param {object} page  what the page of Settings gives: its bridge, its drawing helpers, the text boxes that wait for a pause
 *   in the typing, a new drawing, and its state (read and replaced)
 */
export function connectMarket(page) {
  ({ api, el, group, panel, actionButton, pendingText, render, getState, setState } = page);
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
  setState(answer.state);
  said = { where, text: answer.message };
  return answer.ok;
}

const messageAt = (where) => (said.where === where ? said.text : '');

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
    const was = getState().market.holdings.find((row) => row.symbol === symbol);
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

/** The lists of the section "This scene" of the board: the options under "Board", the holdings, the references and the key. */
export function marketScene(nodes, options, market, { optionControl, resetButton }) {
  const changed = options.some((option) => !option.atDefault);
  const board = headedGroup(
    'Board',
    changed ? [resetButton(options, { class: 'link end' })] : [],
    ...options.map(optionControl),
  );
  const key = keyGroup(market);
  const rest = [holdingsGroup(market), compareGroup(market)];
  // With no key that works, the key comes first; after that it is one quiet line at the end.
  const { saved } = market.key;
  if (saved && !keyProblem(market.key)) return [...nodes, board, ...rest, key];
  return [...nodes, key, ...rest, board];
}

/** The holdings offered back are forgotten when the section is left. */
export const forgetRemoved = () => removed.clear();

export { keyFine, onlyThePriceTimeMoved };
