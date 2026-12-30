import { describe, expect, it, vi } from 'vitest';
import { SSEParser, StreamGaveUpError, StreamServerError, collectText, streamTokens } from '../src/index';
import { collect, delta, fakeServer } from './helpers';

const noSleep = () => Promise.resolve();

describe('parser', () => {
  it('parses a simple event', () => {
    const parser = new SSEParser();
    expect(parser.feed('data: hello\n\n')).toEqual([{ event: 'message', data: 'hello', id: undefined }]);
  });

  it('reads the event type and id fields', () => {
    const parser = new SSEParser();
    const [event] = parser.feed('event: delta\nid: 42\ndata: x\n\n');
    expect(event).toEqual({ event: 'delta', data: 'x', id: '42' });
  });

  it('ignores comment lines used as keep-alives', () => {
    const parser = new SSEParser();
    expect(parser.feed(': ping\n\n: ping\n\ndata: real\n\n').map((e) => e.data)).toEqual(['real']);
  });

  it('accepts CRLF line endings', () => {
    const parser = new SSEParser();
    expect(parser.feed('data: one\r\n\r\ndata: two\r\n\r\n').map((e) => e.data)).toEqual(['one', 'two']);
  });

  it('keeps an event that has several data lines', () => {
    const parser = new SSEParser();
    const [event] = parser.feed('data: line one\ndata: line two\n\n');
    expect(event?.data).toBe('line one\nline two');
  });

  it('waits for the blank line before emitting an event', () => {
    const parser = new SSEParser();
    expect(parser.feed('data: partial\n')).toEqual([]);
    expect(parser.feed('\n').map((e) => e.data)).toEqual(['partial']);
  });

  it('handles an event split across two chunks', () => {
    const parser = new SSEParser();
    expect(parser.feed('data: {"tok')).toEqual([]);
    expect(parser.feed('en":1}\n\n').map((e) => e.data)).toEqual(['{"token":1}']);
  });
});

describe('streaming tokens', () => {
  it('yields tokens in order', async () => {
    const server = fakeServer([delta('Namaste'), delta(', '), delta('duniya'), 'data: [DONE]\n\n']);
    expect(await collectText(streamTokens({ connect: server.connect, sleep: noSleep }))).toBe('Namaste, duniya');
  });

  it('stops at [DONE] without reconnecting', async () => {
    const server = fakeServer([delta('Hi'), 'data: [DONE]\n\n']);
    const tokens = await collect(streamTokens({ connect: server.connect, sleep: noSleep }));
    expect(tokens).toEqual(['Hi']);
    expect(server.calls).toHaveLength(1);
  });

  it('closes the connection at [DONE] even if the server keeps sending', async () => {
    const server = fakeServer([delta('Hi'), 'data: [DONE]\n\n', ': keep-alive\n\n', delta('stray')]);
    const tokens = await collect(streamTokens({ connect: server.connect, sleep: noSleep }));
    expect(tokens).toEqual(['Hi']);
    expect(server.state.closedByClient).toBe(1);
  });

  it('works with servers that omit the space after "data:"', async () => {
    const body = delta('Jai').replace('data: ', 'data:') + delta(' Hind').replace('data: ', 'data:') + 'data:[DONE]\n\n';
    const server = fakeServer([body]);
    expect(await collectText(streamTokens({ connect: server.connect, sleep: noSleep }))).toBe('Jai Hind');
  });

  it('yields the first token before the response has finished', async () => {
    const server = fakeServer([delta('first'), new Error('ECONNRESET')], [delta('second'), 'data: [DONE]\n\n']);
    const stream = streamTokens({ connect: server.connect, sleep: noSleep });
    const first = await stream.next();
    expect(first.value).toBe('first');
    expect(server.calls).toHaveLength(1);
    await stream.return(undefined);
  });

  it('yields tokens whose events arrive in small pieces', async () => {
    const body = delta('Chai') + delta(' peete') + delta(' hain') + 'data: [DONE]\n\n';
    const pieces = body.match(/[\s\S]{1,7}/g) ?? [];
    const server = fakeServer(pieces);
    expect(await collectText(streamTokens({ connect: server.connect, sleep: noSleep }))).toBe('Chai peete hain');
  });

  it('resumes from the last event id after a dropped connection', async () => {
    const server = fakeServer(
      ['id: 1\n' + delta('Mumbai'), new Error('ECONNRESET')],
      ['id: 2\n' + delta(' rains'), 'data: [DONE]\n\n'],
    );
    const sleep = vi.fn(noSleep);
    const text = await collectText(streamTokens({ connect: server.connect, sleep }));
    expect(text).toBe('Mumbai rains');
    expect(server.calls).toEqual([undefined, '1']);
    expect(sleep).toHaveBeenCalledWith(3000);
  });

  it('does not retry when the server sends an error event', async () => {
    const server = fakeServer([delta('a'), 'event: error\ndata: {"message":"quota exceeded"}\n\n']);
    const run = collect(streamTokens({ connect: server.connect, sleep: noSleep }));
    await expect(run).rejects.toBeInstanceOf(StreamServerError);
    expect(server.calls).toHaveLength(1);
  });

  it('gives up after maxReconnects', async () => {
    const server = fakeServer([new Error('ECONNREFUSED')]);
    const run = collect(streamTokens({ connect: server.connect, sleep: noSleep, maxReconnects: 2 }));
    await expect(run).rejects.toBeInstanceOf(StreamGaveUpError);
    expect(server.calls).toHaveLength(3);
  });
});
