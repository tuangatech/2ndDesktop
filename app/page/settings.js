// The page of the Settings window (docs/platform/01 section 11.1, v0.3 V5). It draws the state the main process sends and
// asks for a change through `window.desktop2Settings` (app/main/preload-settings.cjs); a change applies at once, with no
// Apply button. Everything is drawn with textContent (no HTML from outside is ever parsed).

const api = window.desktop2Settings;
const params = new URLSearchParams(location.search);
if (params.get('theme') === 'dark' || params.get('theme') === 'light') {
  document.documentElement.dataset.theme = params.get('theme');
}

const nav = document.getElementById('sections');
const content = document.getElementById('content');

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
  const nodes = [el('h1', { text: 'General' })];
  if (state.mode === 'window') nodes.push(toggle('alwaysOnTop', 'Always on top'));
  nodes.push(
    toggle('launchAtLogin', 'Launch at login', {
      disabled: !state.canLaunchAtLogin,
      hint: state.canLaunchAtLogin ? '' : 'Only the installed app can start at login.',
    }),
    toggle('sound', 'Sound'),
  );
  if (state.mode === 'desktop') {
    const group = el(
      'fieldset',
      { class: 'choices' },
      el('legend', { text: 'When the desktop is covered' }),
    );
    for (const { word, label } of state.whenCoveredChoices) {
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
      group.append(el('label', { class: 'row' }, input, el('span', { text: label })));
    }
    nodes.push(group);
  }
  return nodes;
}

function updates() {
  const nodes = [
    el('h1', { text: 'Updates' }),
    toggle('updateCheck', 'Tell me about updates', {
      hint: 'Once a day the app asks this project’s download page for the newest version number. It only tells you; it installs nothing.',
    }),
    el('p', { text: `You have version ${state.version}.` }),
  ];
  if (state.updateVersion) {
    nodes.push(el('p', { text: `Version ${state.updateVersion} is available.` }));
    nodes.push(download());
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
  nodes.push(check);
  if (notes.check) {
    nodes.push(el('p', { class: 'status', role: 'status', text: notes.check }));
    if (notes.checkOffer && !state.updateVersion) nodes.push(download());
  }
  return nodes;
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
  return [
    el('h1', { text: 'Privacy and About' }),
    el('p', { text: `2ndDesktop, version ${state.version}.` }),
    el('h2', { text: 'What can leave your computer' }),
    table,
    el('p', { class: 'muted', text: state.leavesNote }),
    el('h2', { text: 'Your data' }),
    el('p', {
      text: `Your saved progress and settings stay on this computer, in: ${state.dataFolder}`,
    }),
    el('h2', { text: 'Credits' }),
    el('ul', {}, ...state.credits.map((line) => el('li', { text: line }))),
    el('h2', { text: 'For a problem' }),
    el('p', {
      class: 'muted',
      text: '"Copy diagnostics" puts a short text about this computer and the app on the clipboard, for you to paste where you like. "Send error report..." shows what would be shared and lets you decide.',
    }),
    copy,
    report,
    ...(notes.diagnostics
      ? [el('p', { class: 'status', role: 'status', text: notes.diagnostics })]
      : []),
  ];
}

const DRAW = { general, updates, about };

function render() {
  if (!state) return;
  const focused = document.activeElement?.dataset?.key ?? null;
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

api.onState((next) => {
  state = next;
  render();
});
api.getState().then((first) => {
  state = first;
  render();
});
