import { describe, it, expect, vi } from 'vitest';
import { McpServer, McpClient, createPipe, ErrorCodes, JsonRpcError, type Transport } from '../src/index';

const tick = () => new Promise((r) => setTimeout(r, 0));
const call = async (s: McpServer, msg: unknown) => {
  const out = await s.handle(JSON.stringify(msg));
  return out === undefined ? undefined : JSON.parse(out);
};
const connect = (server: McpServer) => {
  const [clientSide, serverSide] = createPipe();
  server.listen(serverSide);
  return new McpClient(clientSide);
};

describe('L1 · JSON-RPC 2.0 request and response', () => {
  it('answers a request with the same id', async () => {
    const s = new McpServer();
    s.register('add', (p) => (p as number[])[0]! + (p as number[])[1]!);
    expect(await call(s, { jsonrpc: '2.0', id: 7, method: 'add', params: [2, 3] })).toEqual({ jsonrpc: '2.0', id: 7, result: 5 });
    expect(await call(s, { jsonrpc: '2.0', id: 'abc', method: 'add', params: [1, 1] })).toEqual({ jsonrpc: '2.0', id: 'abc', result: 2 });
  });

  it('a handler returning undefined gives result null', async () => {
    const s = new McpServer();
    s.register('ping', () => undefined);
    expect(await call(s, { jsonrpc: '2.0', id: 1, method: 'ping' })).toEqual({ jsonrpc: '2.0', id: 1, result: null });
  });

  it('parse error, invalid request and method not found use the standard codes', async () => {
    const s = new McpServer();
    expect(JSON.parse((await s.handle('{not json'))!)).toEqual({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    expect((await call(s, { id: 1, method: 'x' })).error.code).toBe(ErrorCodes.InvalidRequest);
    expect((await call(s, { jsonrpc: '2.0', id: 2, method: 42 })).id).toBe(2);
    expect((await call(s, { jsonrpc: '2.0', id: 3, method: 'nope' })).error.code).toBe(ErrorCodes.MethodNotFound);
  });

  it('JsonRpcError keeps its code and data; other errors become -32603', async () => {
    const s = new McpServer();
    s.register('strict', () => { throw new JsonRpcError(ErrorCodes.InvalidParams, 'bad', { field: 'x' }); });
    s.register('boom', () => { throw new Error('kaboom'); });
    expect((await call(s, { jsonrpc: '2.0', id: 1, method: 'strict' })).error).toEqual({ code: -32602, message: 'bad', data: { field: 'x' } });
    expect((await call(s, { jsonrpc: '2.0', id: 2, method: 'boom' })).error).toEqual({ code: -32603, message: 'kaboom' });
  });

  it('the client matches out-of-order responses by id over a transport', async () => {
    const s = new McpServer();
    s.register('wait', async (p) => {
      const ms = p as number;
      for (let i = 0; i < ms; i++) await Promise.resolve(); // finish after `ms` microtasks
      return ms;
    });
    s.register('fail', () => { throw new JsonRpcError(-32001, 'nope'); });
    const c = connect(s);
    const [slow, fast] = await Promise.all([c.request('wait', 20), c.request('wait', 1)]);
    expect([slow, fast]).toEqual([20, 1]);
    await expect(c.request('fail')).rejects.toMatchObject({ code: -32001, message: 'nope' });
    await expect(c.request('fail')).rejects.toBeInstanceOf(JsonRpcError);
  });
});

describe('L2 · MCP tools/list and tools/call', () => {
  const weather = (s: McpServer) =>
    s.tool({
      name: 'get_weather',
      description: 'Weather for a city',
      inputSchema: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] },
      handler: (args) => {
        if (args.city === 'Atlantis') throw new Error('city not found');
        return `Sunny in ${String(args.city)}`;
      },
    });

  it('tools/list returns name, description and schema without the handler', async () => {
    const s = new McpServer();
    weather(s);
    const c = connect(s);
    expect(await c.listTools()).toEqual([
      { name: 'get_weather', description: 'Weather for a city', inputSchema: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] } },
    ]);
  });

  it('tools/call wraps the handler output as text content', async () => {
    const s = new McpServer();
    weather(s);
    const c = connect(s);
    expect(await c.callTool('get_weather', { city: 'Bengaluru' })).toEqual({
      content: [{ type: 'text', text: 'Sunny in Bengaluru' }],
      isError: false,
    });
  });

  it('a throwing tool becomes a result with isError, not a protocol error', async () => {
    const s = new McpServer();
    weather(s);
    const c = connect(s);
    expect(await c.callTool('get_weather', { city: 'Atlantis' })).toEqual({
      content: [{ type: 'text', text: 'city not found' }],
      isError: true,
    });
  });

  it('unknown tools, missing and mistyped arguments are -32602 errors', async () => {
    const s = new McpServer();
    weather(s);
    const c = connect(s);
    await expect(c.callTool('nope')).rejects.toMatchObject({ code: -32602, message: 'Unknown tool: nope' });
    await expect(c.callTool('get_weather', {})).rejects.toMatchObject({ code: -32602, message: expect.stringMatching(/Missing required argument: city/) });
    await expect(c.callTool('get_weather', { city: 5 })).rejects.toMatchObject({ code: -32602, message: expect.stringMatching(/Invalid type/) });
  });

  it('registering the same tool twice throws', () => {
    const s = new McpServer();
    weather(s);
    expect(() => weather(s)).toThrow(/already registered/);
  });
});

