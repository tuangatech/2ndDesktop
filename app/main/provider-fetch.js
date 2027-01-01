// What every connector that asks a provider does the same way (docs/platform/02 section 3): give the request up after a time,
// never read a body longer than a cap, and (in a test run) ask a stub server instead of the provider. The weather connector,
// the city box, the guess of the city and the market connector each had their own copy. Plain Node, so it is unit-tested.
import { readCappedText } from './capped-body.js';

/** The message of the error thrown when a request is given up at its time. */
export const TIMED_OUT = 'the request timed out';

/**
 * One request and the text of its answer. The time covers the answer and its body; a body longer than `maxBytes` is never
 * read to the end (throws `tooLong`). An answer that is not 2xx is returned with `text: null` and its body cancelled, unless
 * `readFailed` is set (an error answer may say why: the market's). The caller looks at `response.status` itself.
 * Throws an error named `TimeoutError` (message `TIMED_OUT`) at the time, and any other error as it came, so the caller
 * decides what of it may be written down.
 * @param {(url: string, init: object) => Promise<Response>} fetch
 * @param {string} url
 * @param {object} options
 * @param {Record<string, string>} [options.headers]
 * @param {AbortSignal} [options.signal]  the caller's own way to give the request up
 * @param {number} options.timeoutMs
 * @param {number} options.maxBytes
 * @param {string} [options.tooLong]
 * @param {boolean} [options.readFailed]
 * @returns {Promise<{response: Response, text: string|null}>}
 */
export async function fetchText(
  fetch,
  url,
  { headers, signal, timeoutMs, maxBytes, tooLong, readFailed = false },
) {
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...(headers && { headers }),
      signal: signal ? AbortSignal.any([signal, limit.signal]) : limit.signal,
    });
    if (!response.ok && !readFailed) {
      await response.body?.cancel?.().catch?.(() => {});
      return { response, text: null };
    }
    return { response, text: await readCappedText(response, maxBytes, tooLong) };
  } catch (error) {
    if (limit.signal.aborted && !signal?.aborted) {
      throw Object.assign(new Error(TIMED_OUT), { name: 'TimeoutError' });
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * A `fetch` that sends every request to a stub server (`stub`: its address) instead of the provider's host, or the same
 * `fetch` when there is no stub. The path and the query stay, so the stub answers what the provider would.
 * @param {(url: string, init?: object) => Promise<Response>} fetch
 * @param {string|null} stub
 */
export function atStub(fetch, stub) {
  if (!stub) return fetch;
  const base = stub.replace(/\/$/, '');
  return (url, init) => fetch(url.replace(/^https:\/\/[^/]+/, base), init);
}
