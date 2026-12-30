import { describe, expect, it, vi } from 'vitest';
import { SSEParser, collectText, streamTokens } from '../src/index';
import { byteChunks, collect, delta, fakeServer } from '../tests/helpers';

const noSleep = () => Promise.resolve();

describe('checks: reconnect delay', () => {
  it('waits the number of milliseconds the server asked for in retry:', async () => {
    const server = fakeServer(['retry: 10000\n\n', delta('a'), new Error('ECONNRESET')], [delta('b'), 'data: [DONE]\n\n']);
    const sleep = vi.fn(noSleep);
    await collect(streamTokens({ connect: server.connect, sleep }));
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(10000);
  });

  it('parser exposes retry in milliseconds', () => {
    const parser = new SSEParser();
    parser.feed('retry: 2500\n\n');
    expect(parser.retryMs).toBe(2500);
  });
});

describe('checks: non-ASCII text', () => {
  it('keeps Hindi text intact when characters are split across chunks', async () => {
    const body = delta('नमस्ते') + delta(' दुनिया') + 'data: [DONE]\n\n';
    const server = fakeServer(byteChunks(body, 5));
    expect(await collectText(streamTokens({ connect: server.connect, sleep: noSleep }))).toBe('नमस्ते दुनिया');
  });

  it('keeps emoji intact at every possible split point', async () => {
    const body = delta('🚀 launch 🎉') + 'data: [DONE]\n\n';
    for (let size = 1; size <= 6; size++) {
      const server = fakeServer(byteChunks(body, size));
      expect(await collectText(streamTokens({ connect: server.connect, sleep: noSleep }))).toBe('🚀 launch 🎉');
    }
  });
});

describe('checks: edge cases for the visible fixes', () => {
  it('handles a stream delivered one character at a time', () => {
    const parser = new SSEParser();
    const text = 'event: delta\ndata:a\ndata: b\n\n';
    const events = [...text].flatMap((ch) => parser.feed(ch));
    expect(events).toEqual([{ event: 'delta', data: 'a\nb', id: undefined }]);
  });

  it('accepts a field with no space after the colon', () => {
    const parser = new SSEParser();
    expect(parser.feed('data:hello\n\n')[0]?.data).toBe('hello');
  });

  it('removes only one leading space from a value', () => {
    const parser = new SSEParser();
    expect(parser.feed('data:  indented\n\n')[0]?.data).toBe(' indented');
  });

  it('[DONE] split across chunks still ends the stream cleanly', async () => {
    const server = fakeServer([delta('ok'), 'data: [DO', 'NE]\n\n']);
    expect(await collect(streamTokens({ connect: server.connect, sleep: noSleep }))).toEqual(['ok']);
    expect(server.calls).toHaveLength(1);
  });
});
