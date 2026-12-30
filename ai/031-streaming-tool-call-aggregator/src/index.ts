// Write your solution here. Keep exported names and signatures.

export type FinishReason = 'stop' | 'tool_calls' | 'length' | 'content_filter';
export type ToolCallDelta = { index: number; id?: string; name?: string; arguments?: string };
export type StreamChunk = {
  role?: 'assistant';
  content?: string | null;
  toolCalls?: ToolCallDelta[];
  finishReason?: FinishReason | null;
};
export type AssembledToolCall = { index: number; id: string; name: string; arguments: string };
export type FinalToolCall = AssembledToolCall & { args?: unknown; error?: string };
export type FinalMessage = {
  role: 'assistant';
  content: string;
  toolCalls: FinalToolCall[];
  finishReason: FinishReason;
  complete: boolean;
};
export type AggregatorEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool_call_start'; index: number; id: string; name: string }
  | { type: 'tool_call_delta'; index: number; delta: string }
  | { type: 'tool_call_end'; index: number }
  | { type: 'finish'; reason: FinishReason };

export class MessageAggregator {
  constructor(opts: { onEvent?: (e: AggregatorEvent) => void } = {}) {
    throw new Error('TODO: implement MessageAggregator');
  }

  // ---------- L1 ----------

  push(chunk: StreamChunk): void {
    throw new Error('TODO');
  }

  get text(): string {
    throw new Error('TODO');
  }

  // ---------- L2 ----------

  toolCalls(): AssembledToolCall[] {
    throw new Error('TODO');
  }

  parsedToolCalls(): Array<{ id: string; name: string; args: unknown }> {
    throw new Error('TODO');
  }

  // ---------- L3 ----------

  get finishReason(): FinishReason | null {
    throw new Error('TODO');
  }

  result(): FinalMessage {
    throw new Error('TODO');
  }
}
