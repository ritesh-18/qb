import { describe, it, expect, vi } from 'vitest';
import { runAgent, canonicalJson, type LLM, type LLMResponse, type Message, type ToolCall } from '../src/index';

const user = (content: string): Message => ({ role: 'user', content });
const call = (id: string, name: string, args: unknown): ToolCall => ({
  id,
  name,
  arguments: typeof args === 'string' ? args : JSON.stringify(args),
});
/** A fake LLM that returns scripted responses in order (repeating the last one). */
const scripted = (...responses: LLMResponse[]) => {
  let i = 0;
  return vi.fn<LLM>(async () => responses[Math.min(i++, responses.length - 1)]!);
};
const toolMsgs = (msgs: Message[]) => msgs.filter((m) => m.role === 'tool');

describe('L1 · the basic loop', () => {
  it('returns immediately when the model answers without tools', async () => {
    const llm = scripted({ content: 'Hello!' });
    const r = await runAgent({ llm, tools: {}, messages: [user('hi')] });
    expect(r.output).toBe('Hello!');
    expect(r.stopReason).toBe('done');
    expect(r.steps).toBe(1);
    expect(r.messages).toEqual([user('hi'), { role: 'assistant', content: 'Hello!' }]);
  });

  it('runs a tool, feeds the result back, and finishes', async () => {
    const llm = scripted(
      { content: null, toolCalls: [call('c1', 'get_weather', { city: 'Pune' })] },
      { content: 'It is 31°C in Pune.' },
    );
    const getWeather = vi.fn(async ({ city }: Record<string, unknown>) => ({ city, tempC: 31 }));
    const r = await runAgent({ llm, tools: { get_weather: getWeather }, messages: [user('weather?')] });
    expect(getWeather).toHaveBeenCalledWith({ city: 'Pune' });
    expect(r.output).toBe('It is 31°C in Pune.');
    expect(r.steps).toBe(2);
    expect(r.messages[2]).toEqual({ role: 'tool', toolCallId: 'c1', content: '{"city":"Pune","tempC":31}' });
    // The second LLM call saw the tool result.
    expect(llm.mock.calls[1]![0]).toEqual(r.messages.slice(0, 3));
  });

  it('turns tool problems into error messages the model can read', async () => {
    const llm = scripted(
      {
        content: null,
        toolCalls: [call('a', 'nope', {}), call('b', 'boom', {}), call('c', 'boom', '{bad'), call('d', 'boom', '[1]')],
      },
      { content: 'sorry' },
    );
    const r = await runAgent({ llm, tools: { boom: () => { throw new Error('kaput'); } }, messages: [user('x')] });
    expect(toolMsgs(r.messages).map((m) => (m as { content: string }).content)).toEqual([
      'Error: unknown tool "nope"',
      'Error: kaput',
      'Error: invalid JSON arguments',
      'Error: arguments must be a JSON object',
    ]);
    expect(r.stopReason).toBe('done');
  });

  it('string results are passed as-is, undefined becomes empty, empty arguments mean {}', async () => {
    const llm = scripted({ content: null, toolCalls: [call('a', 's', ''), call('b', 'u', {})] }, { content: 'ok' });
    const s = vi.fn(() => 'plain text');
    const r = await runAgent({ llm, tools: { s, u: () => undefined }, messages: [user('x')] });
    expect(s).toHaveBeenCalledWith({});
    expect(toolMsgs(r.messages).map((m) => (m as { content: string }).content)).toEqual(['plain text', '']);
  });

  it('does not mutate the caller messages and sums token usage', async () => {
    const msgs = [user('hi')];
    const llm = scripted(
      { content: null, toolCalls: [call('a', 't', {})], usage: { inputTokens: 10, outputTokens: 5 } },
      { content: 'done', usage: { inputTokens: 20, outputTokens: 7 } },
    );
    const r = await runAgent({ llm, tools: { t: () => 1 }, messages: msgs });
    expect(msgs).toEqual([user('hi')]);
    expect(r.usage).toEqual({ inputTokens: 30, outputTokens: 12 });
  });
});

