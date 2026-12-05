import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkOptions,
  ownCalendarOf,
  cleanText,
  createSceneOptionState,
  defaultOptions,
  describeOptions,
  normalizeValue,
  resolveOptions,
  validValue,
} from '../../app/main/scene-options.js';
import { checkManifest, readSceneManifests } from '../../app/main/scene-registry.js';

// The `options` of a scene.json (docs/platform/01 section 11.2): the rules, the values a scene sees, and a change.
const GOOD = [
  { id: 'birds', type: 'toggle', label: 'Birds', default: true },
  {
    id: 'seasons',
    type: 'choice',
    label: 'Seasons',
    values: [
      { value: 'calendar', label: 'Calendar' },
      { value: 'fast', label: 'Fast (a month a day)' },
    ],
    default: 'calendar',
  },
  { id: 'fish', type: 'number', label: 'Fish', min: 3, max: 12, step: 3, unit: 'fish', default: 6 },
  {
    id: 'density',
    type: 'number',
    label: 'Crowd',
    values: [{ value: 0, label: 'Off' }, 4, 8, 12],
    default: 8,
  },
  {
    id: 'greeting',
    type: 'text',
    label: 'Greeting',
    maxLength: 12,
    suggestions: ['Hello'],
    default: '',
  },
  {
    id: 'previewSeason',
    type: 'choice',
    label: 'Preview season',
    session: true,
    values: ['off', 'spring', 'summer'],
    default: 'off',
  },
  {
    id: 'layout',
    type: 'choice',
    label: 'Layout',
    applies: 'reload',
    values: ['a', 'b'],
    default: 'a',
  },
];

const withOption = (patch) => [{ ...GOOD[0], ...patch }];
const problemsOf = (list) => checkOptions(list).join(' | ');

