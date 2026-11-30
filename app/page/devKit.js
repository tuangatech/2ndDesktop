// The dev kit panel (docs/platform/01 section 12, work package 8.4): what a person needs to look at ANY scene in a window
// without waiting or resizing by hand. It is a tool and not part of the product: shown only in window mode with
// DESKTOP2_DEV=1 (`npm run dev:scene -- <id>` sets it). It never touches the scene itself, only what the host gives it:
//   - the clock (`host.clock`): a date and time, jumps, a speed. A scene that changes with the time of day or the
//     season is looked at in seconds. After a jump forward the scene gets `resume(gap)` as after a pause, and an update;
//   - the window shape: the stage is cut to an aspect ratio (3:2, 16:9, 21:9, a square, a portrait) inside the window, so
//     `resize()` is called with the sizes a scene will meet on real desktops;
//   - a pause, as if the desktop were covered (`setVisible(false)`, and `resume` on the way back).
//   - the world (`host.world.preview`, v0.3 V6b): the season (a name or a month), the weather (a kind and a temperature) and the
//     place, for any scene that reads the world. They are the same pins as "Try it" in the Settings window, so the two agree;
//     the time of day is the clock's.
// Not here yet: the live weather and the data kinds (v0.3, with the connector), the scene's own manifest options (the Settings
// window, opened from the menu, draws them), the power state, desktop-mode input (`DESKTOP2_TEST_RENDER_MODE=desktop` with
// `DESKTOP2_TEST=1` draws the desktop scene in a window).

import { DEFAULT_PLACE } from './place.js';
import { PREVIEW_PLACES, PREVIEW_TEMPERATURES } from './world/preview.js';
import { SEASONS } from './world/season.js';
import { KINDS } from './world/weather.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const SHAPES = [
  { id: 'fill', label: 'Fill the window', ratio: null },
  { id: '3:2', label: '3:2', ratio: 3 / 2 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '21:9', label: '21:9 (ultrawide)', ratio: 21 / 9 },
  { id: '1:1', label: '1:1 (square)', ratio: 1 },
  { id: '9:16', label: '9:16 (portrait)', ratio: 9 / 16 },
];
export const JUMPS = [
  ['-1 d', -DAY],
  ['+1 h', HOUR],
  ['+6 h', 6 * HOUR],
  ['+1 d', DAY],
  ['+7 d', 7 * DAY],
  ['+30 d', 30 * DAY],
];
export const SPEEDS = [1, 60, 600, 3600];
export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const capital = (word) => word[0].toUpperCase() + word.slice(1);

/**
 * The choices of the World panel, by what each select pins: a value ('' is "live or simulated") and its label.
 * @returns {Record<'season'|'kind'|'temperatureC'|'place', {value: string, label: string}[]>}
 */
export function worldChoices() {
  const live = { value: '', label: 'Live or simulated' };
  return {
    season: [
      live,
      ...SEASONS.map((name) => ({ value: name, label: capital(name) })),
      ...MONTHS.map((name, i) => ({ value: `m${i + 1}`, label: name })),
    ],
    kind: [live, ...KINDS.map((name) => ({ value: name, label: capital(name) }))],
    temperatureC: [
      live,
      ...PREVIEW_TEMPERATURES.map((degrees) => ({
        value: String(degrees),
        label: `${degrees} °C`,
      })),
    ],
    place: [
      { value: '', label: `${DEFAULT_PLACE.name} (default)` },
      ...PREVIEW_PLACES.map((place) => ({ value: place.id, label: place.name })),
    ],
  };
}

/** The patch of `host.world.preview.set` for a choice of the panel. */
export function worldPatch(field, value) {
  if (value === '') return { [field]: null };
  if (field === 'season') {
    if (/^m\d+$/.test(value)) return { season: { month: Number(value.slice(1)) } };
    if (/^d\d+$/.test(value)) return { season: { dayOfYear: Number(value.slice(1)) } };
    return { season: value };
  }
  if (field === 'temperatureC') return { temperatureC: Number(value) };
  return { [field]: value };
}