describe('L2 · parallel tool calls', () => {
  function deferred() {
    let resolve!: (v: string) => void;
    const promise = new Promise<string>((r) => (resolve = r));
    return { promise, resolve };
  }

  it('starts all calls of one turn before any finishes', async () => {
    const d1 = deferred(), d2 = deferred();
    const started: string[] = [];
    const tools = {
      a: () => { started.push('a'); return d1.promise; },
      b: () => { started.push('b'); return d2.promise; },
    };
    const llm = scripted({ content: null, toolCalls: [call('1', 'a', {}), call('2', 'b', {})] }, { content: 'ok' });
    const p = runAgent({ llm, tools, messages: [user('x')] });
    p.catch(() => {}); // avoid an unhandled rejection if the run fails early
    await vi.waitFor(() => expect(started).toEqual(['a', 'b']));
    d2.resolve('B');
    d1.resolve('A');
    await p;
  });

  it('appends results in call order, not completion order', async () => {
    const tools = {
      slow: () => new Promise((r) => setTimeout(() => r('slow done'), 5)),
      fast: () => 'fast done',
    };
    const llm = scripted({ content: null, toolCalls: [call('1', 'slow', {}), call('2', 'fast', {})] }, { content: 'ok' });
    const r = await runAgent({ llm, tools, messages: [user('x')] });
    expect(toolMsgs(r.messages)).toEqual([
      { role: 'tool', toolCallId: '1', content: 'slow done' },
      { role: 'tool', toolCallId: '2', content: 'fast done' },
    ]);
  });

  it('maxConcurrency limits how many run at once', async () => {
    let running = 0, peak = 0;
    const t = async () => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 1));
      running--;
      return 'ok';
    };
    const calls = ['1', '2', '3', '4', '5'].map((id) => call(id, 't', { id }));
    const r = await runAgent({ llm: scripted({ content: null, toolCalls: calls }, { content: 'done' }), tools: { t }, messages: [user('x')], maxConcurrency: 2 });
    expect(peak).toBe(2);
    expect(toolMsgs(r.messages)).toHaveLength(5);
  });

  it('one failing call does not affect the others', async () => {
    const llm = scripted({ content: null, toolCalls: [call('1', 'ok', {}), call('2', 'bad', {})] }, { content: 'done' });
    const r = await runAgent({ llm, tools: { ok: async () => 'fine', bad: async () => { throw new Error('nope'); } }, messages: [user('x')] });
    expect(toolMsgs(r.messages).map((m) => (m as { content: string }).content)).toEqual(['fine', 'Error: nope']);
  });

  it('rejects maxConcurrency below 1', async () => {
    await expect(runAgent({ llm: scripted({ content: 'x' }), tools: {}, messages: [], maxConcurrency: 0 })).rejects.toThrow(RangeError);
  });
});

describe('L3 · stopping safely', () => {
  it('canonicalJson ignores key order', () => {
    expect(canonicalJson({ b: 1, a: { d: [2, { y: 1, x: 2 }], c: null } })).toBe('{"a":{"c":null,"d":[2,{"x":2,"y":1}]},"b":1}');
  });

  it('stops at maxSteps', async () => {
    let n = 0;
    const llm = vi.fn<LLM>(async () => ({ content: null, toolCalls: [call(`c${n}`, 't', { n: n++ })] }));
    const r = await runAgent({ llm, tools: { t: () => 'ok' }, messages: [user('x')], maxSteps: 3 });
    expect(r.stopReason).toBe('max_steps');
    expect(r.output).toBeNull();
    expect(r.steps).toBe(3);
    expect(llm).toHaveBeenCalledTimes(3);
    expect(toolMsgs(r.messages)).toHaveLength(3);
    await expect(runAgent({ llm, tools: {}, messages: [], maxSteps: 0 })).rejects.toThrow(RangeError);
  });

  it('stops when the token budget is used up, without running the pending tools', async () => {
    const t = vi.fn(() => 'ok');
    const llm = scripted(
      { content: null, toolCalls: [call('1', 't', { a: 1 })], usage: { inputTokens: 50, outputTokens: 10 } },
      { content: null, toolCalls: [call('2', 't', { a: 2 })], usage: { inputTokens: 80, outputTokens: 10 } },
    );
    const r = await runAgent({ llm, tools: { t }, messages: [user('x')], maxTokens: 150 });
    expect(r.stopReason).toBe('budget');
    expect(t).toHaveBeenCalledTimes(1);
    expect(r.usage).toEqual({ inputTokens: 130, outputTokens: 20 });
    expect(r.messages.at(-1)).toEqual({ role: 'tool', toolCallId: '2', content: 'Skipped: token budget exceeded' });
  });

  it('a final answer is still returned even if it crosses the budget', async () => {
    const llm = scripted({ content: 'answer', usage: { inputTokens: 500, outputTokens: 500 } });
    const r = await runAgent({ llm, tools: {}, messages: [user('x')], maxTokens: 10 });
    expect(r).toMatchObject({ stopReason: 'done', output: 'answer' });
  });

  it('detects the model calling the same tool with the same arguments again and again', async () => {
    let n = 0;
    const search = vi.fn(() => 'no results');
    // Same arguments each time, with keys in a different order.
    const llm = vi.fn<LLM>(async () => ({
      content: null,
      toolCalls: [call(`c${++n}`, 'search', n % 2 ? { q: 'x', page: 1 } : { page: 1, q: 'x' })],
    }));
    const r = await runAgent({ llm, tools: { search }, messages: [user('x')], maxRepeats: 2 });
    expect(r.stopReason).toBe('repeated_call');
    expect(search).toHaveBeenCalledTimes(2);
    expect(r.steps).toBe(3);
    expect(r.messages.at(-1)).toEqual({ role: 'tool', toolCallId: 'c3', content: 'Skipped: repeated call' });
  });

  it('identical calls in one turn count too, and different arguments do not', async () => {
    const t = vi.fn(() => 'ok');
    const llm = scripted(
      { content: null, toolCalls: [call('1', 't', { a: 1 }), call('2', 't', { a: 2 }), call('3', 't', { a: 3 })] },
      { content: null, toolCalls: [call('4', 't', { a: 1 }), call('5', 't', { a: 1 })] },
    );
    const r = await runAgent({ llm, tools: { t }, messages: [user('x')], maxRepeats: 2 });
    expect(r.stopReason).toBe('repeated_call');
    expect(t).toHaveBeenCalledTimes(3); // turn 2 is skipped entirely
  });
});
