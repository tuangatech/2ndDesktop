import { describe, expect, it, vi } from 'vitest';
import {
  alwaysOnTopItems,
  buildAppMenuTemplate,
  buildTrayTemplate,
  sanitizeSceneMenu,
  sceneSwitchItems,
  soundItem,
} from '../../app/main/menu.js';
import { menuItems, statusLine } from '../../scenes/fishtank/menu.js';

const base = {
  waiting: 3,
  stash: 5,
  stashFull: false,
  canFeed: true,
  fishCount: 2,
  eggs: 0,
  eggReady: false,
  feeding: false,
};
// What the tank reports for a summary, cleaned the way the main process cleans it, then the tray template.
const tankMenu = (summary) =>
  sanitizeSceneMenu({ name: 'Tank', line: statusLine(summary), items: menuItems(summary) });
const tray = (summary, settings, note, h) =>
  buildTrayTemplate(summary && tankMenu(summary), settings, note, h);
const handlers = () => ({ action: vi.fn(), setMode: vi.fn(), quit: vi.fn() });
const labels = (items) => items.filter((i) => i.type !== 'separator').map((i) => i.label);
const find = (items, label) => items.find((i) => i.label === label);

describe('statusLine', () => {
  it('lists what is waiting and what is in the stash', () => {
    expect(statusLine(base)).toBe('3 pellets waiting · 5 in the stash');
    expect(statusLine({ ...base, waiting: 1 })).toBe('1 pellet waiting · 5 in the stash');
    expect(statusLine({ ...base, waiting: 0 })).toBe('5 in the stash');
  });

  it('has no word about hunger or fullness, and says when nothing is left to do', () => {
    expect(statusLine(base)).not.toMatch(/hungry|full/i);
    expect(statusLine({ ...base, waiting: 0, stash: 0 })).toBe('Nothing to do right now');
  });
});

describe('the tray template with the items of the tank', () => {
  it('has the normal items when there is something to do', () => {
    const items = tray(base, { mode: 'desktop' }, null, handlers());
    expect(labels(items)).toEqual([
      '3 pellets waiting · 5 in the stash',
      'Collect pellets',
      'Feed a pellet',
      'Feed everyone',
      'Show in a window',
      'Sound',
      'Settings...',
      'Help',
      'Quit',
    ]);
  });

  it('sends each action through the handlers', () => {
    const h = handlers();
    const items = tray(base, { mode: 'window' }, null, h);
    find(items, 'Collect pellets').click();
    find(items, 'Feed a pellet').click();
    find(items, 'Feed everyone').click();
    find(items, 'Show on desktop').click();
    find(items, 'Quit').click();
    expect(h.action.mock.calls.map((c) => c[0])).toEqual(['collect', 'feed', 'feedEveryone']);
    expect(h.setMode).toHaveBeenCalledWith('desktop');
    expect(h.quit).toHaveBeenCalled();
  });

  it('greys collecting with the reason', () => {
    const full = tray({ ...base, stashFull: true }, { mode: 'window' }, null, handlers());
    expect(find(full, 'Stash is full').enabled).toBe(false);
    const none = tray({ ...base, waiting: 0 }, { mode: 'window' }, null, handlers());
    expect(find(none, 'No pellets waiting').enabled).toBe(false);
  });

  it('greys feeding with the reason: every fish has had its meals, or an empty stash', () => {
    const full = tray({ ...base, canFeed: false }, { mode: 'window' }, null, handlers());
    expect(find(full, 'The fish have eaten enough for today').enabled).toBe(false);
    expect(find(full, 'Feed a pellet')).toBeUndefined();
    const empty = tray({ ...base, stash: 0 }, { mode: 'window' }, null, handlers());
    expect(find(empty, 'No pellets in the stash').enabled).toBe(false);
    expect(find(empty, 'Feed everyone')).toBeUndefined();
  });

  it('offers Stop feeding instead of Feed until full while the loop runs', () => {
    const h = handlers();
    const items = tray({ ...base, feeding: true }, { mode: 'window' }, null, h);
    expect(find(items, 'Feed everyone')).toBeUndefined();
    find(items, 'Stop feeding').click();
    expect(h.action).toHaveBeenCalledWith('stopFeeding');
  });

  it('still offers Stop feeding when the loop has just fed everyone', () => {
    const items = tray(
      { ...base, canFeed: false, feeding: true },
      { mode: 'window' },
      null,
      handlers(),
    );
    expect(find(items, 'Stop feeding')).toBeDefined();
  });

  it('shows Hatch egg only while an egg is waiting', () => {
    expect(find(tray(base, { mode: 'window' }, null, handlers()), 'Hatch egg')).toBeUndefined();
    const h = handlers();
    const items = tray({ ...base, eggs: 1, eggReady: true }, { mode: 'window' }, null, h);
    find(items, 'Hatch egg').click();
    expect(h.action).toHaveBeenCalledWith('hatch');
    const crowded = tray(
      { ...base, eggs: 1, eggReady: false },
      { mode: 'window' },
      null,
      handlers(),
    );
    expect(find(crowded, 'Hatch egg')).toBeUndefined();
    expect(find(crowded, 'An egg is waiting (the tank is full)').enabled).toBe(false);
  });

  it('shows the note under the status line', () => {
    const items = tray(base, { mode: 'window' }, "Couldn't show on the desktop", handlers());
    expect(labels(items)[1]).toBe("Couldn't show on the desktop");
  });

  it('still has the mode switch and Quit when the scene has not answered', () => {
    const items = tray(null, { mode: 'window' }, null, handlers());
    expect(labels(items)).toContain('Show on desktop');
    expect(labels(items)).toContain('Quit');
    expect(find(items, 'Collect pellets')).toBeUndefined(); // nothing from the scene: the host's items only
    expect(labels(items)[0]).toBe('2ndDesktop');
  });
});