describe('L3 · notifications, cancellation, batches', () => {
  it('a notification runs its handler and never gets a response', async () => {
    const s = new McpServer();
    const seen = vi.fn();
    s.onNotification('notifications/progress', seen);
    expect(await s.handle(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/progress', params: { p: 1 } }))).toBeUndefined();
    expect(await s.handle(JSON.stringify({ jsonrpc: '2.0', method: 'unknown/thing' }))).toBeUndefined();
    expect(seen).toHaveBeenCalledWith({ p: 1 });
  });

  it('client.notify sends a message without an id', async () => {
    const sent: string[] = [];
    const t: Transport = { send: (m) => sent.push(m), onMessage: () => {} };
    new McpClient(t).notify('notifications/initialized');
    expect(JSON.parse(sent[0]!)).toEqual({ jsonrpc: '2.0', method: 'notifications/initialized' });
  });

  it('notifications/cancelled aborts the handler signal and suppresses the response', async () => {
    const s = new McpServer();
    s.register('slow', (_p, ctx) => new Promise((res) => ctx.signal.addEventListener('abort', () => res('stopped'))));
    const pending = s.handle(JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'slow' }));
    await s.handle(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 9 } }));
    expect(await pending).toBeUndefined();
  });

  it('aborting a client request sends a cancel notification and rejects with -32800', async () => {
    const s = new McpServer();
    let serverSignal: AbortSignal | undefined;
    s.register('slow', (_p, ctx) => { serverSignal = ctx.signal; return new Promise(() => {}); });
    const c = connect(s);
    const ac = new AbortController();
    const p = c.request('slow', undefined, { signal: ac.signal });
    await tick();
    ac.abort();
    await expect(p).rejects.toMatchObject({ code: ErrorCodes.RequestCancelled });
    await tick();
    expect(serverSignal!.aborted).toBe(true);
    const already = new AbortController();
    already.abort();
    await expect(c.request('slow', undefined, { signal: already.signal })).rejects.toMatchObject({ code: -32800 });
  });

  it('the server answers a batch with an array and skips notifications', async () => {
    const s = new McpServer();
    s.register('echo', (p) => p);
    const out = await call(s, [
      { jsonrpc: '2.0', id: 1, method: 'echo', params: 'a' },
      { jsonrpc: '2.0', method: 'echo', params: 'ignored' },
      { jsonrpc: '2.0', id: 2, method: 'missing' },
      1,
    ]);
    expect(out).toEqual([
      { jsonrpc: '2.0', id: 1, result: 'a' },
      { jsonrpc: '2.0', id: 2, error: { code: -32601, message: 'Method not found: missing' } },
      { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } },
    ]);
    expect(await call(s, [])).toEqual({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } });
    expect(await call(s, [{ jsonrpc: '2.0', method: 'echo' }])).toBeUndefined();
  });

  it('client.batch returns one settled result per request, in order', async () => {
    const s = new McpServer();
    s.register('echo', (p) => p);
    const c = connect(s);
    const res = await c.batch([
      { method: 'echo', params: 1 },
      { method: 'echo', params: 'x', notification: true },
      { method: 'missing' },
      { method: 'echo', params: 3 },
    ]);
    expect(res).toHaveLength(3);
    expect(res[0]).toEqual({ ok: true, result: 1 });
    expect(res[1]!.ok).toBe(false);
    expect(res[1]!.ok === false && res[1]!.error.code).toBe(-32601);
    expect(res[2]).toEqual({ ok: true, result: 3 });
  });
});
