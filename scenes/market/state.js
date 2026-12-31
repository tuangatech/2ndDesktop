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

/** @param {{keySaved: boolean, quotes: object|null, holdings: object[], references: object[]}|null|undefined} given */
export function boardState(given) {
  if (!given?.keySaved) {
    const { quotes, holdings, references } = sampleBoard();
    const model = boardModel(quotes, holdings, references);
    return { kind: 'sample', model, updatedAt: null, note: null };
  }
  const { quotes, holdings, references } = given;
  return {
    kind: quotes ? 'live' : 'waiting',
    model: boardModel(quotes ?? NOTHING, holdings, references),
    updatedAt: quotes?.updatedAt ?? null,
    note: holdings.length ? null : 'Add your holdings in Settings \u203a This scene',
  };
}

/** A table is renewed with every round, so an old one while the market was open means that the rounds have failed. */
export const isStale = ({ kind, model, updatedAt }, now) =>
  kind === 'live' && model.open && now - updatedAt > STALE_MS;

/** The line at the top right of the board. */
export function statusText({ kind, model }) {
  if (kind === 'sample') return 'Sample data · add your Alpaca key in Settings \u203a This scene';
  if (kind === 'waiting') return 'Waiting for prices from Alpaca';
  if (model.open) return `Market open · updated ${model.time} ET · Alpaca`;
  return `Market closed · ${model.day} close · Alpaca`;
}

/** The first line of the tray menu. */
export function statusLine({ kind, model }) {
  if (kind === 'sample') return 'Market board: sample data';
  if (kind === 'waiting') return 'Market board: waiting for prices';
  return model.open ? `Market board: updated ${model.time} ET` : `Market board: ${model.day} close`;
}