describe('the menu when no fish may eat', () => {
  it('says "The fish have eaten enough for today" only once', () => {
    const items = tray(
      { ...base, waiting: 0, stash: 0, canFeed: false },
      { mode: 'window' },
      null,
      handlers(),
    );
    expect(items.filter((i) => i.label === 'The fish have eaten enough for today')).toHaveLength(1);
  });
});

describe('the host items of the tray (V6d: only Sound is a preference there)', () => {
  const build = (settings, extra = {}) => tray(base, settings, null, { ...handlers(), ...extra });
  const help = (items) => find(items, 'Help').submenu;

  it('has no preference but Sound: they are in the Settings window', () => {
    for (const mode of ['window', 'desktop']) {
      const names = labels(build({ mode, canLaunchAtLogin: true }));
      for (const gone of [
        'Always on top',
        'Launch at login',
        'When the desktop is covered',
        'Tell me about updates',
      ]) {
        expect(names).not.toContain(gone);
      }
      expect(names).toContain('Sound');
      expect(names).toContain('Settings...');
    }
  });

  it('puts Sound with the mode switch, then Settings..., Help and Quit in that order', () => {
    const names = labels(build({ mode: 'window' }));
    expect(names.indexOf('Show on desktop') + 1).toBe(names.indexOf('Sound'));
    expect(names.indexOf('Sound')).toBeLessThan(names.indexOf('Settings...'));
    expect(names.indexOf('Settings...') + 1).toBe(names.indexOf('Help'));
    expect(names.indexOf('Help') + 1).toBe(names.indexOf('Quit'));
  });

  it('shows Sound as a checkbox, on unless it was switched off, and sends the new value to setSetting', () => {
    expect(find(build({ mode: 'window' }), 'Sound').checked).toBe(true);
    const calls = [];
    const items = build(
      { mode: 'window', sound: false },
      { setSetting: (key, value) => calls.push([key, value]) },
    );
    expect(find(items, 'Sound').type).toBe('checkbox');
    expect(find(items, 'Sound').checked).toBe(false);
    find(items, 'Sound').click({ checked: true });
    expect(calls).toEqual([['sound', true]]);
    expect(soundItem({}, {}).checked).toBe(true);
  });

  it('opens the Settings window', () => {
    const open = vi.fn();
    find(build({ mode: 'window' }, { openSettings: open }), 'Settings...').click();
    expect(open).toHaveBeenCalledOnce();
  });

  it('has a Help submenu: Check for updates..., Send error report..., Copy diagnostics, About', () => {
    const items = build({ mode: 'window' });
    expect(help(items).map((i) => i.label)).toEqual([
      'Check for updates...',
      'Send error report...',
      'Copy diagnostics',
      'About 2ndDesktop',
    ]);
  });

  it('calls the handlers of Help', () => {
    const calls = [];
    const items = build(
      { mode: 'window' },
      {
        checkForUpdates: () => calls.push('check'),
        sendErrorReport: () => calls.push('send'),
        copyDiagnostics: () => calls.push('copy'),
        about: () => calls.push('about'),
      },
    );
    for (const item of help(items)) item.click();
    expect(calls).toEqual(['check', 'send', 'copy', 'about']);
  });

  it('says Copied for a moment after Copy diagnostics', () => {
    const names = help(build({ mode: 'window', copied: true })).map((i) => i.label);
    expect(names).toContain('Copied');
    expect(names).not.toContain('Copy diagnostics');
  });

  it('shows "Version x is available" only with a version, in words written here, after Help, and opens the download page', () => {
    expect(labels(build({ mode: 'window' })).some((name) => /is available/.test(name))).toBe(false);
    const open = vi.fn();
    const items = build({ mode: 'window', updateVersion: '0.4.0' }, { openDownloadPage: open });
    find(items, 'Version 0.4.0 is available').click();
    expect(open).toHaveBeenCalledOnce();
    const names = labels(items);
    expect(names.indexOf('Version 0.4.0 is available')).toBe(names.indexOf('Help') + 1);
    expect(names.indexOf('Version 0.4.0 is available')).toBeLessThan(names.indexOf('Quit'));
  });
});