/** The value each select shows for what is pinned now (`host.world.preview.active`, or null); `d20` is the 20th day of the year. */
export function worldValues(active) {
  const season = active?.season;
  return {
    season:
      typeof season === 'string'
        ? season
        : season && 'month' in season
          ? `m${season.month}`
          : season
            ? `d${season.dayOfYear}`
            : '',
    kind: active?.kind ?? '',
    temperatureC: active?.temperatureC === undefined ? '' : String(active.temperatureC),
    place: active?.place ?? '',
  };
}

/** A window narrower than this (css px) starts with the panel closed; the click on "dev kit" opens it. */
export const COLLAPSE_BELOW = 700;

/**
 * The biggest rectangle of a shape that fits in the viewport.
 * @param {number|null} ratio  width / height, or null to fill the viewport
 * @returns {{width: number, height: number}}
 */
export function fitShape(ratio, viewportWidth, viewportHeight) {
  if (!ratio) return { width: viewportWidth, height: viewportHeight };
  const width = Math.min(viewportWidth, viewportHeight * ratio);
  return { width: Math.floor(width), height: Math.floor(width / ratio) };
}

const two = (n) => String(n).padStart(2, '0');

/** The value of an `<input type="datetime-local">` for a time (local time, to the minute). */
export function toLocalInput(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** The time of such a value, or NaN. */
export const fromLocalInput = (text) => new Date(text).getTime();

/**
 * @param {{app: import('pixi.js').Application, stage: HTMLElement,
 *          clock: ReturnType<typeof import('./clock.js').createClock>,
 *          world: import('./host.js').SceneHost['world'],
 *          onJump: (deltaMs: number) => void, setPaused: (paused: boolean) => void}} options
 */
export function createDevKit({ app, stage, clock, world, onJump, setPaused }) {
  let shape = SHAPES[0];

  const panel = document.createElement('div');
  panel.id = 'devkit';
  const head = document.createElement('button');
  head.type = 'button';
  head.className = 'head';
  head.textContent = 'dev kit';
  const body = document.createElement('div');
  body.className = 'body';
  head.addEventListener('click', () => body.classList.toggle('hidden'));
  // The window of a run is small (480 x 320): open, the panel would cover half of it and the scene's own buttons.
  if (window.innerWidth < COLLAPSE_BELOW) body.classList.add('hidden');
  panel.append(head, body);

  const row = (...children) => {
    const el = document.createElement('div');
    el.append(...children);
    body.append(el);
    return el;
  };
  const text = (value) => {
    const el = document.createElement('span');
    el.textContent = value;
    return el;
  };
  const button = (label, onClick, title) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (title) b.title = title;
    b.addEventListener('click', onClick);
    return b;
  };

  // The clock.
  const clockLabel = document.createElement('span');
  clockLabel.className = 'clock';
  const input = document.createElement('input');
  input.type = 'datetime-local';
  input.ariaLabel = 'Set the clock';
  const refresh = () => {
    clockLabel.textContent = `${new Date(clock.now()).toLocaleString()}${clock.speed === 1 ? '' : `  x${clock.speed}`}`;
  };
  const moved = (delta) => {
    refresh();
    input.value = toLocalInput(clock.now());
    onJump(delta);
  };
  input.addEventListener('change', () => {
    const time = fromLocalInput(input.value);
    if (!Number.isFinite(time)) return;
    const delta = time - clock.now();
    clock.set(time);
    moved(delta);
  });
  row(text('clock '), clockLabel);
  row(input);
  row(
    ...JUMPS.map(([label, ms]) =>
      button(label, () => {
        clock.jump(ms);
        moved(ms);
      }),
    ),
  );
  const speed = document.createElement('select');
  speed.ariaLabel = 'Clock speed';
  for (const value of SPEEDS) speed.append(new Option(`x${value}`, String(value)));
  speed.addEventListener('change', () => {
    clock.setSpeed(Number(speed.value));
    refresh();
  });
  row(
    text('speed '),
    speed,
    button('now', () => {
      const delta = Date.now() - clock.now();
      clock.reset();
      speed.value = '1';
      moved(delta);
    }),
  );

  // The shape of the stage.
  const size = () => {
    if (!shape.ratio) return null;
    const { width, height } = fitShape(shape.ratio, innerWidth, innerHeight);
    return [width, height];
  };
  const applyShape = () => {
    const box = size();
    if (!box) {
      stage.style.cssText = '';
      app.resizeTo = window;
    } else {
      // At the top left, so a pointer position in the page is a position on the stage.
      stage.style.cssText = `inset:auto;left:0;top:0;right:auto;bottom:auto;width:${box[0]}px;height:${box[1]}px;outline:1px dashed rgba(255,255,255,0.5)`;
      app.resizeTo = stage;
    }
    app.resize();
  };
  const shapes = document.createElement('select');
  shapes.ariaLabel = 'Window shape';
  for (const s of SHAPES) shapes.append(new Option(s.label, s.id));
  shapes.addEventListener('change', () => {
    shape = SHAPES.find((s) => s.id === shapes.value) ?? SHAPES[0];
    applyShape();
  });
  addEventListener('resize', () => {
    if (shape.ratio) applyShape();
  });
  row(text('shape '), shapes);

  // A pause, as if the desktop were covered.
  const pause = document.createElement('input');
  pause.type = 'checkbox';
  pause.addEventListener('change', () => setPaused(pause.checked));
  const pauseLabel = document.createElement('label');
  pauseLabel.append(pause, text(' paused (as if covered)'));
  row(pauseLabel);

  // The world: what `host.world.preview` pins. Each select pins its own field; "Clear" lets go of all of them. What Settings
  // "Try it" or a scene's own code pins shows here too (the panel looks again every half second).
  const choices = worldChoices();
  const worldSelects = {};
  const worldLabels = {
    season: 'season',
    kind: 'weather',
    temperatureC: 'temperature',
    place: 'place',
  };
  for (const field of Object.keys(choices)) {
    const select = document.createElement('select');
    select.ariaLabel = `World ${worldLabels[field]}`;
    for (const choice of choices[field]) select.append(new Option(choice.label, choice.value));
    select.addEventListener('change', () => {
      try {
        world.preview.set(worldPatch(field, select.value));
      } catch (error) {
        console.warn(`dev kit: ${error.message}`);
      }
      syncWorld();
    });
    worldSelects[field] = select;
    row(text(`${worldLabels[field]} `), select);
  }
  row(
    button(
      'clear the world',
      () => {
        world.preview.clear();
        syncWorld();
      },
      'Let go of every pin',
    ),
  );
  let worldSeen;
  function syncWorld() {
    const active = world.preview.active;
    if (active === worldSeen) return;
    worldSeen = active;
    const values = worldValues(active);
    for (const [field, select] of Object.entries(worldSelects)) {
      // A pin the panel has no choice for (a day of the year, 31 degrees: set by a scene's own code) gets one of its own.
      if (![...select.options].some((o) => o.value === values[field])) {
        select.append(new Option(`${values[field]} (set elsewhere)`, values[field]));
      }
      select.value = values[field];
    }
  }

  input.value = toLocalInput(clock.now());
  refresh();
  syncWorld();
  const timer = setInterval(() => {
    refresh();
    syncWorld();
  }, 500);
  document.body.append(panel);
  return {
    panel,
    /** The size of the stage in CSS pixels while a shape is chosen, otherwise null (the whole window). */
    size,
    destroy() {
      clearInterval(timer);
      panel.remove();
    },
  };
}
