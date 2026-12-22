// Reads the body of a network answer as text, and gives up as soon as it is longer than `maxBytes` (the rest is never read).
// The update check and the weather connector both read an answer from the network, and the cap is what keeps a wrong or
// hostile server from filling memory (docs/platform/02 section 3), so it is written once. Plain Node, so it is unit-tested.
// An answer with no stream (a test double, or a runtime that gives only `text()`) is read whole and its length is counted in
// characters, not bytes: the check is looser there, and the update check accepts such an answer (it refused it as `format`
// when it had a reader of its own).

/**
 * @param {Response} response
 * @param {number} maxBytes
 * @param {string} [tooLong]  the message of the error thrown for a longer body (the caller's own word for it)
 * @returns {Promise<string>}
 */
export async function readCappedText(response, maxBytes, tooLong = 'too long') {
  const declared = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await response.body?.cancel?.().catch?.(() => {});
    throw new Error(tooLong);
  }
  if (!response.body?.getReader) {
    const text = await response.text();
    if (text.length > maxBytes) throw new Error(tooLong);
    return text;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new Error(tooLong);
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}
