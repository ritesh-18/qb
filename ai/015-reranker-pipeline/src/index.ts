// Write your solution here. Keep exported names and signatures.

export type Candidate = { id: string; text: string };
export type Ranked = Candidate & { score: number };
/** Scores each text against the query. Must return one number per text, in the same order. */
export type Scorer = (query: string, texts: string[]) => Promise<number[]>;

export type RerankerOptions = {
  maxBatch?: number; // L2, default 32
  concurrency?: number; // L2, default 4
  timeoutMs?: number; // L3, used by rerankWithFallback
};

export type FallbackResult = {
  items: Array<Candidate & { score: number | null }>;
  fallback: boolean;
  reason?: 'timeout' | 'error';
};

export class Reranker {
  constructor(scorer: Scorer, opts: RerankerOptions = {}) {
    throw new Error('TODO: implement Reranker');
  }

  // L1 (batching and concurrency are L2, the cache is L3)
  async rerank(query: string, candidates: Candidate[], topN?: number): Promise<Ranked[]> {
    throw new Error('TODO');
  }

  // L3
  async rerankWithFallback(query: string, candidates: Candidate[], topN?: number): Promise<FallbackResult> {
    throw new Error('TODO');
  }

  cacheStats(): { hits: number; misses: number } {
    throw new Error('TODO');
  }
}
