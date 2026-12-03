// What the two city boxes share (the Settings window and the dialog "Use live weather").

/** The search starts this long after the last key. */
export const SEARCH_AFTER_MS = 300;

/** The line under the box for an answer of the search. */
export function cityLine(answer) {
  if (answer.status === 'failed') return 'The search did not answer. Try again in a moment.';
  if (answer.status === 'ok' && answer.results.length === 0) {
    return 'No town of that name was found. Type the name in English.';
  }
  return '';
}
