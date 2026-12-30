export type ToolCall = { id: string; name: string; arguments: string };
export type Message =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; toolCalls?: ToolCall[] }
  | { role: 'tool'; toolCallId: string; content: string };
export type Usage = { inputTokens: number; outputTokens: number };
export type LLMResponse = { content: string | null; toolCalls?: ToolCall[]; usage?: Usage };
export type LLM = (messages: Message[]) => Promise<LLMResponse>;
export type Tool = (args: Record<string, unknown>) => unknown | Promise<unknown>;
export type StopReason = 'done' | 'max_steps' | 'budget' | 'repeated_call';

export type AgentOptions = {
  llm: LLM;
  tools: Record<string, Tool>;
  messages: Message[];
  maxSteps?: number;
  maxConcurrency?: number;
  maxTokens?: number;
  maxRepeats?: number;
};
export type AgentResult = {
  output: string | null;
  messages: Message[];
  steps: number;
  stopReason: StopReason;
  usage: Usage;
};

/** JSON with object keys sorted, so {"a":1,"b":2} and {"b":2,"a":1} compare equal. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function callKey(call: ToolCall): string {
  try {
    return `${call.name}:${canonicalJson(JSON.parse(call.arguments))}`;
  } catch {
    return `${call.name}:${call.arguments}`;
  }
}

async function runTool(tools: Record<string, Tool>, call: ToolCall): Promise<string> {
  const tool = Object.hasOwn(tools, call.name) ? tools[call.name] : undefined;
  if (!tool) return `Error: unknown tool "${call.name}"`;
  let args: unknown;
  try {
    args = JSON.parse(call.arguments || '{}');
  } catch {
    return 'Error: invalid JSON arguments';
  }
  if (typeof args !== 'object' || args === null || Array.isArray(args)) return 'Error: arguments must be a JSON object';
  try {
    const result = await tool(args as Record<string, unknown>);
    if (result === undefined) return '';
    return typeof result === 'string' ? result : JSON.stringify(result);
  } catch (e) {
    return `Error: ${e instanceof Error ? e.message : String(e)}`;
  }
}

/** Run fns with at most `limit` in flight; results keep input order. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export async function runAgent(opts: AgentOptions): Promise<AgentResult> {
  const maxSteps = opts.maxSteps ?? 10;
  const maxConcurrency = opts.maxConcurrency ?? Infinity;
  const maxRepeats = opts.maxRepeats ?? 2;
  if (!Number.isInteger(maxSteps) || maxSteps < 1) throw new RangeError('maxSteps must be >= 1');
  if (!(maxConcurrency >= 1)) throw new RangeError('maxConcurrency must be >= 1');

  const messages: Message[] = [...opts.messages];
  const usage: Usage = { inputTokens: 0, outputTokens: 0 };
  const seen = new Map<string, number>();
  let steps = 0;

  const finish = (stopReason: StopReason, output: string | null): AgentResult => ({
    output,
    messages,
    steps,
    stopReason,
    usage: { ...usage },
  });
  // Keep the transcript valid: every tool call must get a tool message, even when skipped.
  const skipAll = (calls: ToolCall[], why: string) => {
    for (const c of calls) messages.push({ role: 'tool', toolCallId: c.id, content: `Skipped: ${why}` });
  };

  for (;;) {
    if (steps >= maxSteps) return finish('max_steps', null);
    steps++;
    const res = await opts.llm([...messages]);
    usage.inputTokens += res.usage?.inputTokens ?? 0;
    usage.outputTokens += res.usage?.outputTokens ?? 0;

    const calls = res.toolCalls ?? [];
    messages.push(calls.length ? { role: 'assistant', content: res.content, toolCalls: calls } : { role: 'assistant', content: res.content });
    if (calls.length === 0) return finish('done', res.content);

    if (opts.maxTokens !== undefined && usage.inputTokens + usage.outputTokens >= opts.maxTokens) {
      skipAll(calls, 'token budget exceeded');
      return finish('budget', null);
    }

    // Count this batch first; if any call repeats too often, run none of them.
    const counts = new Map(seen);
    let repeated = false;
    for (const c of calls) {
      const k = callKey(c);
      const n = (counts.get(k) ?? 0) + 1;
      counts.set(k, n);
      if (n > maxRepeats) repeated = true;
    }
    if (repeated) {
      skipAll(calls, 'repeated call');
      return finish('repeated_call', null);
    }
    for (const [k, n] of counts) seen.set(k, n);

    const results = await mapLimit(calls, maxConcurrency, (c) => runTool(opts.tools, c));
    calls.forEach((c, i) => messages.push({ role: 'tool', toolCallId: c.id, content: results[i]! }));
  }
}
