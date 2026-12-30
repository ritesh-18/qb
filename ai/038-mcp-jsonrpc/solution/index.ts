export type JsonRpcId = number | string;

export interface JsonRpcErrorObject {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: JsonRpcId | null;
  result?: unknown;
  error?: JsonRpcErrorObject;
}

export const ErrorCodes = {
  ParseError: -32700,
  InvalidRequest: -32600,
  MethodNotFound: -32601,
  InvalidParams: -32602,
  InternalError: -32603,
  RequestCancelled: -32800,
} as const;

export class JsonRpcError extends Error {
  constructor(public readonly code: number, message: string, public readonly data?: unknown) {
    super(message);
    this.name = 'JsonRpcError';
  }
}

export interface Transport {
  send(message: string): void;
  onMessage(handler: (message: string) => void): void;
}

/** Two connected in-memory transports. Delivery is asynchronous, like a real socket. */
export function createPipe(): [Transport, Transport] {
  const handlers: [Array<(m: string) => void>, Array<(m: string) => void>] = [[], []];
  const make = (self: 0 | 1): Transport => ({
    send(message) {
      const other = handlers[self === 0 ? 1 : 0];
      queueMicrotask(() => other.forEach((h) => h(message)));
    },
    onMessage(handler) {
      handlers[self].push(handler);
    },
  });
  return [make(0), make(1)];
}

export interface HandlerContext {
  signal: AbortSignal;
  requestId?: JsonRpcId;
}

export type Handler = (params: unknown, ctx: HandlerContext) => unknown;

export interface ToolSchema {
  type: 'object';
  properties?: Record<string, { type: 'string' | 'number' | 'boolean' }>;
  required?: string[];
}

export interface ToolDef {
  name: string;
  description: string;
  inputSchema: ToolSchema;
  handler: (args: Record<string, unknown>, ctx: HandlerContext) => string | Promise<string>;
}

export interface ToolInfo {
  name: string;
  description: string;
  inputSchema: ToolSchema;
}

export interface ToolResult {
  content: Array<{ type: 'text'; text: string }>;
  isError: boolean;
}

export type BatchCall = { method: string; params?: unknown; notification?: boolean };
export type BatchResult = { ok: true; result: unknown } | { ok: false; error: JsonRpcError };

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is JsonRpcId => typeof v === 'string' || typeof v === 'number';
const errorResponse = (id: JsonRpcId | null, code: number, message: string, data?: unknown): JsonRpcResponse => ({
  jsonrpc: '2.0',
  id,
  error: data === undefined ? { code, message } : { code, message, data },
});

export class McpServer {
  private readonly methods = new Map<string, Handler>();
  private readonly notificationHandlers = new Map<string, (params: unknown) => void>();
  private readonly tools = new Map<string, ToolDef>();
  private readonly inFlight = new Map<JsonRpcId, AbortController>();

  constructor() {
    this.methods.set('tools/list', () => ({
      tools: [...this.tools.values()].map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
    }));
    this.methods.set('tools/call', (params, ctx) => this.callTool(params, ctx));
    this.notificationHandlers.set('notifications/cancelled', (params) => {
      if (isObject(params) && isId(params.requestId)) this.inFlight.get(params.requestId)?.abort();
    });
  }

  register(method: string, handler: Handler): void {
    this.methods.set(method, handler);
  }

  tool(def: ToolDef): void {
    if (this.tools.has(def.name)) throw new Error(`Tool already registered: ${def.name}`);
    this.tools.set(def.name, def);
  }

  onNotification(method: string, fn: (params: unknown) => void): void {
    this.notificationHandlers.set(method, fn);
  }

  listen(transport: Transport): void {
    transport.onMessage(async (raw) => {
      const out = await this.handle(raw);
      if (out !== undefined) transport.send(out);
    });
  }

  async handle(raw: string): Promise<string | undefined> {
    let msg: unknown;
    try {
      msg = JSON.parse(raw);
    } catch {
      return JSON.stringify(errorResponse(null, ErrorCodes.ParseError, 'Parse error'));
    }
    if (Array.isArray(msg)) {
      if (msg.length === 0) return JSON.stringify(errorResponse(null, ErrorCodes.InvalidRequest, 'Invalid Request'));
      const all = await Promise.all(msg.map((m) => this.handleOne(m)));
      const responses = all.filter((r): r is JsonRpcResponse => r !== undefined);
      return responses.length ? JSON.stringify(responses) : undefined;
    }
    const res = await this.handleOne(msg);
    return res === undefined ? undefined : JSON.stringify(res);
  }