describe('Always on top (the Window menu of the macOS menu bar, window mode only)', () => {
  it('is a checkbox in window mode, with the stored value, and sends the new value to setSetting', () => {
    const setSetting = vi.fn();
    const [item] = alwaysOnTopItems({ mode: 'window', alwaysOnTop: true }, { setSetting });
    expect([item.label, item.type, item.checked]).toEqual(['Always on top', 'checkbox', true]);
    item.click({ checked: false });
    expect(setSetting).toHaveBeenCalledWith('alwaysOnTop', false);
    expect(alwaysOnTopItems({ mode: 'window' }, {})[0].checked).toBe(false);
  });

  it('is not there in desktop mode, where there is no window to raise', () => {
    expect(alwaysOnTopItems({ mode: 'desktop' }, {})).toEqual([]);
  });
});

describe('buildAppMenuTemplate (the macOS menu bar)', () => {
  const app = (settings = { mode: 'window' }, handlers = {}, options) =>
    buildAppMenuTemplate(settings, { setMode: vi.fn(), ...handlers }, options);
  const menu = (template, name) => template.find((m) => m.label === name).submenu;

  it('has the application, Edit, scene and Window menus, and nothing else', () => {
    // The Edit menu is a role (its items and Cmd+C, Cmd+V, Cmd+X, Cmd+A, Cmd+Z come from the system), so it has no label.
    const names = (template) => template.map((m) => m.role ?? m.label);
    expect(names(app())).toEqual(['2ndDesktop', 'editMenu', 'Scene', 'Window']);
    expect(names(app(undefined, {}, { sceneName: 'Tank' }))).toEqual([
      '2ndDesktop',
      'editMenu',
      'Tank',
      'Window',
    ]);
  });

  it('has the Edit menu in every mode, so paste works in a text field of a host window', () => {
    for (const mode of ['window', 'desktop']) {
      expect(app({ mode }).some((m) => m.role === 'editMenu')).toBe(true);
    }
  });

  it('gives the application menu About, Settings (Cmd+,), Hide and Quit (Cmd+Q comes from the quit role)', () => {
    const open = vi.fn();
    const items = menu(app({ mode: 'window' }, { openSettings: open }), '2ndDesktop');
    const settings = items.find((i) => i.label === 'Settings...');
    expect(settings.accelerator).toBe('CommandOrControl+,');
    settings.click();
    expect(open).toHaveBeenCalledOnce();
    expect(items.map((i) => i.role ?? i.label).filter(Boolean)).toEqual([
      'About 2ndDesktop',
      'Settings...',
      'hide',
      'hideOthers',
      'unhide',
      'quit',
    ]);
  });

  it('gives the Window menu Minimize and Close (Cmd+M and Cmd+W come from the roles), and in window mode Always on top', () => {
    const window = menu(app(), 'Window');
    expect(window.map((i) => i.role ?? i.label ?? i.type)).toEqual([
      'minimize',
      'close',
      'separator',
      'Always on top',
    ]);
    expect(find(window, 'Always on top').type).toBe('checkbox');
    // The desktop has no window to raise: nothing there, and no separator left over.
    expect(menu(app({ mode: 'desktop' }), 'Window').map((i) => i.role)).toEqual([
      'minimize',
      'close',
    ]);
  });

  it('sends Always on top from the Window menu to setSetting', () => {
    const setSetting = vi.fn();
    const window = menu(app({ mode: 'window' }, { setSetting }), 'Window');
    find(window, 'Always on top').click({ checked: true });
    expect(setSetting).toHaveBeenCalledWith('alwaysOnTop', true);
  });

  it('puts the mode switch, Sound and Help in the scene menu, with About only once (in the application menu)', () => {
    const items = menu(app({ mode: 'window', sound: true }), 'Scene');
    expect(labels(items)).toEqual(['Show on desktop', 'Sound', 'Help']);
    expect(find(items, 'Help').submenu.map((i) => i.label)).toEqual([
      'Check for updates...',
      'Send error report...',
      'Copy diagnostics',
    ]);
    expect(labels(menu(app({ mode: 'desktop' }), 'Scene'))[0]).toBe('Show in a window');
    // No preference but Sound in the menu bar's scene menu; Always on top is in the Window menu.
    const all = labels(items);
    for (const gone of ['Always on top', 'Launch at login', 'Tell me about updates']) {
      expect(all).not.toContain(gone);
    }
  });

  it('calls the handlers', () => {
    const calls = [];
    const template = app(
      { mode: 'window' },
      {
        setMode: (mode) => calls.push(mode),
        about: () => calls.push('about'),
        copyDiagnostics: () => calls.push('copy'),
      },
    );
    find(menu(template, '2ndDesktop'), 'About 2ndDesktop').click();
    find(menu(template, 'Scene'), 'Show on desktop').click();
    find(find(menu(template, 'Scene'), 'Help').submenu, 'Copy diagnostics').click();
    expect(calls).toEqual(['about', 'desktop', 'copy']);
  });

  it('adds Reload and Developer Tools only in a development run', () => {
    expect(app().some((m) => m.label === 'Developer')).toBe(false);
    const dev = app({ mode: 'window' }, {}, { dev: true });
    expect(menu(dev, 'Developer').map((i) => i.role)).toEqual(['reload', 'toggleDevTools']);
  });

  it('is built from the same list as the tray menu, so a new setting appears in both', () => {
    const trayLabels = labels(tray(base, { mode: 'window' }, null, handlers()));
    for (const name of labels(menu(app(), 'Scene')).slice(1)) expect(trayLabels).toContain(name);
  });
});

