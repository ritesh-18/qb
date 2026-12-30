import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ToolRegistry, validateArgs, type ToolDefinition, type ParametersSchema } from '../src/index';

const weatherParams: ParametersSchema = {
  type: 'object',
  required: ['city'],
  additionalProperties: false,
  properties: {
    city: { type: 'string', description: 'City name' },
    days: { type: 'integer' },
    unit: { type: 'string', enum: ['c', 'f'] },
    tags: { type: 'array', items: { type: 'string' } },
  },
};
const weather = (over: Partial<ToolDefinition> = {}): ToolDefinition => ({
  name: 'get_weather',
  description: 'Current weather for a city',
  parameters: weatherParams,
  handler: ({ city }) => ({ city, tempC: 31 }),
  ...over,
});

describe('L1 · register and list', () => {
  it('lists tools for the LLM without handlers, sorted by name', () => {
    const r = new ToolRegistry();
    r.register(weather());
    r.register({ name: 'add', description: 'Add numbers', parameters: { type: 'object', properties: {} }, handler: () => 0 });
    const specs = r.list();
    expect(specs.map((s) => s.name)).toEqual(['add', 'get_weather']);
    expect(specs[1]).toEqual({ name: 'get_weather', description: 'Current weather for a city', parameters: weatherParams });
    expect(Object.keys(specs[1]!)).not.toContain('handler');
  });

  it('list returns copies, so callers cannot change the registered schema', () => {
    const r = new ToolRegistry();
    r.register(weather());
    r.list()[0]!.parameters.properties['city']!.type = 'number';
    expect(r.list()[0]!.parameters.properties['city']!.type).toBe('string');
  });

  it('rejects bad names and duplicates', () => {
    const r = new ToolRegistry();
    expect(() => r.register(weather({ name: 'get weather' }))).toThrow(/name/);
    expect(() => r.register(weather({ name: 'x'.repeat(65) }))).toThrow(/name/);
    r.register(weather());
    expect(() => r.register(weather())).toThrow(/already registered/);
  });

  it('requires an object parameters schema', () => {
    const r = new ToolRegistry();
    expect(() => r.register(weather({ parameters: { type: 'string' } as unknown as ParametersSchema }))).toThrow(/object/);
  });

  it('has and unregister', () => {
    const r = new ToolRegistry();
    r.register(weather());
    expect(r.has('get_weather')).toBe(true);
    expect(r.unregister('get_weather')).toBe(true);
    expect(r.unregister('get_weather')).toBe(false);
    expect(r.has('get_weather')).toBe(false);
  });
});

