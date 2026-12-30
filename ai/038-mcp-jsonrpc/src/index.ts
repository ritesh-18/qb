// Write your solution here. Keep exported names and signatures.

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

// Given: the standard JSON-RPC error codes, plus the one MCP uses for cancellation.
export const ErrorCodes = {
  ParseError: -32700,
  InvalidRequest: -32600,
  MethodNotFound: -32601,
  InvalidParams: -32602,
  InternalError: -32603,
  RequestCancelled: -32800,
} as const;

// Given: throw this from a handler to send a specific error code.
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

// L1: two connected in-memory transports with asynchronous delivery.
export function createPipe(): [Transport, Transport] {
  throw new Error('TODO');
}

export interface HandlerContext {
  signal: AbortSignal;
  requestId?: JsonRpcId;
}

export type Handler = (params: unknown, ctx: HandlerContext) => unknown;

// L2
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

// L3
export type BatchCall = { method: string; params?: unknown; notification?: boolean };
export type BatchResult = { ok: true; result: unknown } | { ok: false; error: JsonRpcError };

export class McpServer {
  constructor() {
    throw new Error('TODO: implement McpServer');
  }

  // L1
  register(method: string, handler: Handler): void {
    throw new Error('TODO');
  }

  async handle(raw: string): Promise<string | undefined> {
    throw new Error('TODO');
  }

  listen(transport: Transport): void {
    throw new Error('TODO');
  }

  // L2
  tool(def: ToolDef): void {
    throw new Error('TODO');
  }

  // L3
  onNotification(method: string, fn: (params: unknown) => void): void {
    throw new Error('TODO');
  }
}

export class McpClient {
  constructor(transport: Transport) {
    throw new Error('TODO: implement McpClient');
  }

  // L1 (L3 adds opts.signal)
  request(method: string, params?: unknown, opts: { signal?: AbortSignal } = {}): Promise<unknown> {
    throw new Error('TODO');
  }

  // L2
  async listTools(): Promise<ToolInfo[]> {
    throw new Error('TODO');
  }

  async callTool(name: string, args: Record<string, unknown> = {}): Promise<ToolResult> {
    throw new Error('TODO');
  }

  // L3
  notify(method: string, params?: unknown): void {
    throw new Error('TODO');
  }

  batch(calls: BatchCall[]): Promise<BatchResult[]> {
    throw new Error('TODO');
  }
}