describe('sanitizeSceneMenu (what the main process lets through from a scene)', () => {
  it('keeps a good menu', () => {
    const menu = sanitizeSceneMenu({
      name: 'Tank',
      line: '2 hungry',
      diagnostics: 'Fish: 2',
      items: [{ id: 'feed', label: 'Feed a pellet' }, { label: 'Everyone is full' }],
    });
    expect(menu).toEqual({
      name: 'Tank',
      line: '2 hungry',
      diagnostics: 'Fish: 2',
      items: [
        { id: 'feed', label: 'Feed a pellet', enabled: true },
        { label: 'Everyone is full', enabled: false },
      ],
    });
  });

  it('cuts labels to 60 plain characters and drops items without a label', () => {
    const menu = sanitizeSceneMenu({
      items: [
        { id: 'a', label: 'x'.repeat(100) },
        { id: 'b', label: '' },
        { id: 'c', label: 'two\nlines' },
        7,
        null,
      ],
    });
    expect(menu.items.map((i) => i.label)).toEqual(['x'.repeat(60), 'two lines']);
  });

  it('drops ids of an odd shape, so the item cannot be chosen', () => {
    const menu = sanitizeSceneMenu({
      items: [
        { id: '../x', label: 'one' },
        { id: 'a'.repeat(41), label: 'two' },
        { id: 3, label: 'three' },
      ],
    });
    expect(menu.items.every((i) => i.id === undefined && i.enabled === false)).toBe(true);
  });

  it('allows at most 12 items and ignores a greyed flag only for items with an id', () => {
    const items = Array.from({ length: 20 }, (_, i) => ({ id: 'a' + i, label: 'item ' + i }));
    expect(sanitizeSceneMenu({ items }).items).toHaveLength(12);
    expect(
      sanitizeSceneMenu({ items: [{ id: 'a', label: 'grey', enabled: false }] }).items[0].enabled,
    ).toBe(false);
  });

  it('returns null for something that is not a menu and survives wrong types', () => {
    expect(sanitizeSceneMenu(null)).toBeNull();
    expect(sanitizeSceneMenu('menu')).toBeNull();
    expect(sanitizeSceneMenu({ items: 'no', line: 5, name: {} })).toEqual({
      name: 'Scene',
      line: null,
      diagnostics: null,
      items: [],
    });
  });
});

