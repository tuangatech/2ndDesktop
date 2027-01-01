// A network session of the host's own (docs/platform/02 section 3): the page's filter refuses every address on the network,
// so each real request (update check, usage ping, weather) goes through a session that lets its own addresses through and
// nothing else. The session is in memory (its name has no `persist:`), made at the first request, and no page runs in it.
// Plain Node: `fromPartition` is Electron's, passed in, so this file is unit-tested.

/**
 * What no request of these sessions may do, whatever its caller asks: follow a redirect (it would go to another host), be
 * cached, or send or keep cookies. The default of `fixed`.
 */
export const NO_TRACE = Object.freeze({
  redirect: 'error',
  cache: 'no-store',
  credentials: 'omit',
});

/**
 * @param {object} options
 * @param {(partition: string) => any} options.fromPartition  `session.fromPartition`
 * @param {string} options.partition
 * @param {string} options.userAgent  the same for every player; the language beside it is fixed
 * @param {(url: string) => boolean} options.allow  the only addresses that get through
 * @param {Record<string, unknown>} [options.fixed]  request options no caller can change (default `NO_TRACE`)
 * @returns {(url: string, init?: Record<string, unknown>) => Promise<any>}  a `fetch` of that session
 */
export function restrictedFetch({ fromPartition, partition, userAgent, allow, fixed = NO_TRACE }) {
  let own = null;
  return (url, init) => {
    if (!own) {
      const made = fromPartition(partition);
      made.setUserAgent(userAgent, 'en-US');
      made.webRequest.onBeforeRequest((details, callback) =>
        callback({ cancel: !allow(details.url) }),
      );
      own = made; // only a session with its filter in place is ever used
    }
    return own.fetch(url, { ...init, ...fixed });
  };
}
