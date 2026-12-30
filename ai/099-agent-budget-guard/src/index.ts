// Write your solution here. Keep exported names and signatures.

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

// L3
export class KillSwitch {
  kill(reason = 'killed by operator'): void {
    throw new Error('TODO');
  }

  get killed(): boolean {
    throw new Error('TODO');
  }

  get reason(): string | undefined {
    throw new Error('TODO');
  }
}

// L1 (L2 and L3 add options)
export async function runAgent(llm: LLM, tools: Record<string, Tool>, opts: GuardOptions): Promise<RunResult> {
  throw new Error('TODO');
}

// L3
export function explain(result: RunResult): string {
  throw new Error('TODO');
}
