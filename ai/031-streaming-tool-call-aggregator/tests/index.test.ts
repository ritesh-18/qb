import { describe, it, expect } from 'vitest';
import { MessageAggregator, type StreamChunk, type AggregatorEvent } from '../src/index';

const feed = (chunks: StreamChunk[], onEvent?: (e: AggregatorEvent) => void) => {
  const a = new MessageAggregator({ onEvent });
  for (const c of chunks) a.push(c);
  return a;
};

describe('L1 · text deltas', () => {
  it('joins content deltas into the message text', () => {
    const a = feed([{ role: 'assistant', content: '' }, { content: 'Hel' }, { content: 'lo, ' }, { content: 'world' }]);
    expect(a.text).toBe('Hello, world');
  });

  it('ignores null or missing content', () => {
    const a = feed([{ content: null }, {}, { content: 'x' }]);
    expect(a.text).toBe('x');
  });

  it('keeps multi-byte characters and whitespace exactly', () => {
    const a = feed([{ content: ' नमस्ते' }, { content: ' 👋\n' }, { content: '  done' }]);
    expect(a.text).toBe(' नमस्ते 👋\n  done');
  });

  it('starts empty', () => {
    expect(new MessageAggregator().text).toBe('');
  });

  it('emits a text event per non-empty delta', () => {
    const events: AggregatorEvent[] = [];
    feed([{ content: 'a' }, { content: '' }, { content: 'b' }], (e) => events.push(e));
    expect(events).toEqual([{ type: 'text', delta: 'a' }, { type: 'text', delta: 'b' }]);
  });
});

describe('L2 · tool-call argument deltas', () => {
  const weatherChunks: StreamChunk[] = [
    { toolCalls: [{ index: 0, id: 'call_1', name: 'get_weather', arguments: '' }] },
    { toolCalls: [{ index: 0, arguments: '{"ci' }] },
    { toolCalls: [{ index: 0, arguments: 'ty": "Pu' }] },
    { toolCalls: [{ index: 0, arguments: 'ne"}' }] },
  ];

  it('assembles one tool call from fragments', () => {
    const a = feed(weatherChunks);
    expect(a.toolCalls()).toEqual([{ index: 0, id: 'call_1', name: 'get_weather', arguments: '{"city": "Pune"}' }]);
    expect(a.parsedToolCalls()).toEqual([{ id: 'call_1', name: 'get_weather', args: { city: 'Pune' } }]);
  });

  it('assembles several calls one after another, sorted by index', () => {
    const a = feed([
      { toolCalls: [{ index: 0, id: 'a', name: 'f', arguments: '{"x":' }] },
      { toolCalls: [{ index: 0, arguments: '1}' }] },
      { toolCalls: [{ index: 1, id: 'b', name: 'g', arguments: '{}' }] },
    ]);
    expect(a.parsedToolCalls()).toEqual([
      { id: 'a', name: 'f', args: { x: 1 } },
      { id: 'b', name: 'g', args: {} },
    ]);
  });

  it('text and tool calls can share one message; empty arguments mean {}', () => {
    const a = feed([{ content: 'Let me check.' }, { toolCalls: [{ index: 0, id: 'c', name: 'now' }] }]);
    expect(a.text).toBe('Let me check.');
    expect(a.parsedToolCalls()).toEqual([{ id: 'c', name: 'now', args: {} }]);
  });

  it('parsedToolCalls names the tool whose arguments are broken', () => {
    const a = feed([{ toolCalls: [{ index: 0, id: 'c', name: 'search', arguments: '{"q": ' }] }]);
    expect(() => a.parsedToolCalls()).toThrow(/invalid arguments for tool "search"/);
  });

  it('rejects a different id for the same index, and bad indexes', () => {
    const a = feed([{ toolCalls: [{ index: 0, id: 'x', name: 'f' }] }]);
    expect(() => a.push({ toolCalls: [{ index: 0, id: 'y' }] })).toThrow(/conflict/);
    expect(() => a.push({ toolCalls: [{ index: -1, id: 'z' }] })).toThrow(RangeError);
  });
});

