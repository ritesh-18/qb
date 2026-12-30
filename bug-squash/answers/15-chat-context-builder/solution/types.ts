export type Role = 'system' | 'user' | 'assistant' | 'tool';

export interface ToolCall {
  id: string;
  name: string;
  /** JSON-encoded arguments, as the model produced them. */
  arguments: string;
}

export interface Message {
  role: Role;
  content: string;
  /** Only on assistant messages that ask for tools to be run. */
  toolCalls?: ToolCall[];
  /** Only on tool messages: the id of the call this is the result of. */
  toolCallId?: string;
}

export interface BuildOptions {
  /** The model's total context window, in tokens (prompt + reply). */
  contextWindow: number;
  /** Tokens to keep free for the model's reply. */
  maxReplyTokens: number;
}

export interface BuiltContext {
  /** Messages to send, in order. System messages first. */
  messages: Message[];
  /** Estimated tokens of `messages`. Never more than `inputBudget`. */
  inputTokens: number;
  /** contextWindow minus maxReplyTokens. */
  inputBudget: number;
  /** How many non-system messages were left out. */
  droppedMessages: number;
}

export class ContextOverflowError extends Error {
  constructor(
    public readonly neededTokens: number,
    public readonly budgetTokens: number,
  ) {
    super(`Need at least ${neededTokens} tokens but the input budget is ${budgetTokens}`);
    this.name = 'ContextOverflowError';
  }
}
