import { describe, expect, it } from 'vitest';
import { ROW_LABEL_LIMIT, fitsInRow } from '../../app/page/choiceLayout.js';

describe('fitsInRow: a short choice is one row, a long one a column', () => {
  it('draws short labels in a row', () => {
    expect(fitsInRow(['Day', 'Dusk', 'Night (dark)'])).toBe(true);
    expect(fitsInRow(['Off', '4', '8', '12'])).toBe(true);
    expect(fitsInRow(['Calendar', 'Fast (a month a day)'])).toBe(true);
  });

  it('draws long labels in a column, by the total length and not by the longest one', () => {
    expect(fitsInRow(['x'.repeat(40), 'y'.repeat(40), 'z'.repeat(40), 'w'.repeat(40)])).toBe(false);
    expect(fitsInRow(['Calm and quiet, for work', 'Lively, with more movement'])).toBe(false);
    expect(fitsInRow(['a'.repeat(ROW_LABEL_LIMIT)])).toBe(true);
    expect(fitsInRow(['a'.repeat(ROW_LABEL_LIMIT), 'b'])).toBe(false);
  });

  it('counts characters, not UTF-16 units', () => {
    expect(fitsInRow(['\u{1F600}'.repeat(20), '\u{1F600}'.repeat(20)])).toBe(true);
    expect(fitsInRow(['\u{1F600}'.repeat(20), '\u{1F600}'.repeat(21)])).toBe(false);
  });
});
