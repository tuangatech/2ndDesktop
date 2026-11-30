// The tray menu as a pure function: the scene gives a status line and its items
//, so the menu is always current and nothing updates in the background. `settingsItems` is the one
// list of settings items shared by the tray menu and the gear menu of the window; Phase 2 adds Reduced
// effects and Day/night lighting there.

import { WHEN_COVERED, WHEN_COVERED_LABELS, normalizeWhenCovered } from './cover-policy.js';
import { PRODUCT_NAME } from './product.js';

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
 * "When the desktop is covered" (docs/platform/01 section 7.1): a submenu of three radio items. Desktop mode only,
 * because that is the only mode with a cover check; a window that is minimised or hidden always pauses.
 * @param {{mode?: string, whenCovered?: string}} settings
 * @param {{setWhenCovered?: (word: string) => void}} handlers
 * @returns {object[]}  zero or one menu items
 */
export function whenCoveredItems(settings, handlers) {
  if (settings.mode !== 'desktop') return [];
  const current = normalizeWhenCovered(settings.whenCovered);
  return [
    {
      label: 'When the desktop is covered',
      submenu: WHEN_COVERED.map((word) => ({
        label: WHEN_COVERED_LABELS[word],
        type: 'radio',
        checked: word === current,
        click: () => handlers.setWhenCovered?.(word),
      })),
    },
  ];
}

/**
 * The settings items: Settings... (the tray only), Always on top (window mode only), Launch at login, Sound, When the desktop is covered
 * (desktop mode only), Tell me about updates, the update notice (when a newer version is known), Copy diagnostics,
 * Check for updates..., Send error report..., About.
 * @param {{mode?: string, alwaysOnTop?: boolean, sound?: boolean, launchAtLogin?: boolean,
 *          canLaunchAtLogin?: boolean, copied?: boolean, whenCovered?: string, updateCheck?: boolean,
 *          updateVersion?: string|null}} settings
 * @param {{setSetting?: (key: string, value: boolean) => void, setWhenCovered?: (word: string) => void,
 *          copyDiagnostics?: () => void, about?: () => void, checkForUpdates?: () => void,
 *          sendErrorReport?: () => void, openSettings?: () => void, openDownloadPage?: () => void}} handlers
 * @param {{withAbout?: boolean, withSettings?: boolean}} [options]  the macOS menu bar has About and Settings in the
 *        application menu instead (Cmd+,), so it leaves both out here
 */
export function settingsItems(settings, handlers, { withAbout = true, withSettings = true } = {}) {
  const items = withSettings
    ? [{ label: 'Settings...', click: () => handlers.openSettings?.() }]
    : [];
  if (settings.mode !== 'desktop') {
    items.push({
      label: 'Always on top',
      type: 'checkbox',
      checked: Boolean(settings.alwaysOnTop),
      click: (item) => handlers.setSetting?.('alwaysOnTop', item.checked),
    });
  }
  items.push(
    {
      // Only an installed app may register itself to start at login; a development run never does.
      label:
        settings.canLaunchAtLogin === false
          ? 'Launch at login (installed app only)'
          : 'Launch at login',
      type: 'checkbox',
      checked: Boolean(settings.launchAtLogin),
      enabled: settings.canLaunchAtLogin !== false,
      click: (item) => handlers.setSetting?.('launchAtLogin', item.checked),
    },
    {
      label: 'Sound',
      type: 'checkbox',
      checked: settings.sound !== false,
      click: (item) => handlers.setSetting?.('sound', item.checked),
    },
    ...whenCoveredItems(settings, handlers),
    {
      // The daily check and the notice below; "Check for updates..." works whatever this says. Like the other
      // preferences here it moves to the Settings window (v0.3 V5).
      label: 'Tell me about updates',
      type: 'checkbox',
      checked: settings.updateCheck !== false,
      click: (item) => handlers.setSetting?.('updateCheck', item.checked),
    },
    { type: 'separator' },
    // The notice: only a version number from the update file, in words written here; it opens the download page.
    ...(settings.updateVersion
      ? [
          {
            label: `Version ${settings.updateVersion} is available`,
            click: () => handlers.openDownloadPage?.(),
          },
        ]
      : []),
    {
      label: settings.copied ? 'Copied' : 'Copy diagnostics',
      click: () => handlers.copyDiagnostics?.(),
    },
    { label: 'Check for updates...', click: () => handlers.checkForUpdates?.() },
    { label: 'Send error report...', click: () => handlers.sendErrorReport?.() },
  );
  if (withAbout) items.push({ label: `About ${PRODUCT_NAME}`, click: () => handlers.about?.() });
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
 * @param {Parameters<typeof settingsItems>[0] & Parameters<typeof sceneSwitchItems>[0] & {mode: 'desktop'|'window'}} settings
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
  const switchItems = sceneSwitchItems(settings, handlers);
  items.push(
    { type: 'separator' },
    ...switchItems,
    settings.mode === 'desktop'
      ? { label: 'Show in a window', click: () => handlers.setMode('window') }
      : { label: 'Show on desktop', click: () => handlers.setMode('desktop') },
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
 * switch and the shared settings items, and a Window menu with Cmd+M and Cmd+W. It is visible in window mode, and in desktop
 * mode while a host window or box is open (the app is the front app then; otherwise the Dock icon is hidden and it never is). Windows has no menu bar.
 * Electron's default menu is not used, because it carries Reload and Developer Tools.
 * @param {Parameters<typeof settingsItems>[0] & {mode: 'desktop'|'window'}} settings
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
    // city, "What happened?"). The menu bar is the app's while such a window is in front, in desktop mode too.
    { role: 'editMenu' },
    {
      label: sceneName ?? 'Scene',
      submenu: [
        ...sceneSwitchItems(settings, handlers),
        settings.mode === 'desktop'
          ? { label: 'Show in a window', click: () => handlers.setMode('window') }
          : { label: 'Show on desktop', click: () => handlers.setMode('desktop') },
        { type: 'separator' },
        ...settingsItems(settings, handlers, { withAbout: false, withSettings: false }),
      ],
    },
    {
      label: 'Window',
      submenu: [{ role: 'minimize' }, { role: 'close', label: 'Close Window' }],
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
