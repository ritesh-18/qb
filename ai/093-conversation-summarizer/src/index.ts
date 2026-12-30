// Write your solution here. Keep exported names and signatures.

export type Turn = { role: 'user' | 'assistant'; content: string; pinned?: boolean };
export type Summary = { level: number; text: string; turns: number };
export type SummarizeInput = { texts: string[]; level: number; pinned: string[] };
export type SummarizeFn = (input: SummarizeInput) => Promise<string>;

export interface MemoryOptions {
  countTokens: (text: string) => number;
  summarize: SummarizeFn;
  maxTokens: number;
  keepRecent: number;
  fanout?: number; // L2, default Infinity
  maxPinnedTokens?: number; // L3, default Infinity
}

export interface ContextView {
  pinned: string[];
  summaries: Summary[];
  recent: Turn[];
}

export class RollingMemory {
  constructor(opts: MemoryOptions) {
    throw new Error('TODO: implement RollingMemory');
  }

  // L1 (L2: concurrent calls must be serialized)
  add(turn: Turn): Promise<void> {
    throw new Error('TODO');
  }

  context(): ContextView {
    throw new Error('TODO');
  }

  tokens(): number {
    throw new Error('TODO');
  }

  // L3
  pin(fact: string): void {
    throw new Error('TODO');
  }

  unpin(fact: string): boolean {
    throw new Error('TODO');
  }
}
