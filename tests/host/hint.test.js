import { describe, expect, it } from 'vitest';
import { TRAY_HINT, createHint, hintText } from '../../app/page/hint.js';

const fakeElement = () => {
  const classes = new Set();
  return {
    textContent: '',
    classList: {
      toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
      remove: (name) => classes.delete(name),
      contains: (name) => classes.has(name),
    },
  };
};
const make = (options = {}) => {
  const element = fakeElement();
  const calls = [];
  const hint = createHint({ element, onAnswer: () => calls.push('answered'), ...options });
  return { element, hint, calls, shown: () => element.classList.contains('show') };
};

describe('hintText', () => {
  it('puts the line of the scene in front of the words of the host', () => {
    expect(hintText('Click the water.')).toBe(`Click the water. ${TRAY_HINT}`);
  });

  it('is the words of the host alone for a scene without a line', () => {
    for (const line of [undefined, '', '  ', 7]) expect(hintText(line)).toBe(TRAY_HINT);
  });
});

describe('createHint', () => {
  it('shows until it is answered, and says so once', () => {
    const { hint, shown, element, calls } = make({ sceneLine: 'Click the water.' });
    expect(element.textContent).toBe(hintText('Click the water.'));
    expect(shown()).toBe(true);
    hint.answer();
    hint.answer();
    expect(shown()).toBe(false);
    expect(calls).toEqual(['answered']);
  });

  it('stays away when the player used a scene earlier in this run', () => {
    const { hint, shown, calls } = make({ answered: true });
    expect(shown()).toBe(false);
    hint.answer();
    expect(calls).toEqual([]);
  });
});