describe('the Scenes submenu (work package 7.4)', () => {
  const two = [
    { id: 'fishtank', name: 'Fish tank' },
    { id: 'empty', name: 'Empty' },
  ];

  it('is not there for one scene, so a build with the tank alone looks as before', () => {
    expect(sceneSwitchItems({ scenes: [two[0]], activeScene: 'fishtank' }, {})).toEqual([]);
    expect(sceneSwitchItems({}, {})).toEqual([]);
    const settings = { mode: 'window', scenes: [two[0]], activeScene: 'fishtank' };
    expect(labels(tray(base, settings, null, handlers()))).not.toContain('Scenes');
  });

  it('has one radio item per scene with the running scene checked', () => {
    const [item] = sceneSwitchItems({ scenes: two, activeScene: 'empty' }, {});
    expect(item.label).toBe('Scenes');
    expect(item.submenu.map((i) => [i.label, i.type, i.checked])).toEqual([
      ['Fish tank', 'radio', false],
      ['Empty', 'radio', true],
    ]);
  });

  it('sends the id of the chosen scene to the handler', () => {
    const switchScene = vi.fn();
    const [item] = sceneSwitchItems({ scenes: two, activeScene: 'fishtank' }, { switchScene });
    item.submenu[1].click();
    expect(switchScene).toHaveBeenCalledWith('empty');
  });

  it('sits in the tray menu above the mode switch, and in the scene menu of the macOS menu bar', () => {
    const settings = { mode: 'window', scenes: two, activeScene: 'fishtank' };
    const names = labels(tray(base, settings, null, handlers()));
    expect(names.indexOf('Scenes')).toBeGreaterThan(-1);
    expect(names.indexOf('Scenes')).toBeLessThan(names.indexOf('Show on desktop'));
    const bar = buildAppMenuTemplate(settings, { setMode: vi.fn() });
    expect(labels(bar.find((m) => m.label === 'Scene').submenu)[0]).toBe('Scenes');
  });
});

describe('the weather lines of the tray (V8)', () => {
  const settings = { mode: 'window', scenes: [], sound: true };
  const withWeather = (state) =>
    tray(base, { ...settings, weather: { state, place: 'Atlanta, GA' } }, null, handlers());

  it('has none for a scene that does not read the weather (the fish tank)', () => {
    const items = labels(tray(base, settings, null, handlers()));
    expect(items.join('|')).not.toMatch(/weather/i);
  });

  it('offers "Use live weather..." while it is simulated, which calls the host back', () => {
    const h = { ...handlers(), useLiveWeather: vi.fn() };
    const items = tray(base, { ...settings, weather: { state: 'simulated', place: 'x' } }, null, h);
    find(items, 'Use live weather...').click();
    expect(h.useLiveWeather).toHaveBeenCalledTimes(1);
  });

  it('says what is shown once it is allowed, and offers no button to ask again', () => {
    expect(find(withWeather('live'), 'Live weather for Atlanta, GA')).toMatchObject({
      enabled: false,
    });
    expect(find(withWeather('live'), 'Use live weather...')).toBeUndefined();
    expect(labels(withWeather('waiting')).join('|')).toMatch(/Live weather is on, no answer yet/);
    expect(labels(withWeather('never')).join('|')).toMatch(/Simulated weather/);
    expect(find(withWeather('never'), 'Use live weather...')).toBeUndefined();
  });

  it('sits with the scene lines, before the scene switch and the mode item', () => {
    const items = labels(withWeather('simulated'));
    expect(items.indexOf('Use live weather...')).toBeLessThan(items.indexOf('Show on desktop'));
    expect(items.indexOf('Use live weather...')).toBeGreaterThan(0);
  });
});
