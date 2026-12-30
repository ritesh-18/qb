// Write your solution here. Keep exported names and signatures.

export type Role = 'system' | 'user' | 'assistant';
export type Message = { role: Role; content: string };
export type CountTokens = (text: string) => number;

/** Fixed cost per message for role and separators (L2). */
export const MESSAGE_OVERHEAD = 4;
/** Prefix of the summary message (L3). */
export const SUMMARY_PREFIX = 'Summary of the earlier conversation: ';

export type SummarizeInput = { previousSummary: string | null; messages: Message[] };
export type Summarize = (input: SummarizeInput) => Promise<string>;

// ---------- L1 ----------

export class BufferMemory {
  constructor(maxMessages: number) {
    throw new Error('TODO: implement BufferMemory');
  }

  add(message: Message): void {
    throw new Error('TODO');
  }

  getMessages(): Message[] {
    throw new Error('TODO');
  }

  clear(): void {
    throw new Error('TODO');
  }
}

// ---------- L2 ----------

export type TokenWindowOptions = { maxTokens: number; countTokens: CountTokens };

export class TokenWindowMemory {
  constructor(opts: TokenWindowOptions) {
    throw new Error('TODO: implement TokenWindowMemory');
  }

  cost(m: Message): number {
    throw new Error('TODO');
  }

  add(message: Message): void {
    throw new Error('TODO');
  }

  getMessages(): Message[] {
    throw new Error('TODO');
  }

  totalTokens(): number {
    throw new Error('TODO');
  }
}

// ---------- L3 ----------

export type SummaryOptions = TokenWindowOptions & {
  summarize: Summarize;
  /** Tokens held back for the summary message. */
  summaryReserve: number;
};

export class SummaryMemory {
  constructor(opts: SummaryOptions) {
    throw new Error('TODO: implement SummaryMemory');
  }

  add(message: Message): void {
    throw new Error('TODO');
  }

  get summaryCalls(): number {
    throw new Error('TODO');
  }

  get currentSummary(): string | null {
    throw new Error('TODO');
  }

  async getMessages(): Promise<Message[]> {
    throw new Error('TODO');
  }
}
