import { describe, expect, it } from 'vitest';
import { createPlaceLabel, labelOffsets } from '../../app/page/placeLabel.js';

describe('where the label sits', () => {
  it('keeps a margin from the window in window mode (all insets zero)', () => {
    expect(labelOffsets({ left: 0, bottom: 0, iconStrip: null })).toEqual({ left: 16, bottom: 16 });
  });

  it('clears the taskbar and, on Windows, the strip of desktop icons at the left', () => {
    expect(labelOffsets({ left: 0, bottom: 48, iconStrip: { side: 'left', width: 104 } })).toEqual({
      left: 120,
      bottom: 64,
    });
  });

  it('ignores the strip when the icons are at the right (the Mac)', () => {
    expect(labelOffsets({ left: 0, bottom: 80, iconStrip: { side: 'right', width: 104 } })).toEqual(
      { left: 16, bottom: 96 },
    );
  });

  it('survives a missing safe area', () => {
    expect(labelOffsets(undefined)).toEqual({ left: 16, bottom: 16 });
  });
});

function setup() {
  let ms = 1_000_000;
  const timers = [];
  const classes = new Set();
  const element = {
    textContent: '',
    style: {},
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) },
  };
  const label = createPlaceLabel({
    element,
    safeArea: { get: () => ({ left: 0, bottom: 40, iconStrip: null }) },
    now: () => ms,
    setTimer: (fn, wait) => {
      const timer = { fn, wait, live: true };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => {
      if (timer) timer.live = false;
    },
  });
  return { label, element, classes, timers, advance: (by) => (ms += by) };
}

describe('the label of a place', () => {
  it('shows the words, in place, until the end of the minute', () => {
    const { label, element, classes, timers } = setup();
    label.set({ text: 'London 11:02 PM', until: 1_060_000 });
    expect(element.textContent).toBe('London 11:02 PM');
    expect(element.style).toEqual({ left: '16px', bottom: '56px' });
    expect(classes.has('shown')).toBe(true);
    expect(timers).toHaveLength(1);
    expect(timers[0].wait).toBe(60_000);
    timers[0].fn();
    expect(classes.has('shown')).toBe(false);
  });

  it('changes the words without a new timer when the weather comes, and keeps the same end', () => {
    const { label, element, classes, timers } = setup();
    label.set({ text: 'London 11:02 PM', until: 1_060_000 });
    label.set({ text: 'London 11:02 PM · Clear, 9 °C', until: 1_060_000 });
    expect(element.textContent).toBe('London 11:02 PM · Clear, 9 °C');
    expect(timers).toHaveLength(1);
    expect(classes.has('shown')).toBe(true);
  });

  it('starts the minute again when the end moves', () => {
    const { label, timers } = setup();
    label.set({ text: 'London 11:02 PM', until: 1_060_000 });
    label.set({ text: 'Paris 12:02 AM', until: 1_090_000 });
    expect(timers[0].live).toBe(false);
    expect(timers[1].wait).toBe(90_000);
  });

  it('hides for null, for no words, and for an end that has passed', () => {
    for (const notice of [
      null,
      undefined,
      { text: '', until: 2_000_000 },
      { text: 'x', until: 999_999 },
      { text: 5, until: 2_000_000 },
    ]) {
      const { label, classes } = setup();
      label.set({ text: 'London', until: 1_060_000 });
      label.set(notice);
      expect(classes.has('shown'), JSON.stringify(notice)).toBe(false);
    }
  });
});
