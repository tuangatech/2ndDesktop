// The market's days in New York time (pure): which session the board shows, and where a moment falls in it.

export const STEP_MS = 5 * 60_000;
const DAY_MS = 86_400_000;

const newYork = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** A moment as New York's date (`2026-12-30`) and time (`14:10`). */
export function inNewYork(ms) {
  const part = Object.fromEntries(newYork.formatToParts(ms).map((p) => [p.type, p.value]));
  return { date: `${part.year}-${part.month}-${part.day}`, time: `${part.hour}:${part.minute}` };
}

/** The moment of a New York date and time. The market is never open in the hour a clock change skips or repeats. */
export function newYorkMs(date, time) {
  const guess = Date.parse(`${date}T${time}:00Z`);
  const shown = inNewYork(guess);
  return guess - (Date.parse(`${shown.date}T${shown.time}:00Z`) - guess);
}

/** The New York date `days` days before the moment. */
export const daysBefore = (ms, days) => inNewYork(ms - days * DAY_MS).date;

/** `2026-12-30` as `Dec 30`. */
export const dayLabel = (date) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

/**
 * The calendar's answer as sessions, oldest first: `{date, openMs, closeMs}`. A half day closes early. Null when the
 * answer is not a calendar.
 */
export function parseCalendar(json) {
  if (!Array.isArray(json)) return null;
  const sessions = json
    .filter((day) => DATE.test(day?.date) && TIME.test(day.open) && TIME.test(day.close))
    .map((day) => ({
      date: day.date,
      openMs: newYorkMs(day.date, day.open),
      closeMs: newYorkMs(day.date, day.close),
    }))
    .filter((day) => day.closeMs > day.openMs)
    .sort((a, b) => a.openMs - b.openMs);
  return sessions.length ? sessions : null;
}

/** The session the board shows: the last one that has begun, so outside market hours it is the last close. */
export const sessionAt = (sessions, now) =>
  sessions.findLast((session) => session.openMs <= now) ?? null;

/** The next moment a session opens after `now`, or null. */
export const nextOpen = (sessions, now) =>
  sessions.find((session) => session.openMs > now)?.openMs ?? null;

/** How many 5-minute steps the session has. */
export const stepCount = (session) => Math.ceil((session.closeMs - session.openMs) / STEP_MS);

/** The step a moment falls in, or -1 outside the session. */
export const stepAt = (session, ms) =>
  ms >= session.openMs && ms < session.closeMs ? Math.floor((ms - session.openMs) / STEP_MS) : -1;

/** How many steps have begun at `now`. */
export const stepsBegun = (session, now) =>
  Math.min(stepCount(session), Math.max(0, Math.floor((now - session.openMs) / STEP_MS) + 1));