describe('L2 · validate before calling; errors become results', () => {
  let r: ToolRegistry;
  beforeEach(() => {
    r = new ToolRegistry();
  });

  it('calls the handler with parsed JSON string arguments and stringifies the result', async () => {
    r.register(weather());
    expect(await r.call('get_weather', '{"city":"Pune"}')).toEqual({ ok: true, content: '{"city":"Pune","tempC":31}' });
    r.register({ name: 'echo', description: '', parameters: { type: 'object', properties: {} }, handler: () => 'plain' });
    expect(await r.call('echo', {})).toEqual({ ok: true, content: 'plain' });
  });

  it('validateArgs lists every problem', () => {
    expect(validateArgs({ days: 1.5, unit: 'k', tags: ['a', 2], extra: 1 }, weatherParams)).toEqual([
      'missing required "city"',
      '"days" must be integer',
      '"unit" must be one of: c, f',
      '"tags[1]" must be string',
      'unknown property "extra"',
    ]);
    expect(validateArgs([], weatherParams)).toEqual(['arguments must be an object']);
  });

  it('invalid arguments never reach the handler', async () => {
    const handler = vi.fn();
    r.register(weather({ handler }));
    expect(await r.call('get_weather', { city: 5 })).toEqual({ ok: false, error: 'Invalid arguments: "city" must be string' });
    expect(await r.call('get_weather', '{city:')).toEqual({ ok: false, error: 'Invalid arguments: not valid JSON' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('unknown tools and handler failures are results, not exceptions', async () => {
    r.register(weather({ handler: () => { throw new Error('API down'); } }));
    expect(await r.call('nope', {})).toEqual({ ok: false, error: 'Unknown tool: nope' });
    expect(await r.call('get_weather', { city: 'Pune' })).toEqual({ ok: false, error: 'Tool error: API down' });
  });

  it('async handlers and undefined results work', async () => {
    r.register(weather({ handler: async () => undefined }));
    expect(await r.call('get_weather', { city: 'Pune' })).toEqual({ ok: true, content: '' });
  });
});

describe('L3 · timeouts, permissions, audit log', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('times out slow tools and aborts their signal', async () => {
    const r = new ToolRegistry({ defaultTimeoutMs: 500, now: () => Date.now() });
    let signal: AbortSignal | undefined;
    r.register(weather({ handler: (_a, ctx) => { signal = ctx.signal; return new Promise(() => {}); } }));
    const p = r.call('get_weather', { city: 'Pune' });
    await vi.advanceTimersByTimeAsync(499);
    expect(signal!.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await p).toEqual({ ok: false, error: 'Timed out after 500ms' });
    expect(signal!.aborted).toBe(true);
  });

  it('a per-tool timeout overrides the default, and fast tools leave no timer behind', async () => {
    const r = new ToolRegistry({ defaultTimeoutMs: 10_000 });
    r.register(weather({ timeoutMs: 50, handler: () => new Promise((res) => setTimeout(() => res('late'), 100)) }));
    r.register(weather({ name: 'fast', handler: () => 'ok' }));
    const p = r.call('get_weather', { city: 'x' });
    await vi.advanceTimersByTimeAsync(50);
    expect(await p).toEqual({ ok: false, error: 'Timed out after 50ms' });
    await vi.advanceTimersByTimeAsync(100); // let the slow handler's own timer finish
    expect(await r.call('fast', { city: 'x' })).toEqual({ ok: true, content: 'ok' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('enforces permissions before validating or running', async () => {
    const r = new ToolRegistry();
    const handler = vi.fn(() => 'deleted');
    r.register({ name: 'delete_file', description: '', permission: 'fs:write', parameters: { type: 'object', properties: {} }, handler });
    expect(await r.call('delete_file', 'not json', { permissions: ['fs:read'] })).toEqual({
      ok: false,
      error: 'Permission denied: delete_file requires "fs:write"',
    });
    expect(handler).not.toHaveBeenCalled();
    expect(await r.call('delete_file', {}, { permissions: ['fs:write'] })).toEqual({ ok: true, content: 'deleted' });
  });

  it('passes the caller to the handler and records every call in the audit log', async () => {
    const r = new ToolRegistry({ now: () => Date.now() });
    r.register(weather({ handler: async (_a, ctx) => { await new Promise((res) => setTimeout(res, 30)); return ctx.caller; } }));
    const p = r.call('get_weather', { city: 'Pune' }, { caller: 'agent-7' });
    await vi.advanceTimersByTimeAsync(30);
    expect(await p).toEqual({ ok: true, content: 'agent-7' });
    await r.call('missing', {});
    expect(r.auditLog()).toEqual([
      { tool: 'get_weather', caller: 'agent-7', ok: true, startedAt: 1_000, durationMs: 30 },
      { tool: 'missing', caller: 'anonymous', ok: false, error: 'Unknown tool: missing', startedAt: 1_030, durationMs: 0 },
    ]);
  });

  it('auditLog returns copies', async () => {
    const r = new ToolRegistry();
    r.register(weather());
    await r.call('get_weather', { city: 'a' });
    r.auditLog()[0]!.ok = false;
    expect(r.auditLog()[0]!.ok).toBe(true);
  });
});