describe('checkOptions', () => {
  it('accepts one option of each type, the session one and the one that reloads', () => {
    expect(checkOptions(GOOD)).toEqual([]);
    expect(checkOptions([])).toEqual([]);
  });

  it('accepts the options of the scenes in the repository and of the template', () => {
    const root = path.join(import.meta.dirname, '..', '..');
    const { scenes, rejected } = readSceneManifests(path.join(root, 'scenes'));
    expect(rejected).toEqual([]);
    const template = JSON.parse(
      fs.readFileSync(path.join(root, 'templates', 'scene', 'scene.json'), 'utf8'),
    );
    for (const manifest of [...scenes, template]) {
      expect(checkOptions(manifest.options ?? []), manifest.id).toEqual([]);
    }
    // The template shows one option of each type that a scene is likely to use.
    expect(template.options.map((option) => option.type).sort()).toEqual([
      'choice',
      'number',
      'text',
      'toggle',
    ]);
  });

  it('refuses a list that is not a list, and more than 12 options', () => {
    for (const bad of [null, {}, 'x', 3])
      expect(checkOptions(bad)).toEqual(['options must be a list']);
    const many = Array.from({ length: 13 }, (_, i) => ({ ...GOOD[0], id: `option${i}` }));
    expect(problemsOf(many)).toContain('at most 12');
    expect(checkOptions(many.slice(0, 12))).toEqual([]);
  });

  it('refuses a bad id, a repeated id and an unknown type', () => {
    for (const id of ['', 'Birds', '1birds', 'preview-season', 'a'.repeat(33), 7, undefined]) {
      expect(problemsOf(withOption({ id })), String(id)).toContain('id must be');
    }
    expect(problemsOf([GOOD[0], GOOD[0]])).toContain('listed twice');
    expect(problemsOf(withOption({ type: 'city' }))).toContain('type must be one of');
    expect(problemsOf([null])).toContain('is not an object');
  });

  it('refuses an id that every object already has, so it never shadows a method', () => {
    for (const id of [
      'toString',
      'valueOf',
      'constructor',
      'hasOwnProperty',
      'isPrototypeOf',
      'toLocaleString',
      'propertyIsEnumerable',
    ]) {
      expect(problemsOf(withOption({ id })), id).toContain('a name every object already has');
    }
    expect(checkOptions(withOption({ id: 'toStringMode' }))).toEqual([]);
  });

  it('refuses a bad label or description (plain text, no &)', () => {
    for (const label of ['', ' ', 'a & b', 'x'.repeat(41), 'line\nbreak', 5]) {
      expect(problemsOf(withOption({ label })), String(label)).toContain('label must be');
    }
    expect(problemsOf(withOption({ description: 'x'.repeat(141) }))).toContain('description');
    expect(problemsOf(withOption({ description: 'one\ntwo' }))).toContain('description');
    expect(checkOptions(withOption({ description: 'x'.repeat(140) }))).toEqual([]);
  });

  it('needs a default of the right kind for every type', () => {
    const noDefault = { id: 'birds', type: 'toggle', label: 'Birds' };
    expect(problemsOf([noDefault])).toContain('default is required');
    expect(problemsOf(withOption({ default: 'yes' }))).toContain('the default is not valid');
    expect(problemsOf([{ ...GOOD[1], default: 'weekly' }])).toContain('the default is not valid');
    expect(problemsOf([{ ...GOOD[2], default: 4 }])).toContain('the default is not valid'); // off the step
    expect(problemsOf([{ ...GOOD[2], default: 15 }])).toContain('the default is not valid');
    expect(problemsOf([{ ...GOOD[3], default: 5 }])).toContain('the default is not valid'); // not in the list
    expect(problemsOf([{ ...GOOD[4], default: 'x'.repeat(13) }])).toContain(
      'the default is not valid',
    );
  });

  it('checks the values of a choice: 2 to 12, no repeat, plain text, a good label', () => {
    expect(problemsOf([{ ...GOOD[1], values: ['one'], default: 'one' }])).toContain('2 to 12');
    const thirteen = Array.from({ length: 13 }, (_, i) => `v${i}`);
    expect(problemsOf([{ ...GOOD[1], values: thirteen, default: 'v0' }])).toContain('2 to 12');
    expect(problemsOf([{ ...GOOD[1], values: ['a', 'a'], default: 'a' }])).toContain(
      'listed twice',
    );
    expect(problemsOf([{ ...GOOD[1], values: ['a', 5], default: 'a' }])).toContain('a plain text');
    expect(
      problemsOf([{ ...GOOD[1], values: ['a', { value: 'b', label: 'x & y' }], default: 'a' }]),
    ).toContain('the label of "b"');
    expect(problemsOf([{ ...GOOD[1], values: 'ab', default: 'a' }])).toContain('2 to 12');
  });

  it('checks a number: whole limits, a step, a unit, or a fixed list of whole numbers', () => {
    const number = GOOD[2];
    expect(problemsOf([{ ...number, min: undefined }])).toContain('min and max are required');
    expect(problemsOf([{ ...number, min: 1.5 }])).toContain('whole numbers');
    expect(problemsOf([{ ...number, max: 3 }])).toContain('min below max');
    expect(problemsOf([{ ...number, step: 0 }])).toContain('step must be');
    expect(problemsOf([{ ...number, step: 1.5 }])).toContain('step must be');
    expect(problemsOf([{ ...number, unit: 'x'.repeat(21) }])).toContain('unit must be');
    expect(problemsOf([{ ...GOOD[3], values: [1.5, 2] }])).toContain('a whole number');
    expect(problemsOf([{ ...GOOD[3], values: [4, 4], default: 4 }])).toContain('listed twice');
    // A list of values is enough: no min and max.
    expect(
      checkOptions([{ id: 'n', type: 'number', label: 'N', values: [1, 2], default: 2 }]),
    ).toEqual([]);
  });

  it('checks a text: maxLength 1 to 60, at most 8 suggestions within it', () => {
    const text = GOOD[4];
    for (const maxLength of [0, 61, 1.5, '30']) {
      expect(problemsOf([{ ...text, maxLength }]), String(maxLength)).toContain(
        'maxLength must be',
      );
    }
    expect(checkOptions([{ ...text, maxLength: 60 }])).toEqual([]);
    expect(
      problemsOf([{ ...text, suggestions: Array.from({ length: 9 }, (_, i) => `s${i}`) }]),
    ).toContain('suggestions must be');
    expect(problemsOf([{ ...text, suggestions: ['x'.repeat(13)] }])).toContain(
      'suggestions must be',
    );
    expect(problemsOf([{ ...text, suggestions: [' padded '] }])).toContain('suggestions must be');
    expect(problemsOf([{ ...text, suggestions: 'Hello' }])).toContain('suggestions must be');
  });

  it('checks session and applies', () => {
    expect(problemsOf(withOption({ session: 'yes' }))).toContain('session must be');
    expect(problemsOf(withOption({ applies: 'later' }))).toContain('applies must be');
    expect(checkOptions(withOption({ applies: 'now', session: false }))).toEqual([]);
  });

  it('reports every problem at once, with the option named', () => {
    const text = problemsOf([{ id: 'birds', type: 'toggle', label: '', default: 3 }]);
    expect(text).toContain('option "birds": label must be');
    expect(text).toContain('option "birds": the default is not valid');
  });
});

