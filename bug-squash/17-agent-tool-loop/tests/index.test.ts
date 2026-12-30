import { describe, expect, it } from 'vitest';
import { ScriptedLLM, ToolRegistry, runAgent, validateArgs, type Message } from '../src/index';
import { call, makeRegistry } from './helpers';

function toolMessages(messages: Message[]) {
  return messages.filter((m): m is Extract<Message, { role: 'tool' }> => m.role === 'tool');
}

describe('argument validation', () => {
  const schema = {
    properties: { count: { type: 'number' as const }, note: { type: 'string' as const }, urgent: { type: 'boolean' as const } },
    required: ['count', 'note', 'urgent'],
  };

  it('accepts valid arguments', () => {
    expect(validateArgs(schema, { count: 3, note: 'hi', urgent: true })).toEqual({ valid: true, errors: [] });
  });

  it('reports a missing required argument', () => {
    const result = validateArgs(schema, { count: 3, urgent: true });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('missing required argument "note"');
  });

  it('reports a wrong type', () => {
    expect(validateArgs(schema, { count: '3', note: 'x', urgent: true }).errors).toEqual(['"count" must be number, got string']);
  });

  it('accepts zero, empty string and false as real values', () => {
    expect(validateArgs(schema, { count: 0, note: '', urgent: false })).toEqual({ valid: true, errors: [] });
  });
});

describe('tool registry', () => {
  it('returns an error result for an unknown tool', async () => {
    const { registry } = makeRegistry();
    expect(await registry.execute(call('c1', 'book_flight', {}))).toEqual({ ok: false, output: 'unknown tool "book_flight"' });
  });

  it('returns an error result for arguments that are not JSON', async () => {
    const { registry } = makeRegistry();
    const result = await registry.execute({ id: 'c1', name: 'get_weather', arguments: '{city: Delhi' });
    expect(result).toEqual({ ok: false, output: 'arguments are not valid JSON' });
  });

  it('serialises tool output for the model', async () => {
    const { registry } = makeRegistry();
    const result = await registry.execute(call('c1', 'get_weather', { city: 'Shimla' }));
    expect(result).toEqual({ ok: true, output: '{"city":"Shimla","tempC":18}' });
  });

  it('refuses to register the same tool twice', () => {
    const registry = new ToolRegistry();
    const tool = { name: 'x', description: '', parameters: { properties: {} }, handler: async () => 'ok' };
    registry.register(tool);
    expect(() => registry.register(tool)).toThrow(/already registered/);
  });
});

describe('agent loop', () => {
  it('returns the answer when the model calls no tools', async () => {
    const { registry } = makeRegistry();
    const llm = new ScriptedLLM([{ content: 'Namaste! How can I help?' }]);
    const result = await runAgent({ llm, registry, userMessage: 'hi', system: 'You are helpful.' });
    expect(result).toMatchObject({ answer: 'Namaste! How can I help?', steps: 1, stopReason: 'done' });
    expect(result.messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant']);
  });

  it('runs a tool and sends the result back to the model', async () => {
    const { registry } = makeRegistry();
    const llm = new ScriptedLLM([
      { toolCalls: [call('c1', 'get_weather', { city: 'Chennai' })] },
      { content: 'It is 34°C in Chennai.' },
    ]);
    const result = await runAgent({ llm, registry, userMessage: 'Weather in Chennai?' });
    expect(result.answer).toBe('It is 34°C in Chennai.');
    expect(toolMessages(llm.calls[1]!)).toEqual([{ role: 'tool', toolCallId: 'c1', content: '{"city":"Chennai","tempC":34}' }]);
    expect(result.usage).toEqual({ inputTokens: 10 + 30, outputTokens: 10 });
  });

  it('lets the model see a tool failure and recover', async () => {
    const { registry } = makeRegistry();
    const llm = new ScriptedLLM([
      { toolCalls: [call('c1', 'track_order', { orderId: 'OD123' })] },
      { content: 'Sorry, tracking is down right now. Please try again in a few minutes.' },
    ]);
    const result = await runAgent({ llm, registry, userMessage: 'Where is my order OD123?' });
    expect(result.stopReason).toBe('done');
    expect(toolMessages(result.messages)[0]?.content).toBe('tool error: courier API timed out for OD123');
  });

  it('stops after maxSteps when the model keeps calling tools', async () => {
    const { registry } = makeRegistry();
    const llm = new ScriptedLLM([{ toolCalls: [call('c1', 'get_weather', { city: 'Shimla' })] }]);
    const result = await runAgent({ llm, registry, userMessage: 'loop forever', maxSteps: 3 });
    expect(result.stopReason).toBe('max_steps');
    expect(llm.calls).toHaveLength(3);
    expect(result.steps).toBe(3);
  });

  it('matches parallel tool results to the right call ids', async () => {
    const { registry } = makeRegistry();
    const llm = new ScriptedLLM([
      { toolCalls: [call('call_delhi', 'get_weather', { city: 'Delhi' }), call('call_chennai', 'get_weather', { city: 'Chennai' })] },
      { content: 'Delhi is hotter.' },
    ]);
    const result = await runAgent({ llm, registry, userMessage: 'Compare Delhi and Chennai' });
    const byId = Object.fromEntries(toolMessages(result.messages).map((m) => [m.toolCallId, JSON.parse(m.content).city]));
    expect(byId).toEqual({ call_delhi: 'Delhi', call_chennai: 'Chennai' });
  });
});
