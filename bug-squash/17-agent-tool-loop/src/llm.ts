// Message and model types for a tool-calling chat model, plus a scripted
// model used in tests and local development (no network).

export interface ToolCall {
  id: string;
  name: string;
  /** JSON-encoded arguments, exactly as the model produced them. */
  arguments: string;
}

export type Message =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string; toolCalls?: ToolCall[] }
  | { role: 'tool'; toolCallId: string; content: string };

export interface ToolSpec {
  name: string;
  description: string;
  parameters: unknown;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

export interface LLMResponse {
  content: string;
  toolCalls: ToolCall[];
  usage: Usage;
}

export interface LLM {
  complete(messages: Message[], tools: ToolSpec[]): Promise<LLMResponse>;
}

export interface ScriptStep {
  content?: string;
  toolCalls?: ToolCall[];
}

/**
 * Replays a fixed list of responses, one per call. When the script runs out,
 * the last step repeats. Every call records a copy of the messages it was sent.
 */
export class ScriptedLLM implements LLM {
  readonly calls: Message[][] = [];

  constructor(private readonly script: ScriptStep[]) {
    if (script.length === 0) throw new Error('script must have at least one step');
  }

  async complete(messages: Message[]): Promise<LLMResponse> {
    this.calls.push(structuredClone(messages));
    const step = this.script[Math.min(this.calls.length - 1, this.script.length - 1)]!;
    return {
      content: step.content ?? '',
      toolCalls: step.toolCalls ?? [],
      usage: { inputTokens: 10 * messages.length, outputTokens: 5 },
    };
  }
}
