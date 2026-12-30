export type ToolCall = { name: string; args: Record<string, unknown> };
export type LLMStep = { tokens: number; final?: string; toolCall?: ToolCall };
export type Observation = { tool: string; result: string };
export type LLM = (history: Observation[]) => Promise<LLMStep>;
export type Tool = (args: Record<string, unknown>) => Promise<string>;

export type StopReason = 'done' | 'max_steps' | 'max_tokens' | 'max_cost' | 'killed' | 'no_action';

export type TraceEvent =
  | { type: 'llm'; step: number; tokens: number; totalTokens: number }
  | { type: 'tool'; step: number; name: string; cost: number; totalCost: number }
  | { type: 'denied'; step: number; name: string }
  | { type: 'error'; step: number; name: string; message: string }
  | { type: 'stop'; step: number; reason: StopReason; detail: string };

export interface RunResult {
  reason: StopReason;
  output?: string;
  steps: number;
  tokens: number;
  cost: number;
  trace: TraceEvent[];
}

export interface GuardOptions {
  maxSteps: number;
  maxTokens: number;
  toolCosts?: Record<string, number>; // L2
  maxCost?: number; // L2, default Infinity
  dangerousTools?: string[]; // L2
  confirm?: (call: ToolCall) => Promise<boolean>; // L2
  killSwitch?: KillSwitch; // L3
}

export class KillSwitch {
  private why?: string;

  kill(reason = 'killed by operator'): void {
    this.why ??= reason; // the first reason wins
  }

  get killed(): boolean {
    return this.why !== undefined;
  }

  get reason(): string | undefined {
    return this.why;
  }
}

export async function runAgent(llm: LLM, tools: Record<string, Tool>, opts: GuardOptions): Promise<RunResult> {
  const { maxSteps, maxTokens, toolCosts = {}, maxCost = Infinity, dangerousTools = [], confirm, killSwitch } = opts;
  if (!Number.isInteger(maxSteps) || maxSteps < 1) throw new RangeError('maxSteps must be a positive integer');
  if (!(maxTokens > 0)) throw new RangeError('maxTokens must be > 0');
  if (!(maxCost >= 0)) throw new RangeError('maxCost must be >= 0');

  const trace: TraceEvent[] = [];
  const history: Observation[] = [];
  let steps = 0, tokens = 0, cost = 0;

  const stop = (reason: StopReason, detail: string, output?: string): RunResult => {
    trace.push({ type: 'stop', step: steps, reason, detail });
    const r: RunResult = { reason, steps, tokens, cost, trace };
    if (output !== undefined) r.output = output;
    return r;
  };
  const killed = () => killSwitch?.killed ?? false;

  for (;;) {
    if (killed()) return stop('killed', killSwitch!.reason!);
    if (steps >= maxSteps) return stop('max_steps', `reached maxSteps (${maxSteps})`);

    steps++;
    const step = await llm([...history]);
    tokens += step.tokens;
    trace.push({ type: 'llm', step: steps, tokens: step.tokens, totalTokens: tokens });

    // The kill switch may have been pulled while we were waiting on the model.
    if (killed()) return stop('killed', killSwitch!.reason!);
    if (tokens > maxTokens) return stop('max_tokens', `used ${tokens} of ${maxTokens} tokens`);
    if (step.final !== undefined) return stop('done', 'final answer', step.final);
    if (!step.toolCall) return stop('no_action', 'model returned neither a final answer nor a tool call');

    const call = step.toolCall;
    const tool = tools[call.name];
    if (!tool) {
      const message = `unknown tool ${call.name}`;
      trace.push({ type: 'error', step: steps, name: call.name, message });
      history.push({ tool: call.name, result: `error: ${message}` });
      continue;
    }

    // Check the cost before running: a budget is only useful if it stops the spend.
    const price = toolCosts[call.name] ?? 0;
    if (cost + price > maxCost) {
      return stop('max_cost', `tool "${call.name}" costs ${price}, would bring cost to ${cost + price} of ${maxCost}`);
    }

    if (dangerousTools.includes(call.name)) {
      const ok = confirm ? await confirm(call) : false; // no confirmer means no
      if (killed()) return stop('killed', killSwitch!.reason!);
      if (!ok) {
        trace.push({ type: 'denied', step: steps, name: call.name });
        history.push({ tool: call.name, result: 'denied: the user did not confirm this action' });
        continue;
      }
    }

    let result: string;
    try {
      result = await tool(call.args);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      trace.push({ type: 'error', step: steps, name: call.name, message });
      result = `error: ${message}`;
    }
    cost += price; // the call was made, so it is paid for even if it failed
    trace.push({ type: 'tool', step: steps, name: call.name, cost: price, totalCost: cost });
    history.push({ tool: call.name, result });
  }
}

export function explain(result: RunResult): string {
  const s = `${result.steps} step${result.steps === 1 ? '' : 's'}`;
  if (result.reason === 'done') return `Finished after ${s}: ${result.tokens} tokens, cost ${result.cost}.`;
  const last = result.trace.at(-1);
  const detail = last?.type === 'stop' ? last.detail : 'no detail';
  return `Stopped (${result.reason}) after ${s}: ${detail}.`;
}
