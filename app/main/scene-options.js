// A scene's options (docs/platform/01 section 11.2, DEC-89, v0.3 V6): the list in `scene.json` that the host draws in the
// Settings window, saves and hands to the scene. This file does three things and has no Electron in it, so it is
// unit-tested: it checks the list (`checkOptions`, called by the registry, which refuses a bad manifest with the reason),
// it says whether one value is valid for one option (`validValue`), and it builds the full set a scene sees
// (`resolveOptions`: the saved value if it still fits, otherwise the default).

/** The option ids are JavaScript names, so a scene reads `host.settings.options.previewSeason` and never `options['x-y']`. */
export const OPTION_ID_PATTERN = /^[a-z][a-zA-Z0-9]{0,31}$/;
export const OPTION_TYPES = Object.freeze(['toggle', 'choice', 'number', 'text']);
export const MAX_OPTIONS = 12;
const MAX_LABEL = 40;
const MAX_DESCRIPTION = 140;
const MIN_VALUES = 2;
const MAX_VALUES = 12;
const MAX_SUGGESTIONS = 8;
const DEFAULT_MAX_LENGTH = 30;
const MAX_TEXT_LENGTH = 60;
const APPLIES = Object.freeze(['now', 'reload']);

const isControl = (c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127;
const isPlainText = (value) => typeof value === 'string' && !Array.from(value).some(isControl);
const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** A label is shown in the window: plain text, 1 to 40 characters, no `&` (the rule of a scene's name). */
const isLabel = (value) =>
  isPlainText(value) && value.trim() !== '' && value.length <= MAX_LABEL && !value.includes('&');

/** What the host keeps of a typed text: no control characters, no space at either end. */
export function cleanText(value) {
  return Array.from(String(value))
    .filter((c) => !isControl(c))
    .join('')
    .trim();
}

/** The `values` of a choice or of a number: each a plain value or `{ value, label }`, as `[{ value, label }]`. */
function entriesOf(option) {
  return option.values.map((item) =>
    isPlainObject(item)
      ? { value: item.value, label: item.label }
      : {
          value: item,
          label:
            typeof item === 'string' ? item.charAt(0).toUpperCase() + item.slice(1) : String(item),
        },
  );
}

/**
 * The list of a scene as the Settings window draws it: every value with its label, so the page needs no second reading
 * of the manifest rules. Call it only on a list that passed `checkOptions`.
 * @param {object[]} options
 */
export function describeOptions(options) {
  return options.map((option) => {
    const base = {
      id: option.id,
      type: option.type,
      label: option.label,
      description: option.description ?? '',
      session: option.session === true,
      applies: option.applies === 'reload' ? 'reload' : 'now',
      default: option.default,
    };
    if (option.type === 'choice') return { ...base, values: entriesOf(option) };
    if (option.type === 'number') {
      return Array.isArray(option.values)
        ? { ...base, values: entriesOf(option) }
        : {
            ...base,
            min: option.min,
            max: option.max,
            step: option.step ?? 1,
            unit: option.unit ?? '',
          };
    }
    if (option.type === 'text') {
      return {
        ...base,
        maxLength: option.maxLength ?? DEFAULT_MAX_LENGTH,
        suggestions: option.suggestions ?? [],
      };
    }
    return base;
  });
}

/**
 * The option whose value now gives the scene a calendar of its own (`"ownCalendar": true`, DEC-106): what it shows is then
 * not the real day, and its weather is simulated. As words for the weather lines: the option's label and the value.
 * @param {object[]|undefined} options  a list that passed `checkOptions`
 * @param {Record<string, unknown>} values  what the scene is given now
 * @returns {{label: string, value: string}|null}
 */
export function ownCalendarOf(options, values) {
  for (const option of options ?? []) {
    if (option.type !== 'choice') continue;
    const chosen = option.values.find(
      (item) => item?.ownCalendar === true && item.value === values?.[option.id],
    );
    if (chosen) {
      const value = chosen.value.charAt(0).toUpperCase() + chosen.value.slice(1);
      return { label: option.label, value };
    }
  }
  return null;
}

/** Is `value` one of the allowed values of a `choice`, or of a `number` that lists them? */
const inList = (option, value) =>
  option.values.some((item) => (isPlainObject(item) ? item.value : item) === value);

/**
 * Is `value` valid for `option`? The one rule the manifest check, the saved value and a change asked by the window all use.
 * A `text` is accepted as typed when it is within `maxLength` after the host cleans it.
 * @param {object} option  an entry of a list that passed `checkOptions`
 * @param {unknown} value
 */
export function validValue(option, value) {
  switch (option.type) {
    case 'toggle':
      return typeof value === 'boolean';
    case 'choice':
      return typeof value === 'string' && inList(option, value);
    case 'number': {
      if (!Number.isInteger(value)) return false;
      if (Array.isArray(option.values)) return inList(option, value);
      const step = option.step ?? 1;
      return value >= option.min && value <= option.max && (value - option.min) % step === 0;
    }
    case 'text':
      return (
        typeof value === 'string' &&
        cleanText(value) === value.trim() &&
        value.trim().length <= (option.maxLength ?? DEFAULT_MAX_LENGTH)
      );
    default:
      return false;
  }
}

/** The value a text option keeps: cleaned. Other types keep the value as it is. */
export function normalizeValue(option, value) {
  return option.type === 'text' && typeof value === 'string' ? cleanText(value) : value;
}

function checkValues(option, where, problems) {
  const { values } = option;
  if (!Array.isArray(values) || values.length < MIN_VALUES || values.length > MAX_VALUES) {
    problems.push(`${where}: values must be a list of ${MIN_VALUES} to ${MAX_VALUES} items`);
    return false;
  }
  const seen = new Set();
  let ok = true;
  for (const item of values) {
    const value = isPlainObject(item) ? item.value : item;
    const valid =
      option.type === 'choice'
        ? typeof value === 'string' && value !== '' && isPlainText(value)
        : Number.isInteger(value);
    if (!valid) {
      problems.push(
        `${where}: each value must be ${option.type === 'choice' ? 'a plain text' : 'a whole number'}`,
      );
      ok = false;
    } else if (seen.has(value)) {
      problems.push(`${where}: the value ${JSON.stringify(value)} is listed twice`);
      ok = false;
    }
    seen.add(value);
    if (isPlainObject(item) && 'ownCalendar' in item) {
      if (option.type !== 'choice' || typeof item.ownCalendar !== 'boolean') {
        problems.push(`${where}: ownCalendar must be true or false, on a value of a choice`);
        ok = false;
      }
    }
    if (isPlainObject(item) && !isLabel(item.label)) {
      problems.push(
        `${where}: the label of ${JSON.stringify(value)} must be plain text of 1 to ${MAX_LABEL} characters, without &`,
      );
      ok = false;
    }
  }
  return ok;
}

function checkOne(option, index, ids, problems) {
  const where = `options[${index}]`;
  if (!isPlainObject(option)) {
    problems.push(`${where} is not an object`);
    return;
  }
  const name = typeof option.id === 'string' ? `option "${option.id}"` : where;
  if (typeof option.id !== 'string' || !OPTION_ID_PATTERN.test(option.id)) {
    problems.push(
      `${where}: id must be a name of letters and digits, a lowercase letter first, at most 32 characters`,
    );
  } else if (option.id in Object.prototype) {
    // `toString`, `valueOf`, `constructor` and the like would shadow a method of the scene's options object.
    problems.push(`${where}: id "${option.id}" is a name every object already has; choose another`);
  } else if (ids.has(option.id)) {
    problems.push(`${name} is listed twice`);
  } else {
    ids.add(option.id);
  }
  if (!OPTION_TYPES.includes(option.type)) {
    problems.push(`${name}: type must be one of ${OPTION_TYPES.join(', ')}`);
    return;
  }
  if (!isLabel(option.label)) {
    problems.push(`${name}: label must be plain text of 1 to ${MAX_LABEL} characters, without &`);
  }
  if ('description' in option) {
    const d = option.description;
    if (!isPlainText(d) || d.length > MAX_DESCRIPTION) {
      problems.push(
        `${name}: description must be one line of plain text, at most ${MAX_DESCRIPTION} characters`,
      );
    }
  }
  if ('session' in option && typeof option.session !== 'boolean') {
    problems.push(`${name}: session must be true or false`);
  }
  if ('applies' in option && !APPLIES.includes(option.applies)) {
    problems.push(`${name}: applies must be "now" or "reload"`);
  }
  if (!('default' in option)) {
    problems.push(`${name}: default is required`);
    return;
  }
  let ready = true; // the rest of the option is well formed enough to test the default
  if (option.type === 'choice') {
    ready = checkValues(option, name, problems);
  } else if (option.type === 'number') {
    if ('values' in option) {
      ready = checkValues(option, name, problems);
    } else {
      const whole = (n) => Number.isInteger(n);
      if (!whole(option.min) || !whole(option.max) || option.min >= option.max) {
        problems.push(`${name}: min and max are required, whole numbers, with min below max`);
        ready = false;
      }
      if ('step' in option && !(whole(option.step) && option.step >= 1)) {
        problems.push(`${name}: step must be a whole number from 1`);
        ready = false;
      }
    }
    if ('unit' in option && !(isPlainText(option.unit) && option.unit.length <= 20)) {
      problems.push(`${name}: unit must be a word of at most 20 characters`);
    }
  } else if (option.type === 'text') {
    if (
      'maxLength' in option &&
      !(
        Number.isInteger(option.maxLength) &&
        option.maxLength >= 1 &&
        option.maxLength <= MAX_TEXT_LENGTH
      )
    ) {
      problems.push(`${name}: maxLength must be a whole number from 1 to ${MAX_TEXT_LENGTH}`);
      ready = false;
    }
    if ('suggestions' in option) {
      const list = option.suggestions;
      const limit = Number.isInteger(option.maxLength) ? option.maxLength : DEFAULT_MAX_LENGTH;
      if (
        !Array.isArray(list) ||
        list.length > MAX_SUGGESTIONS ||
        !list.every((s) => isPlainText(s) && s.trim() === s && s !== '' && s.length <= limit)
      ) {
        problems.push(
          `${name}: suggestions must be at most ${MAX_SUGGESTIONS} plain texts within maxLength`,
        );
      }
    }
  }
  if (ready && !validValue(option, option.default)) {
    problems.push(`${name}: the default is not valid for its type and limits`);
  }
}

/**
 * Checks the `options` list of a manifest. A list that breaks a rule is refused with every reason, so the author fixes
 * them in one go; the registry puts them in the line "scene x is not used: ...".
 * @param {unknown} list  `scene.json`'s `options`
 * @returns {string[]} the problems (none when the list is good)
 */
export function checkOptions(list) {
  if (!Array.isArray(list)) return ['options must be a list'];
  const problems = [];
  if (list.length > MAX_OPTIONS) problems.push(`options may have at most ${MAX_OPTIONS} entries`);
  const ids = new Set();
  list.forEach((option, index) => checkOne(option, index, ids, problems));
  return problems;
}

/**
 * The full set a scene sees: for every declared option the session value (an option with `session: true`), or else
 * the saved value, if it is still valid, otherwise the default. A value of an option that is not declared any more is
 * left out, and a value that no longer fits (a choice removed, new limits, a changed type) goes back to the default,
 * so the scene never meets a missing or invalid value (11.2).
 * @param {object[]} declared  a list that passed `checkOptions`
 * @param {Record<string, unknown>} [saved]  `sceneOptions.<sceneId>` of `settings.json`
 * @param {Record<string, unknown>} [session]  the values of the session options, kept by the main process
 * @returns {Record<string, boolean|number|string>}
 */
export function resolveOptions(declared, saved = {}, session = {}) {
  const out = {};
  for (const option of declared) {
    const source = option.session === true ? session : saved;
    out[option.id] =
      Object.hasOwn(source, option.id) && validValue(option, source[option.id])
        ? normalizeValue(option, source[option.id])
        : option.default;
  }
  return out;
}

/** The default of every option, which is also what "Reset to defaults" returns to. */
export function defaultOptions(declared) {
  return Object.fromEntries(declared.map((option) => [option.id, option.default]));
}

/**
 * What the main process keeps about the options of the scenes: it reads the saved values, holds the session ones, checks
 * every change against the manifest and says what the page and the window should be told. The page and the window never
 * decide a value; they ask (`set`) and are told the result.
 * @param {object} deps
 * @param {{get: () => {sceneOptions?: Record<string, Record<string, unknown>>}, setSceneOption: Function, clearSceneOptions: Function}} deps.store
 *        the settings store (app/main/settings.js)
 * @param {(sceneId: string) => object[]} deps.declaredOf  the `options` of a scene's manifest (an empty list for none)
 */
export function createSceneOptionState({ store, declaredOf }) {
  const session = new Map(); // sceneId -> { optionId: value }, for the options with `session: true`
  const sessionOf = (sceneId) => session.get(sceneId) ?? {};
  return {
    /**
     * The full set a scene sees now. With `live: true` (what the page is told when something changes) the options that
     * `apply` on "reload" are left out: the scene reads such a value only when the page loads again, never in `onOption`.
     */
    values(sceneId, { live = false } = {}) {
      const declared = declaredOf(sceneId);
      const all = resolveOptions(declared, store.get().sceneOptions?.[sceneId], sessionOf(sceneId));
      if (!live) return all;
      return Object.fromEntries(
        declared.filter((o) => o.applies !== 'reload').map((o) => [o.id, all[o.id]]),
      );
    },
    /** The declared list of a scene, with labels, for the Settings window. */
    describe: (sceneId) => describeOptions(declaredOf(sceneId)),
    /**
     * One change. Refused (false) for an option the scene does not declare and for a value that does not fit it.
     * @returns {{ok: boolean, applies?: 'now'|'reload', changed?: boolean}}
     */
    set(sceneId, optionId, value) {
      const option = declaredOf(sceneId).find((item) => item.id === optionId);
      if (!option) return { ok: false };
      const next = normalizeValue(option, value);
      if (!validValue(option, next)) return { ok: false };
      const before = this.values(sceneId)[optionId];
      if (option.session === true) {
        session.set(sceneId, { ...sessionOf(sceneId), [optionId]: next });
      } else if (!store.setSceneOption(sceneId, optionId, next)) {
        return { ok: false };
      }
      return {
        ok: true,
        applies: option.applies === 'reload' ? 'reload' : 'now',
        changed: before !== next,
      };
    },
    /** "Reset to defaults" for one scene: the saved and the session values are forgotten. */
    reset(sceneId) {
      const declared = declaredOf(sceneId);
      const before = this.values(sceneId);
      if (!store.clearSceneOptions(sceneId)) return { ok: false };
      session.delete(sceneId);
      const after = this.values(sceneId);
      return {
        ok: true,
        changed: declared.filter((o) => before[o.id] !== after[o.id]),
        reload: declared.some((o) => o.applies === 'reload' && before[o.id] !== after[o.id]),
      };
    },
  };
}