describe('L3 · interleaved calls and finish reasons', () => {
  const interleaved: StreamChunk[] = [
    { toolCalls: [{ index: 1, id: 'b', name: 'get_time' }, { index: 0, id: 'a', name: 'get_weather' }] },
    { toolCalls: [{ index: 0, arguments: '{"city":' }, { index: 1, arguments: '{"tz":"Asia/' }] },
    { toolCalls: [{ index: 1, arguments: 'Kolkata"}' }] },
    { toolCalls: [{ index: 0, arguments: '"Delhi"}' }], finishReason: 'tool_calls' },
  ];

  it('assembles interleaved calls by index', () => {
    const a = feed(interleaved);
    const r = a.result();
    expect(r.finishReason).toBe('tool_calls');
    expect(r.complete).toBe(true);
    expect(r.toolCalls).toEqual([
      { index: 0, id: 'a', name: 'get_weather', arguments: '{"city":"Delhi"}', args: { city: 'Delhi' } },
      { index: 1, id: 'b', name: 'get_time', arguments: '{"tz":"Asia/Kolkata"}', args: { tz: 'Asia/Kolkata' } },
    ]);
  });

  it('emits start, delta, end and finish events in a sensible order', () => {
    const events: AggregatorEvent[] = [];
    feed(interleaved, (e) => events.push(e));
    expect(events).toEqual([
      { type: 'tool_call_start', index: 1, id: 'b', name: 'get_time' },
      { type: 'tool_call_start', index: 0, id: 'a', name: 'get_weather' },
      { type: 'tool_call_delta', index: 0, delta: '{"city":' },
      { type: 'tool_call_delta', index: 1, delta: '{"tz":"Asia/' },
      { type: 'tool_call_delta', index: 1, delta: 'Kolkata"}' },
      { type: 'tool_call_delta', index: 0, delta: '"Delhi"}' },
      { type: 'tool_call_end', index: 0 },
      { type: 'tool_call_end', index: 1 },
      { type: 'finish', reason: 'tool_calls' },
    ]);
  });

  it('finish reason length marks the result incomplete and the cut-off call as truncated', () => {
    const a = feed([
      { content: 'Calling' },
      { toolCalls: [{ index: 0, id: 'a', name: 'write_file', arguments: '{"path":"a.txt","body":"Once upon' }] },
      { finishReason: 'length' },
    ]);
    const r = a.result();
    expect(r.complete).toBe(false);
    expect(r.content).toBe('Calling');
    expect(r.toolCalls[0]).toMatchObject({ error: 'arguments truncated' });
    expect(r.toolCalls[0]!.args).toBeUndefined();
  });

  it('reports a call that never got its id or name, and broken JSON after a normal finish', () => {
    const a = feed([
      { toolCalls: [{ index: 0, arguments: '{}' }, { index: 1, id: 'b', name: 'f', arguments: '{oops}' }] },
      { finishReason: 'tool_calls' },
    ]);
    const [first, second] = a.result().toolCalls;
    expect(first!.error).toBe('missing id or name');
    expect(second!.error).toBe('invalid JSON arguments');
  });

  it('a plain text answer finishes with stop', () => {
    const a = feed([{ content: 'Hi' }, { content: '!', finishReason: 'stop' }]);
    expect(a.finishReason).toBe('stop');
    expect(a.result()).toEqual({ role: 'assistant', content: 'Hi!', toolCalls: [], finishReason: 'stop', complete: true });
  });

  it('result() before the finish, and push() after it, both throw', () => {
    const a = feed([{ content: 'x' }]);
    expect(a.finishReason).toBeNull();
    expect(() => a.result()).toThrow(/not finished/);
    a.push({ finishReason: 'content_filter' });
    expect(a.result().complete).toBe(false);
    expect(() => a.push({ content: 'more' })).toThrow(/finished/);
  });
});
