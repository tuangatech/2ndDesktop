// How the Settings window draws a short choice (docs/platform/01 section 11.1): in one row when the labels are short, in a
// column when they are not. The rule is the total length of the labels, in one place, so the look of an option never
// changes from one run to the next, and a label of 40 characters can never make a row overflow (a row that wraps gives
// ragged lines that look worse than a column).

/** The longest total of the labels, in characters, that is drawn in one row. The window's content is about 450 px wide inside a panel. */
export const ROW_LABEL_LIMIT = 40;

/** @param {string[]} labels */
export const fitsInRow = (labels) =>
  labels.reduce((total, label) => total + Array.from(String(label)).length, 0) <= ROW_LABEL_LIMIT;
