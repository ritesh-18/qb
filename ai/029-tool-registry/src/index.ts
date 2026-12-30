// Write your solution here. Keep exported names and signatures.

export type PropSchema = {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  description?: string;
  enum?: unknown[];
  items?: PropSchema;
};
export type ParametersSchema = {
  type: 'object';
  properties: Record<string, PropSchema>;
  required?: string[];
  additionalProperties?: boolean;
};
export type ToolContext = { signal: AbortSignal; caller: string };
export type ToolHandler = (args: Record<string, unknown>, ctx: ToolContext) => unknown | Promise<unknown>;
export type ToolDefinition = {
  name: string;
  description: string;
  parameters: ParametersSchema;
  handler: ToolHandler;
  timeoutMs?: number;
  permission?: string;
};
export type ToolSpec = { name: string; description: string; parameters: ParametersSchema };
export type ToolResult = { ok: true; content: string } | { ok: false; error: string };
export type CallContext = { caller?: string; permissions?: string[] };
export type AuditEntry = {
  tool: string;
  caller: string;
  ok: boolean;
  error?: string;
  startedAt: number;
  durationMs: number;
};
export type RegistryOptions = { now?: () => number; defaultTimeoutMs?: number };

// ---------- L2 ----------

export function validateArgs(args: unknown, schema: ParametersSchema): string[] {
  throw new Error('TODO');
}

export class ToolRegistry {
  constructor(opts: RegistryOptions = {}) {
    throw new Error('TODO: implement ToolRegistry');
  }

  // ---------- L1 ----------

  register(def: ToolDefinition): void {
    throw new Error('TODO');
  }

  unregister(name: string): boolean {
    throw new Error('TODO');
  }

  has(name: string): boolean {
    throw new Error('TODO');
  }

  list(): ToolSpec[] {
    throw new Error('TODO');
  }

  // ---------- L2 (L3 adds permissions, timeouts, audit) ----------

  async call(name: string, args: unknown, ctx: CallContext = {}): Promise<ToolResult> {
    throw new Error('TODO');
  }

  // ---------- L3 ----------

  auditLog(): AuditEntry[] {
    throw new Error('TODO');
  }
}
