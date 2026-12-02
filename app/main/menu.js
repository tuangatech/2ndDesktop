// The tray menu as a pure function: the scene gives a status line and its items, so the menu is always current and nothing
// updates in the background. Since v0.3 (V6d, docs/platform/01 sections 10.1 and 11.1) the tray holds no preference except
// Sound (the quick mute): Always on top, Launch at login, When the desktop is covered and Tell me about updates are in the
// Settings window, which the tray opens. `settingsItems` is the one list of the host's tail (Settings..., Help, the update
// notice) shared by the tray menu and the scene menu of the macOS menu bar.

import { PRODUCT_NAME } from './product.js';
import { weatherMenuItems } from './weather/allowance.js';

const MAX_LABEL = 60;
const MAX_ITEMS = 12;
const ID_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;

/**
 * Cleans what a scene reported before it reaches a menu: plain text of at most 60 characters, ids of a safe shape,
 * at most 12 items. Anything that does not fit is dropped; nothing here can throw.
 * @param {unknown} raw  `{name, line, diagnostics, items}` from the renderer
 * @returns {{name: string, line: string|null, diagnostics: string|null, items: {id?: string, label: string, enabled: boolean}[]}|null}
 */
export function sanitizeSceneMenu(raw) {
  if (!raw || typeof raw !== 'object') return null;
  // Plain text: control characters (newlines, escapes) become spaces.
  const plain = (value, max) =>
    typeof value === 'string'
      ? Array.from(value, (c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? ' ' : c))
          .join('')
          .trim()
          .slice(0, max)
      : '';
  const text = (value) => plain(value, MAX_LABEL);
  const items = [];
  for (const item of Array.isArray(raw.items) ? raw.items : []) {
    if (items.length >= MAX_ITEMS) break;
    const label = text(item?.label);
    if (!label) continue;
    const id = typeof item.id === 'string' && ID_PATTERN.test(item.id) ? item.id : undefined;
    items.push({ ...(id ? { id } : {}), label, enabled: Boolean(id) && item.enabled !== false });
  }
  return {
    name: text(raw.name) || 'Scene',
    line: text(raw.line) || null,
    diagnostics: plain(raw.diagnostics, 200) || null,
    items,
  };
}

/**
 * Sound: the quick mute, the one preference that stays in the tray and the menu bar (for when a call starts; everything
 * else is in the Settings window, 11.1).
 * @param {{sound?: boolean}} settings
 * @param {{setSetting?: (key: string, value: boolean) => void}} handlers
 */
export function soundItem(settings, handlers) {
  return {
    label: 'Sound',
    type: 'checkbox',
    checked: settings.sound !== false,
    click: (item) => handlers.setSetting?.('sound', item.checked),
  };
}

/**
 * Always on top, for the Window menu of the macOS menu bar, where Mac users look for it (window mode only: the desktop
 * has no window to raise). On Windows it is in the Settings window only.
 * @param {{mode?: string, alwaysOnTop?: boolean}} settings
 * @param {{setSetting?: (key: string, value: boolean) => void}} handlers
 * @returns {object[]}  zero or one menu items
 */
export function alwaysOnTopItems(settings, handlers) {
  if (settings.mode === 'desktop') return [];
  return [
    {
      label: 'Always on top',
      type: 'checkbox',
      checked: Boolean(settings.alwaysOnTop),
      click: (item) => handlers.setSetting?.('alwaysOnTop', item.checked),
    },
  ];
}

/**
 * The host's tail of the menu: Settings... (the tray only), Help (Check for updates..., Send error report..., Copy
 * diagnostics, About) and, when a newer version is known, the update notice.
 * @param {{copied?: boolean, updateVersion?: string|null}} settings
 * @param {{copyDiagnostics?: () => void, about?: () => void, checkForUpdates?: () => void,
 *          sendErrorReport?: () => void, openSettings?: () => void, openDownloadPage?: () => void}} handlers
 * @param {{withAbout?: boolean, withSettings?: boolean}} [options]  the macOS menu bar has About and Settings in the
 *        application menu instead (Cmd+,), so it leaves both out here
 */
export function settingsItems(settings, handlers, { withAbout = true, withSettings = true } = {}) {
  const items = withSettings
    ? [{ label: 'Settings...', click: () => handlers.openSettings?.() }]
    : [];
  items.push({
    label: 'Help',
    submenu: [
      { label: 'Check for updates...', click: () => handlers.checkForUpdates?.() },
      { label: 'Send error report...', click: () => handlers.sendErrorReport?.() },
      {
        label: settings.copied ? 'Copied' : 'Copy diagnostics',
        click: () => handlers.copyDiagnostics?.(),
      },
      ...(withAbout ? [{ label: `About ${PRODUCT_NAME}`, click: () => handlers.about?.() }] : []),
    ],
  });
  // The notice: only a version number from the update file, in words written here; it opens the download page.
  if (settings.updateVersion) {
    items.push({
      label: `Version ${settings.updateVersion} is available`,
      click: () => handlers.openDownloadPage?.(),
    });
  }
  return items;
}

/**
 * The Scenes submenu: one radio item per scene the player may have, the running one checked. It is shown only when
 * there are two or more, so a build with the tank alone looks as it did before the scenes were switchable.
 * @param {{scenes?: {id: string, name: string}[], activeScene?: string}} settings
 * @param {{switchScene?: (id: string) => void}} handlers
 * @returns {object[]}  zero or one menu items
 */
