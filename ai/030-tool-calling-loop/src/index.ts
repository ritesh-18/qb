// Write your solution here. Keep exported names and signatures.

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
  maxSteps?: number; // L3, default 10
  maxConcurrency?: number; // L2, default Infinity
  maxTokens?: number; // L3, default: no budget
  maxRepeats?: number; // L3, default 2
};
export type AgentResult = {
  output: string | null;
  messages: Message[];
  steps: number;
  stopReason: StopReason;
  usage: Usage;
};

// L3
export function canonicalJson(value: unknown): string {
  throw new Error('TODO');
}

export async function runAgent(opts: AgentOptions): Promise<AgentResult> {
  throw new Error('TODO');
}
