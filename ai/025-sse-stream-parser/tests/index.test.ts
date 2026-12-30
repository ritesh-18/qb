import { describe, it, expect, vi } from 'vitest';
import { SSEParser, SSEClient, type SSEEvent, type Connect } from '../src/index';

function collect(chunks: Array<string | Uint8Array>, onDone?: () => void) {
  const events: SSEEvent[] = [];
  const p = new SSEParser((e) => events.push(e), { onDone });
  for (const c of chunks) p.push(c);
  return { events, p };
}

describe('L1 · parse fields', () => {
  it('parses a simple data event', () => {
    const { events } = collect(['data: hello\n\n']);
    expect(events).toEqual([{ type: 'message', data: 'hello', id: null }]);
  });

  it('uses the event field as the type, and resets it after dispatch', () => {
    const { events } = collect(['event: delta\ndata: a\n\ndata: b\n\n']);
    expect(events.map((e) => e.type)).toEqual(['delta', 'message']);
  });

  it('removes only one leading space and ignores comments and unknown fields', () => {
    const { events } = collect([': keep-alive\nfoo: bar\ndata:  two spaces\n\ndata:none\n\n']);
    expect(events.map((e) => e.data)).toEqual([' two spaces', 'none']);
  });

  it('a blank line with no data dispatches nothing; "data:" alone dispatches an empty string', () => {
    const { events } = collect(['event: ping\n\n', 'data:\n\n']);
    expect(events).toEqual([{ type: 'message', data: '', id: null }]);
  });

  it('does not dispatch an event until the blank line arrives', () => {
    const { events, p } = collect(['data: partial\n']);
    expect(events).toEqual([]);
    p.end(); // stream ended mid-event: discard it
    expect(events).toEqual([]);
  });
});

describe('L2 · chunk boundaries, multi-line data, [DONE]', () => {
  it('handles lines split across chunks at any point', () => {
    const text = 'event: delta\ndata: {"text":"hi"}\n\n';
    for (let cut = 1; cut < text.length; cut++) {
      const { events } = collect([text.slice(0, cut), text.slice(cut)]);
      expect(events).toEqual([{ type: 'delta', data: '{"text":"hi"}', id: null }]);
    }
  });

  it('joins multiple data lines with \\n', () => {
    const { events } = collect(['data: line 1\ndata: line 2\n\n']);
    expect(events[0]!.data).toBe('line 1\nline 2');
  });

  it('accepts CRLF and lone CR line endings, even with CRLF split across chunks', () => {
    expect(collect(['data: a\r\n\r\n']).events.map((e) => e.data)).toEqual(['a']);
    expect(collect(['data: b\r\r: next']).events.map((e) => e.data)).toEqual(['b']);
    const split = collect(['data: c\r', '\n\r', '\n']);
    expect(split.events.map((e) => e.data)).toEqual(['c']);
  });

  it('decodes UTF-8 bytes split in the middle of a character, and strips a leading BOM', () => {
    const bytes = new TextEncoder().encode('\uFEFFdata: नमस्ते 👋\n\n');
    const { events } = collect([bytes.slice(0, 7), bytes.slice(7, 13), bytes.slice(13)]);
    expect(events).toEqual([{ type: 'message', data: 'नमस्ते 👋', id: null }]);
  });

  it('[DONE] calls onDone, is not emitted, and stops further parsing', () => {
    const onDone = vi.fn();
    const { events, p } = collect(['data: x\n\ndata: [DONE]\n\ndata: y\n\n'], onDone);
    p.push('data: z\n\n');
    expect(events.map((e) => e.data)).toEqual(['x']);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(p.done).toBe(true);
  });
});

describe('L3 · ids, retry and reconnecting', () => {
  it('tracks the last event id, which persists across events', () => {
    const { events, p } = collect(['id: 1\ndata: a\n\ndata: b\n\nid: 7\n\n']);
    expect(events.map((e) => e.id)).toEqual(['1', '1']);
    expect(p.lastEventId).toBe('7'); // set even though that block had no data
  });

  it('ignores ids containing NUL and non-numeric retry values', () => {
    const { p } = collect(['id: ok\nid: bad\u0000id\nretry: 2500\nretry: soon\n\n']);
    expect(p.lastEventId).toBe('ok');
    expect(p.retry).toBe(2500);
  });

  function server(scripts: Array<Array<string> | Error>) {
    const calls: Array<string | null> = [];
    const connect: Connect = (lastId) => {
      calls.push(lastId);
      const script = scripts[calls.length - 1];
      return (async function* () {
        if (!script) throw new Error('no more scripts');
        if (script instanceof Error) throw script;
        for (const c of script) yield c;
      })();
    };
    return { connect, calls };
  }

  it('reconnects with Last-Event-ID and waits the server-sent retry delay', async () => {
    const { connect, calls } = server([
      ['retry: 50\n', 'id: 1\ndata: a\n\n', 'id: 2\ndata: b\n\ndata: half'], // drops mid-event
      ['id: 3\ndata: c\n\n', 'data: [DONE]\n\n'],
    ]);
    const events: SSEEvent[] = [];
    const sleep = vi.fn(async (_ms: number) => {});
    const res = await new SSEClient({ connect, sleep, onEvent: (e) => events.push(e) }).run();
    expect(calls).toEqual([null, '2']);
    expect(sleep).toHaveBeenCalledWith(50);
    expect(events.map((e) => e.data)).toEqual(['a', 'b', 'c']); // 'half' is discarded
    expect(res).toEqual({ events: 3, reconnects: 1 });
  });

  it('uses the default delay when the server sends no retry field', async () => {
    const { connect } = server([new Error('reset'), ['data: [DONE]\n\n']]);
    const sleep = vi.fn(async (_ms: number) => {});
    await new SSEClient({ connect, sleep, onEvent: () => {}, defaultRetryMs: 300 }).run();
    expect(sleep).toHaveBeenCalledWith(300);
  });

  it('gives up after maxRetries consecutive failures without events', async () => {
    const { connect, calls } = server([new Error('x'), new Error('x'), new Error('x')]);
    const client = new SSEClient({ connect, sleep: async () => {}, onEvent: () => {}, maxRetries: 2 });
    await expect(client.run()).rejects.toThrow(/retries/);
    expect(calls.length).toBe(3);
  });

  it('a connection that delivers events resets the failure count', async () => {
    const { connect, calls } = server([['data: 1\n\n'], ['data: 2\n\n'], ['data: 3\n\n'], ['data: [DONE]\n\n']]);
    const res = await new SSEClient({ connect, sleep: async () => {}, onEvent: () => {}, maxRetries: 1 }).run();
    expect(calls.length).toBe(4);
    expect(res).toEqual({ events: 3, reconnects: 3 });
  });
});
