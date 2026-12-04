// What the two city boxes share (the Settings window and the dialog "Use live weather").

/** The search starts this long after the last key. */
export const SEARCH_AFTER_MS = 300;

/**
 * " (7:00 PM there)" when the clock of `zone` shows another time than the computer's at `ms`, else "". The time is written the
 * way of the computer's locale (12 or 24 hours).
 */
export function timeThere(
  zone,
  ms,
  computerZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
) {
  if (!zone) return '';
  const format = (timeZone, style) =>
    new Intl.DateTimeFormat([], { timeZone, ...style }).format(ms);
  const full = { dateStyle: 'short', timeStyle: 'short' };
  if (format(zone, full) === format(computerZone, full)) return '';
  return ` (${format(zone, { hour: 'numeric', minute: '2-digit' })} there)`;
}

/** The line under the box for an answer of the search. */
export function cityLine(answer) {
  if (answer.status === 'failed') return 'The search did not answer. Try again in a moment.';
  if (answer.status === 'ok' && answer.results.length === 0) {
    return 'No town of that name was found. Type the name in English.';
  }
  return '';
}