export function sceneSwitchItems(settings, handlers) {
  const scenes = settings.scenes ?? [];
  if (scenes.length < 2) return [];
  return [
    {
      label: 'Scenes',
      submenu: scenes.map((scene) => ({
        label: scene.name,
        type: 'radio',
        checked: scene.id === settings.activeScene,
        click: () => handlers.switchScene?.(scene.id),
      })),
    },
  ];
}

/**
 * @param {ReturnType<typeof sanitizeSceneMenu>} sceneMenu  what the scene reported when the menu opened, or null
 * @param {Parameters<typeof settingsItems>[0] & Parameters<typeof sceneSwitchItems>[0] & {mode: 'desktop'|'window',
 *          weather?: {state: 'live'|'waiting'|'simulated'|'never', place: string}|null}} settings  `weather`: only for a scene that reads it
 * @param {string|null} note  a one-line note, for example the desktop fallback message
 * @param {Parameters<typeof settingsItems>[1] & Parameters<typeof sceneSwitchItems>[1] & {action: (id: string) => void,
 *          setMode: (mode: string) => void, quit: () => void}} handlers
 */
export function buildTrayTemplate(sceneMenu, settings, note, handlers) {
  const items = [{ label: sceneMenu?.line ?? PRODUCT_NAME, enabled: false }];
  if (note) items.push({ label: note, enabled: false });
  items.push({ type: 'separator' });
  for (const item of sceneMenu?.items ?? []) {
    items.push(
      item.id
        ? { label: item.label, click: () => handlers.action(item.id), enabled: item.enabled }
        : { label: item.label, enabled: false },
    );
  }
  // A scene that reads the weather: what it shows (live or simulated), or the item that asks for the live weather (V8).
  if (settings.weather) {
    items.push(
      ...weatherMenuItems(settings.weather.state, settings.weather.place, () =>
        handlers.useLiveWeather?.(),
      ),
    );
  }
  const switchItems = sceneSwitchItems(settings, handlers);
  items.push(
    { type: 'separator' },
    ...switchItems,
    settings.mode === 'desktop'
      ? { label: 'Show in a window', click: () => handlers.setMode('window') }
      : { label: 'Show on desktop', click: () => handlers.setMode('desktop') },
    soundItem(settings, handlers),
    { type: 'separator' },
    ...settingsItems(settings, handlers),
    { type: 'separator' },
    { label: 'Quit', click: () => handlers.quit() },
  );
  return items;
}

/**
 * The macOS menu bar: the application menu with About, Hide and Cmd+Q, the Edit menu (copy and paste in the text fields of
 * host windows), a menu named after the scene with the mode
 * switch, Sound and Help, and a Window menu with Cmd+M, Cmd+W and, in window mode, Always on top. It is drawn in window mode only. In desktop
 * mode the Dock icon is hidden (the accessory activation policy), so the app has no menu bar even while a host window is open,
 * but the key equivalents of this menu still work in the window that has the keyboard (Cmd+W, Cmd+V and Cmd+A were measured on a
 * built app, M-26; Cmd+, with a window open in W-113; the other keys of the Edit menu go the same way). Windows has no menu bar.
 * Electron's default menu is not used, because it carries Reload and Developer Tools.
 * @param {Parameters<typeof settingsItems>[0] & Parameters<typeof alwaysOnTopItems>[0] & {mode: 'desktop'|'window'}} settings
 * @param {Parameters<typeof settingsItems>[1] & {setMode: (mode: string) => void}} handlers
 * @param {{dev?: boolean, sceneName?: string|null}} [options]  a development run adds a Developer menu; the second
 *        menu is named after the scene (from its scene.json)
 */
export function buildAppMenuTemplate(settings, handlers, { dev = false, sceneName = null } = {}) {
  const template = [
    {
      label: PRODUCT_NAME,
      submenu: [
        { label: `About ${PRODUCT_NAME}`, click: () => handlers.about?.() },
        { type: 'separator' },
        {
          label: 'Settings...',
          accelerator: 'CommandOrControl+,',
          click: () => handlers.openSettings?.(),
        },
        { type: 'separator' },
        { role: 'hide', label: `Hide ${PRODUCT_NAME}` },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit', label: `Quit ${PRODUCT_NAME}` },
      ],
    },
    // Without an Edit menu Cmd+C, Cmd+V, Cmd+X, Cmd+A and Cmd+Z do nothing in a text field of a host window (a typed
    // city, "What happened?"). In desktop mode the menu bar is not drawn, but the shortcuts of this menu still work in that window.
    { role: 'editMenu' },
    {
      label: sceneName ?? 'Scene',
      submenu: [
        ...sceneSwitchItems(settings, handlers),
        settings.mode === 'desktop'
          ? { label: 'Show in a window', click: () => handlers.setMode('window') }
          : { label: 'Show on desktop', click: () => handlers.setMode('desktop') },
        soundItem(settings, handlers),
        { type: 'separator' },
        ...settingsItems(settings, handlers, { withAbout: false, withSettings: false }),
      ],
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'close', label: 'Close Window' },
        ...(settings.mode === 'desktop' ? [] : [{ type: 'separator' }]),
        ...alwaysOnTopItems(settings, handlers),
      ],
    },
  ];
  if (dev) {
    template.push({
      label: 'Developer',
      submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }],
    });
  }
  return template;
}