describe('the registry refuses a manifest with a bad options list', () => {
  const manifest = {
    id: 'my-garden',
    name: 'My garden',
    version: '0.1.0',
    schema: 1,
    license: { code: 'MIT' },
  };

  it('accepts a good list and a manifest with none', () => {
    expect(checkManifest({ ...manifest, options: GOOD }, 'my-garden')).toMatchObject({ ok: true });
    expect(checkManifest(manifest, 'my-garden')).toMatchObject({ ok: true });
  });

  it('refuses it with the reasons, so the scene does not load', () => {
    const result = checkManifest(
      { ...manifest, options: [{ ...GOOD[0], id: 'No-Good' }] },
      'my-garden',
    );
    expect(result.ok).toBe(false);
    expect(result.problems.join(' ')).toContain('id must be a name');
    expect(checkManifest({ ...manifest, options: 'x' }, 'my-garden').ok).toBe(false);
  });
});

// DEC-106: the value of a choice that gives the scene a calendar of its own, so the host can say what it shows.
describe('a value with a calendar of its own', () => {
  const seasons = (extra, more = {}) => ({
    id: 'seasons',
    type: 'choice',
    label: 'Seasons',
    values: [
      { value: 'calendar', label: 'Calendar' },
      { value: 'fast', label: 'Fast (a month a day)', ...extra },
    ],
    default: 'calendar',
    ...more,
  });

  it('is found by the value the scene is given now, as words for the weather lines', () => {
    const options = [seasons({ ownCalendar: true })];
    expect(checkOptions(options)).toEqual([]);
    expect(ownCalendarOf(options, { seasons: 'fast' })).toEqual({
      label: 'Seasons',
      value: 'Fast',
    });
    expect(ownCalendarOf(options, { seasons: 'calendar' })).toBeNull();
    expect(ownCalendarOf([seasons({})], { seasons: 'fast' })).toBeNull();
    expect(ownCalendarOf(undefined, {})).toBeNull();
  });

  it('is true or false, on a value of a choice only', () => {
    expect(checkOptions([seasons({ ownCalendar: 'yes' })]).join()).toMatch(/ownCalendar/);
    const number = {
      id: 'crowd',
      type: 'number',
      label: 'Crowd',
      values: [{ value: 0, label: 'Off', ownCalendar: true }, 4],
      default: 4,
    };
    expect(checkOptions([number]).join()).toMatch(/ownCalendar/);
  });

  it('is what the farm house declares for Fast, and not for Calendar', () => {
    const file = path.join(import.meta.dirname, '../../scenes/farmhouse/scene.json');
    const { options } = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(ownCalendarOf(options, { seasons: 'fast' })).toEqual({
      label: 'Seasons',
      value: 'Fast',
    });
    expect(ownCalendarOf(options, { seasons: 'calendar' })).toBeNull();
  });
});

