// What the board is to show from what the host gives (pure): the sample day while there is no key, else the owner's figures
// as far as they have arrived.
import { boardModel } from './figures.js';
import { sampleBoard } from './sample.js';

/** No answer for this long while the market is open: the values dim. */
export const STALE_MS = 10 * 60_000;

const NOTHING = {
  time: '',
  open: false,
  day: '',
  isToday: true,
  hours: { open: '09:30', close: '16:00' },
  steps: 78,
  dates: [],
  symbols: {},
};

/**
 * @param {{keySaved: boolean, keyUnreadable?: boolean, keyRefused?: boolean, quotes: object|null, holdings: object[],
 *          references: object[]}|null|undefined} given
 */
export function boardState(given) {
  if (!given?.keySaved) {
    const { quotes, holdings, references } = sampleBoard();
    const model = boardModel(quotes, holdings, references);
    const unreadable = given?.keyUnreadable === true;
    return { kind: 'sample', model, updatedAt: null, note: null, unreadable };
  }
  const { quotes, holdings, references } = given;
  // With no symbol at all nothing is asked for, so no table will come.
  const asked = holdings.length > 0 || references.length > 0;
  return {
    kind: quotes ? 'live' : asked ? 'waiting' : 'empty',
    model: boardModel(quotes ?? NOTHING, holdings, references),
    updatedAt: quotes?.updatedAt ?? null,
    note: holdings.length ? null : 'Add your holdings in Settings \u203a This scene',
    // Alpaca does not take the saved key: no prices will come until a new one is saved.
    refused: given.keyRefused === true && asked,
  };
}

/** The board is given this long to get a new table after it comes back into sight: nothing was asked while locked or asleep. */
export const GRACE_MS = 15_000;

/**
 * A table is renewed with every round, so an old one while the market was open means that the rounds have failed.
 * `notBefore`: no judgement before this moment (the grace after the board came back into sight).
 */
export const isStale = ({ kind, model, updatedAt }, now, notBefore = 0) =>
  kind === 'live' && model.open && now >= notBefore && now - updatedAt > STALE_MS;

const newYorkDay = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  dateStyle: 'short',
});

/**
 * What the charts call the day of the session. "Today" was true when the table was made: it is said only while the table is
 * not stale and New York is still on the day it was made (the sample has no time of making).
 */
export function dayName(state, now, notBefore = 0) {
  const { model, updatedAt } = state;
  const today =
    model.isToday &&
    !isStale(state, now, notBefore) &&
    (updatedAt === null || newYorkDay.format(updatedAt) === newYorkDay.format(now));
  return today ? 'Today' : model.day;
}

/** The line at the top right of the board. `stale`: no table has come for a while, so the market is not said to be open. */
export function statusText({ kind, model, unreadable, refused }, stale = false) {
  if (kind === 'sample') {
    return unreadable
      ? 'Sample data · the saved key cannot be read · Settings \u203a This scene'
      : 'Sample data · add your Alpaca key in Settings \u203a This scene';
  }
  if (kind === 'empty') return 'No symbols to show · add them in Settings \u203a This scene';
  if (refused) return 'Alpaca refuses the saved key · Settings \u203a This scene';
  if (kind === 'waiting') return 'Waiting for prices from Alpaca';
  if (stale) return `No answer from Alpaca since ${model.time} ET, ${model.day}`;
  if (model.open) return `Market open · updated ${model.time} ET · Alpaca`;
  return `Market closed · ${model.day} close · Alpaca`;
}
