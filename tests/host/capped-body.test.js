import { describe, expect, it } from 'vitest';
import { readCappedText } from '../../app/main/capped-body.js';

const streamOf = (chunk, counter) =>
  new ReadableStream({
    pull(controller) {
      counter.sent += 1;
      controller.enqueue(chunk);
    },
  });

describe('readCappedText', () => {
  it('reads a body that fits', async () => {
    expect(await readCappedText(new Response('hello'), 10)).toBe('hello');
  });

  it('puts back a character that arrives in two pieces', async () => {
    const bytes = new TextEncoder().encode('é');
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.slice(0, 1));
        controller.enqueue(bytes.slice(1));
        controller.close();
      },
    });
    expect(await readCappedText(new Response(stream), 10)).toBe('é');
  });

  it("stops reading a body that is over the limit, and throws the caller's word", async () => {
    const counter = { sent: 0 };
    const stream = streamOf(new Uint8Array(1000), counter);
    await expect(readCappedText(new Response(stream), 4000, 'size')).rejects.toThrow('size');
    expect(counter.sent).toBeLessThan(10);
  });

  it('refuses at once a body whose declared length is over the limit, and never reads it', async () => {
    const counter = { sent: 0 };
    const response = new Response(streamOf(new Uint8Array(10), counter), {
      headers: { 'content-length': '5000' },
    });
    await expect(readCappedText(response, 100)).rejects.toThrow('too long');
    expect(counter.sent).toBeLessThan(3);
  });

  it('checks the length of an answer that has no stream to read in pieces', async () => {
    const plain = (text) => ({ headers: new Headers(), body: null, text: async () => text });
    expect(await readCappedText(plain('abc'), 3)).toBe('abc');
    await expect(readCappedText(plain('abcd'), 3)).rejects.toThrow('too long');
  });
});