  private async handleOne(msg: unknown): Promise<JsonRpcResponse | undefined> {
    if (!isObject(msg) || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string' || ('id' in msg && !isId(msg.id))) {
      const id = isObject(msg) && isId(msg.id) ? msg.id : null;
      return errorResponse(id, ErrorCodes.InvalidRequest, 'Invalid Request');
    }
    const { method, params } = msg;

    if (!('id' in msg)) {
      // A notification: run it, never answer, never let it throw.
      try {
        this.notificationHandlers.get(method)?.(params);
      } catch {
        /* notifications have no one to report errors to */
      }
      return undefined;
    }

    const id = msg.id as JsonRpcId;
    const handler = this.methods.get(method);
    if (!handler) return errorResponse(id, ErrorCodes.MethodNotFound, `Method not found: ${method}`);

    const controller = new AbortController();
    this.inFlight.set(id, controller);
    try {
      const result = await handler(params, { signal: controller.signal, requestId: id });
      if (controller.signal.aborted) return undefined; // the client has stopped listening
      return { jsonrpc: '2.0', id, result: result === undefined ? null : result };
    } catch (err) {
      if (controller.signal.aborted) return undefined;
      if (err instanceof JsonRpcError) return errorResponse(id, err.code, err.message, err.data);
      return errorResponse(id, ErrorCodes.InternalError, err instanceof Error ? err.message : String(err));
    } finally {
      this.inFlight.delete(id);
    }
  }

  private async callTool(params: unknown, ctx: HandlerContext): Promise<ToolResult> {
    if (!isObject(params) || typeof params.name !== 'string') {
      throw new JsonRpcError(ErrorCodes.InvalidParams, 'tools/call needs a string "name"');
    }
    const tool = this.tools.get(params.name);
    if (!tool) throw new JsonRpcError(ErrorCodes.InvalidParams, `Unknown tool: ${params.name}`);
    const args = params.arguments ?? {};
    if (!isObject(args)) throw new JsonRpcError(ErrorCodes.InvalidParams, '"arguments" must be an object');
    for (const key of tool.inputSchema.required ?? []) {
      if (!(key in args)) throw new JsonRpcError(ErrorCodes.InvalidParams, `Missing required argument: ${key}`);
    }
    for (const [key, spec] of Object.entries(tool.inputSchema.properties ?? {})) {
      if (key in args && typeof args[key] !== spec.type) {
        throw new JsonRpcError(ErrorCodes.InvalidParams, `Invalid type for ${key}: expected ${spec.type}`);
      }
    }
    // Tool failures are results the model should see, not protocol errors.
    try {
      const text = await tool.handler(args, ctx);
      return { content: [{ type: 'text', text }], isError: false };
    } catch (err) {
      return { content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }], isError: true };
    }
  }
}

type Pending = { resolve: (v: unknown) => void; reject: (e: JsonRpcError) => void };

export class McpClient {
  private nextId = 1;
  private readonly pending = new Map<JsonRpcId, Pending>();

  constructor(private readonly transport: Transport) {
    transport.onMessage((raw) => this.onMessage(raw));
  }

  request(method: string, params?: unknown, opts: { signal?: AbortSignal } = {}): Promise<unknown> {
    const { signal } = opts;
    if (signal?.aborted) return Promise.reject(new JsonRpcError(ErrorCodes.RequestCancelled, 'Request cancelled'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        if (!this.pending.delete(id)) return;
        this.notify('notifications/cancelled', { requestId: id });
        reject(new JsonRpcError(ErrorCodes.RequestCancelled, 'Request cancelled'));
      };
      this.pending.set(id, {
        resolve: (v) => { signal?.removeEventListener('abort', onAbort); resolve(v); },
        reject: (e) => { signal?.removeEventListener('abort', onAbort); reject(e); },
      });
      signal?.addEventListener('abort', onAbort, { once: true });
      this.transport.send(JSON.stringify(this.message(id, method, params)));
    });
  }

  notify(method: string, params?: unknown): void {
    this.transport.send(JSON.stringify(this.message(undefined, method, params)));
  }

  async listTools(): Promise<ToolInfo[]> {
    const res = (await this.request('tools/list')) as { tools: ToolInfo[] };
    return res.tools;
  }

  async callTool(name: string, args: Record<string, unknown> = {}): Promise<ToolResult> {
    return (await this.request('tools/call', { name, arguments: args })) as ToolResult;
  }

  batch(calls: BatchCall[]): Promise<BatchResult[]> {
    const messages: object[] = [];
    const results: Array<Promise<BatchResult>> = [];
    for (const call of calls) {
      if (call.notification) {
        messages.push(this.message(undefined, call.method, call.params));
        continue;
      }
      const id = this.nextId++;
      messages.push(this.message(id, call.method, call.params));
      results.push(
        new Promise<BatchResult>((resolve) =>
          this.pending.set(id, {
            resolve: (result) => resolve({ ok: true, result }),
            reject: (error) => resolve({ ok: false, error }),
          }),
        ),
      );
    }
    if (messages.length) this.transport.send(JSON.stringify(messages));
    return Promise.all(results);
  }

  private message(id: JsonRpcId | undefined, method: string, params: unknown): object {
    const m: Record<string, unknown> = { jsonrpc: '2.0' };
    if (id !== undefined) m.id = id;
    m.method = method;
    if (params !== undefined) m.params = params;
    return m;
  }

  private onMessage(raw: string): void {
    let msg: unknown;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    for (const r of Array.isArray(msg) ? msg : [msg]) {
      if (!isObject(r) || !isId(r.id)) continue;
      const p = this.pending.get(r.id);
      if (!p) continue; // unknown or cancelled id: ignore
      this.pending.delete(r.id);
      if (isObject(r.error)) {
        const e = r.error as unknown as JsonRpcErrorObject;
        p.reject(new JsonRpcError(e.code, e.message, e.data));
      } else {
        p.resolve(r.result);
      }
    }
  }
}