describe('validValue and normalizeValue', () => {
  const [birds, seasons, fish, density, greeting] = GOOD;

  it('knows each type', () => {
    expect(validValue(birds, false)).toBe(true);
    expect(validValue(birds, 'false')).toBe(false);
    expect(validValue(seasons, 'fast')).toBe(true);
    expect(validValue(seasons, 'Fast')).toBe(false);
    expect(validValue(seasons, 1)).toBe(false);
    expect(validValue(fish, 9)).toBe(true); // 3 + 2 * 3
    expect(validValue(fish, 10)).toBe(false); // off the step
    expect(validValue(fish, 15)).toBe(false);
    expect(validValue(fish, '9')).toBe(false);
    expect(validValue(fish, 9.0)).toBe(true);
    expect(validValue(fish, NaN)).toBe(false);
    expect(validValue(density, 0)).toBe(true);
    expect(validValue(density, 5)).toBe(false);
    expect(validValue(greeting, 'Hello')).toBe(true);
    expect(validValue(greeting, 'x'.repeat(13))).toBe(false);
    expect(validValue(greeting, 5)).toBe(false);
  });

  it('keeps no control character in a text, and trims it', () => {
    expect(cleanText('  hi\u0000 there\n ')).toBe('hi there');
    expect(normalizeValue(greeting, '  Hello\u0007  ')).toBe('Hello');
    expect(validValue(greeting, normalizeValue(greeting, '  Hello\u0007  '))).toBe(true);
    expect(validValue(greeting, 'He\u0007llo')).toBe(false);
    expect(normalizeValue(birds, true)).toBe(true);
  });
});

describe('resolveOptions: the set a scene sees', () => {
  it('is the defaults when nothing is saved', () => {
    expect(resolveOptions(GOOD)).toEqual(defaultOptions(GOOD));
    expect(resolveOptions(GOOD, undefined, undefined)).toEqual({
      birds: true,
      seasons: 'calendar',
      fish: 6,
      density: 8,
      greeting: '',
      previewSeason: 'off',
      layout: 'a',
    });
  });

  it('takes a saved value that still fits, and the default for one that does not', () => {
    const saved = {
      birds: false,
      seasons: 'weekly',
      fish: 12,
      density: 99,
      greeting: 'x'.repeat(20),
    };
    expect(resolveOptions(GOOD, saved)).toMatchObject({
      birds: false,
      seasons: 'calendar', // a value that is not in the list any more
      fish: 12,
      density: 8, // out of the list
      greeting: '', // longer than maxLength
    });
  });

  it('drops a value of an option that is not declared, and ignores the prototype', () => {
    const out = resolveOptions(GOOD, { gone: 1, toString: 'x', __proto__: { birds: false } });
    expect(Object.keys(out).sort()).toEqual(GOOD.map((o) => o.id).sort());
    expect(out.birds).toBe(true);
  });

  it('gives a saved text cleaned, as the host would have kept it', () => {
    expect(resolveOptions(GOOD, { greeting: '  hi  ' }).greeting).toBe('hi');
  });

  it('keeps a session option out of the saved values, and the saved ones out of the session values', () => {
    expect(resolveOptions(GOOD, { previewSeason: 'summer' }).previewSeason).toBe('off');
    expect(resolveOptions(GOOD, {}, { previewSeason: 'summer' }).previewSeason).toBe('summer');
    expect(resolveOptions(GOOD, {}, { birds: false }).birds).toBe(true);
  });

  it('describes the list for the window with every label, the default and the limits', () => {
    const described = describeOptions(GOOD);
    expect(described.find((o) => o.id === 'seasons').values).toEqual([
      { value: 'calendar', label: 'Calendar' },
      { value: 'fast', label: 'Fast (a month a day)' },
    ]);
    expect(described.find((o) => o.id === 'previewSeason').values[0]).toEqual({
      value: 'off',
      label: 'Off',
    });
    expect(described.find((o) => o.id === 'density').values.map((v) => v.label)).toEqual([
      'Off',
      '4',
      '8',
      '12',
    ]);
    expect(described.find((o) => o.id === 'fish')).toMatchObject({
      min: 3,
      max: 12,
      step: 3,
      unit: 'fish',
    });
    expect(described.find((o) => o.id === 'greeting')).toMatchObject({
      maxLength: 12,
      suggestions: ['Hello'],
    });
    expect(described.find((o) => o.id === 'layout').applies).toBe('reload');
    expect(described.find((o) => o.id === 'previewSeason').session).toBe(true);
  });
});

