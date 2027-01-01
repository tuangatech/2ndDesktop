import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atStub, fetchText, TIMED_OUT } from '../../app/main/provider-fetch.js';

const options = { timeoutMs: 10_000, maxBytes: 100, tooLong: 'too long' };
const endlessBody = () => {
  const body = new ReadableStream({ pull: (controller) => controller.enqueue(new Uint8Array(10)) });
  const cancel = vi.spyOn(body, 'cancel');
  return { body, cancel };
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('one request to a provider', () => {
  it('gives the response and its text, and sends the headers', async () => {
    const fetch = vi.fn(async () => new Response('hello'));
    const { response, text } = await fetchText(fetch, 'https://p.test/a', {
      ...options,
      headers: { 'x-key': 'k' },
    });
    expect(text).toBe('hello');
    expect(response.status).toBe(200);
    expect(fetch.mock.calls[0][0]).toBe('https://p.test/a');
    expect(fetch.mock.calls[0][1].headers).toEqual({ 'x-key': 'k' });
    expect(vi.getTimerCount()).toBe(0); // the timer does not outlive the request
  });

  it('leaves the body of a failed answer unread, unless asked to read it', async () => {
    const unread = endlessBody();
    const failed = await fetchText(
      async () => ({ ok: false, status: 503, body: unread.body, headers: new Headers() }),
      'https://p.test/a',
      options,
    );
    expect(failed.text).toBeNull();
    expect(failed.response.status).toBe(503);
    expect(unread.cancel).toHaveBeenCalled();

    const read = await fetchText(
      async () => new Response('{"message":"why"}', { status: 400 }),
      'https://p.test/a',
      { ...options, readFailed: true },
    );
    expect(read.text).toBe('{"message":"why"}');
    expect(read.response.status).toBe(400);
  });

  it('stops reading a body over the cap', async () => {
    const endless = endlessBody();
    await expect(
      fetchText(async () => new Response(endless.body), 'https://p.test/a', options),
    ).rejects.toThrow('too long');
  });

  it('gives a request up at its time, for the body as well as for the answer', async () => {
    const never = (_url, { signal }) =>
      new Promise((_resolve, reject) =>
        signal.addEventListener('abort', () => reject(new Error('aborted by the signal'))),
      );
    const waiting = fetchText(never, 'https://p.test/a', options);
    const caught = waiting.catch((error) => error);
    await vi.advanceTimersByTimeAsync(9_999);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    const error = await caught;
    expect(error.message).toBe(TIMED_OUT);
    expect(error.name).toBe('TimeoutError');

    // As Electron's fetch does: the signal that fires ends the body that is being read.
    const slowBody = (_url, { signal }) =>
      Promise.resolve(
        new Response(
          new ReadableStream({
            start: (controller) =>
              signal.addEventListener('abort', () => controller.error(new Error('aborted'))),
          }),
        ),
      );
    const reading = fetchText(slowBody, 'https://p.test/a', options);
    const caughtBody = reading.catch((failure) => failure);
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await caughtBody).message).toBe(TIMED_OUT);
  });

  it("lets the caller's own signal give the request up, and does not call that a timeout", async () => {
    const own = new AbortController();
    const fetch = (_url, { signal }) =>
      new Promise((_resolve, reject) =>
        signal.addEventListener('abort', () => reject(new Error('stopped by the caller'))),
      );
    const waiting = fetchText(fetch, 'https://p.test/a', { ...options, signal: own.signal });
    const caught = waiting.catch((error) => error);
    own.abort();
    expect((await caught).message).toBe('stopped by the caller');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('passes on any other error as it came (the caller decides what of it may be written)', async () => {
    const broken = new Error('net::ERR_CONNECTION_RESET');
    await expect(
      fetchText(
        async () => {
          throw broken;
        },
        'https://p.test/a',
        options,
      ),
    ).rejects.toBe(broken);
  });
});

describe('a fetch that asks a stub server', () => {
  it('sends the path and the query to the stub, whatever the host was', async () => {
    const fetch = vi.fn(async () => null);
    await atStub(fetch, 'http://127.0.0.1:9/')('https://data.test/v2/bars?symbols=A%2CB', {
      a: 1,
    });
    expect(fetch).toHaveBeenCalledWith('http://127.0.0.1:9/v2/bars?symbols=A%2CB', { a: 1 });
  });

  it('is the same fetch with no stub', () => {
    const fetch = () => null;
    expect(atStub(fetch, null)).toBe(fetch);
  });
});
