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

const NAME_RE = /^[a-zA-Z0-9_-]{1,64}$/;

function typeOk(v: unknown, type: PropSchema['type']): boolean {
  switch (type) {
    case 'integer':
      return Number.isInteger(v);
    case 'number':
      return typeof v === 'number' && Number.isFinite(v);
    case 'array':
      return Array.isArray(v);
    case 'object':
      return typeof v === 'object' && v !== null && !Array.isArray(v);
    default:
      return typeof v === type;
  }
}

function checkValue(v: unknown, schema: PropSchema, name: string, problems: string[]): void {
  if (!typeOk(v, schema.type)) {
    problems.push(`"${name}" must be ${schema.type}`);
    return;
  }
  if (schema.enum && !schema.enum.includes(v)) {
    problems.push(`"${name}" must be one of: ${schema.enum.map(String).join(', ')}`);
  }
  if (schema.type === 'array' && schema.items) {
    (v as unknown[]).forEach((item, i) => checkValue(item, schema.items!, `${name}[${i}]`, problems));
  }
}

/** Returns a list of human-readable problems; empty means valid. */
export function validateArgs(args: unknown, schema: ParametersSchema): string[] {
  if (typeof args !== 'object' || args === null || Array.isArray(args)) return ['arguments must be an object'];
  const obj = args as Record<string, unknown>;
  const problems: string[] = [];
  for (const key of schema.required ?? []) {
    if (obj[key] === undefined) problems.push(`missing required "${key}"`);
  }
  for (const [key, value] of Object.entries(obj)) {
    const prop = schema.properties[key];
    if (!prop) {
      if (schema.additionalProperties === false) problems.push(`unknown property "${key}"`);
      continue;
    }
    checkValue(value, prop, key, problems);
  }
  return problems;
}

function toContent(result: unknown): string {
  if (result === undefined) return '';
  return typeof result === 'string' ? result : JSON.stringify(result);
}

class TimeoutError extends Error {}

export class ToolRegistry {
  private readonly tools = new Map<string, ToolDefinition>();
  private readonly audit: AuditEntry[] = [];
  private readonly now: () => number;
  private readonly defaultTimeoutMs: number;

  constructor(opts: RegistryOptions = {}) {
    this.now = opts.now ?? Date.now;
    this.defaultTimeoutMs = opts.defaultTimeoutMs ?? 10_000;
  }

  // ---------- L1 ----------

  register(def: ToolDefinition): void {
    if (!NAME_RE.test(def.name)) throw new Error(`invalid tool name: "${def.name}"`);
    if (this.tools.has(def.name)) throw new Error(`tool "${def.name}" is already registered`);
    if (def.parameters?.type !== 'object') throw new Error('parameters must be a JSON schema of type object');
    this.tools.set(def.name, def);
  }

  unregister(name: string): boolean {
    return this.tools.delete(name);
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  /** What the LLM sees. Sorted by name so the prompt is stable (and cache-friendly). */
  list(): ToolSpec[] {
    return [...this.tools.values()]
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
      .map(({ name, description, parameters }) => ({ name, description, parameters: structuredClone(parameters) }));
  }

  // ---------- L2 + L3 ----------

  async call(name: string, args: unknown, ctx: CallContext = {}): Promise<ToolResult> {
    const startedAt = this.now();
    const caller = ctx.caller ?? 'anonymous';
    const result = await this.execute(name, args, caller, ctx.permissions ?? []);
    const entry: AuditEntry = { tool: name, caller, ok: result.ok, startedAt, durationMs: this.now() - startedAt };
    if (!result.ok) entry.error = result.error;
    this.audit.push(entry);
    return result;
  }

  auditLog(): AuditEntry[] {
    return this.audit.map((e) => ({ ...e }));
  }

  private async execute(name: string, rawArgs: unknown, caller: string, permissions: string[]): Promise<ToolResult> {
    const tool = this.tools.get(name);
    if (!tool) return { ok: false, error: `Unknown tool: ${name}` };
    if (tool.permission && !permissions.includes(tool.permission)) {
      return { ok: false, error: `Permission denied: ${name} requires "${tool.permission}"` };
    }

    let args = rawArgs;
    if (typeof rawArgs === 'string') {
      try {
        args = JSON.parse(rawArgs);
      } catch {
        return { ok: false, error: 'Invalid arguments: not valid JSON' };
      }
    }
    const problems = validateArgs(args, tool.parameters);
    if (problems.length) return { ok: false, error: `Invalid arguments: ${problems.join('; ')}` };

    const timeoutMs = tool.timeoutMs ?? this.defaultTimeoutMs;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new TimeoutError());
      }, timeoutMs);
    });
    try {
      // Promise.resolve().then(...) turns a synchronous throw into a rejection.
      const run = Promise.resolve().then(() =>
        tool.handler(args as Record<string, unknown>, { signal: controller.signal, caller }),
      );
      const value = await Promise.race([run, timeout]);
      return { ok: true, content: toContent(value) };
    } catch (e) {
      if (e instanceof TimeoutError) return { ok: false, error: `Timed out after ${timeoutMs}ms` };
      return { ok: false, error: `Tool error: ${e instanceof Error ? e.message : String(e)}` };
    } finally {
      clearTimeout(timer);
    }
  }
}