describe('the state of the options (what main.js uses)', () => {
  const make = (initial) => {
    let file = initial ?? {};
    // A plain object in place of the settings store: the state only needs these three calls.
    const fake = {
      get: () => file,
      setSceneOption: (sceneId, id, value) => {
        file = {
          ...file,
          sceneOptions: {
            ...file.sceneOptions,
            [sceneId]: { ...file.sceneOptions?.[sceneId], [id]: value },
          },
        };
        return true;
      },
      clearSceneOptions: (sceneId) => {
        const rest = { ...file.sceneOptions };
        delete rest[sceneId];
        file = { ...file, sceneOptions: rest };
        return true;
      },
    };
    const state = createSceneOptionState({
      store: fake,
      declaredOf: (id) => (id === 'garden' ? GOOD : []),
    });
    return { state, read: () => file };
  };

  it('gives the defaults, then the saved value, and refuses what does not fit', () => {
    const { state, read } = make();
    expect(state.values('garden').birds).toBe(true);
    expect(state.set('garden', 'birds', false)).toEqual({
      ok: true,
      applies: 'now',
      changed: true,
    });
    expect(state.values('garden').birds).toBe(false);
    expect(read().sceneOptions.garden.birds).toBe(false);
    expect(state.set('garden', 'birds', false)).toMatchObject({ ok: true, changed: false });
    for (const [id, value] of [
      ['birds', 'no'],
      ['seasons', 'weekly'],
      ['fish', 10],
      ['greeting', 'x'.repeat(13)],
      ['nothing', 1],
      ['__proto__', 1],
    ]) {
      expect(state.set('garden', id, value), `${id} ${value}`).toEqual({ ok: false });
    }
    expect(state.set('no-such-scene', 'birds', true)).toEqual({ ok: false });
    expect(state.values('no-such-scene')).toEqual({});
  });

  it('cleans a text before it keeps it', () => {
    const { state, read } = make();
    expect(state.set('garden', 'greeting', '  Hi\u0007  ')).toMatchObject({
      ok: true,
      changed: true,
    });
    expect(state.values('garden').greeting).toBe('Hi');
    expect(read().sceneOptions.garden.greeting).toBe('Hi');
  });

  it('leaves the options that reload out of what the page is told later, and keeps them in the full set', () => {
    const { state } = make();
    state.set('garden', 'layout', 'b');
    expect(state.values('garden').layout).toBe('b');
    const live = state.values('garden', { live: true });
    expect(Object.keys(live)).not.toContain('layout');
    expect(Object.keys(live).sort()).toEqual(
      GOOD.filter((o) => o.id !== 'layout')
        .map((o) => o.id)
        .sort(),
    );
  });

  it('keeps a session option out of the file and says that a reload option reloads', () => {
    const { state, read } = make();
    expect(state.set('garden', 'previewSeason', 'summer')).toMatchObject({ ok: true });
    expect(state.values('garden').previewSeason).toBe('summer');
    expect(read().sceneOptions).toBeUndefined();
    expect(state.set('garden', 'layout', 'b')).toEqual({
      ok: true,
      applies: 'reload',
      changed: true,
    });
  });

  it('resets the saved and the session values to the defaults, and says what changed', () => {
    const { state, read } = make();
    state.set('garden', 'birds', false);
    state.set('garden', 'previewSeason', 'spring');
    state.set('garden', 'layout', 'b');
    const result = state.reset('garden');
    expect(result.ok).toBe(true);
    expect(result.changed.map((o) => o.id).sort()).toEqual(['birds', 'layout', 'previewSeason']);
    expect(result.reload).toBe(true);
    expect(state.values('garden')).toEqual(defaultOptions(GOOD));
    expect(read().sceneOptions).toEqual({});
    expect(state.reset('garden')).toMatchObject({ ok: true, changed: [], reload: false });
  });
});
