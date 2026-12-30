// Write your solution here. Keep exported names and signatures.

export type Embedder = (text: string) => Promise<number[]>;

export interface MemoryOptions {
  embed: Embedder;
  now?: () => number;
  /** L2: cosine similarity at or above this merges into the existing fact. Default 0.9. */
  dedupeThreshold?: number;
  /** L2: if set, scores are multiplied by 0.5 ^ (age / halfLifeMs). */
  halfLifeMs?: number;
  /** L3: replaces the default PII redactor. */
  redact?: (text: string) => string;
}

export interface Fact {
  id: string;
  text: string;
  createdAt: number;
  updatedAt: number;
  expiresAt?: number;
}

export interface RecallResult {
  id: string;
  text: string;
  score: number;
}

// L1
export function cosine(a: number[], b: number[]): number {
  throw new Error('TODO');
}

// L3
export function redactPII(text: string): string {
  throw new Error('TODO');
}

export class AgentMemory {
  constructor(opts: MemoryOptions) {
    throw new Error('TODO: implement AgentMemory');
  }

  // L1 (L2 adds merging; L3 adds ttlMs and redaction)
  async remember(text: string, opts: { ttlMs?: number } = {}): Promise<{ id: string; merged: boolean }> {
    throw new Error('TODO');
  }

  // L1 (L2 adds recency decay; L3 skips expired facts)
  async recall(query: string, k: number): Promise<RecallResult[]> {
    throw new Error('TODO');
  }

  get(id: string): Fact | undefined {
    throw new Error('TODO');
  }

  size(): number {
    throw new Error('TODO');
  }

  // L3
  forget(id: string): boolean {
    throw new Error('TODO');
  }

  sweep(): number {
    throw new Error('TODO');
  }
}
