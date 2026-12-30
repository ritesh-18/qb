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

const isPositiveInt = (n: number) => Number.isInteger(n) && n >= 1;

export class Reranker {
  private readonly maxBatch: number;
  private readonly concurrency: number;
  private readonly timeoutMs: number | undefined;
  private readonly cache = new Map<string, number>();
  private hits = 0;
  private misses = 0;

  constructor(private readonly scorer: Scorer, opts: RerankerOptions = {}) {
    this.maxBatch = opts.maxBatch ?? 32;
    this.concurrency = opts.concurrency ?? 4;
    this.timeoutMs = opts.timeoutMs;
    if (!isPositiveInt(this.maxBatch)) throw new RangeError('maxBatch must be a positive integer');
    if (!isPositiveInt(this.concurrency)) throw new RangeError('concurrency must be a positive integer');
    if (this.timeoutMs !== undefined && !(this.timeoutMs > 0)) throw new RangeError('timeoutMs must be > 0');
  }

  async rerank(query: string, candidates: Candidate[], topN?: number): Promise<Ranked[]> {
    if (topN !== undefined && !isPositiveInt(topN)) throw new RangeError('topN must be a positive integer');
    if (candidates.length === 0) return [];
    const scores = await this.scoreAll(query, candidates);
    const ranked = candidates.map((c, i) => ({ ...c, score: scores[i]! }));
    ranked.sort((a, b) => b.score - a.score); // Array.prototype.sort is stable: ties keep input order
    return topN === undefined ? ranked : ranked.slice(0, topN);
  }

  async rerankWithFallback(query: string, candidates: Candidate[], topN?: number): Promise<FallbackResult> {
    if (topN !== undefined && !isPositiveInt(topN)) throw new RangeError('topN must be a positive integer');
    const fallback = (reason: 'timeout' | 'error'): FallbackResult => ({
      items: candidates.slice(0, topN ?? candidates.length).map((c) => ({ ...c, score: null })),
      fallback: true,
      reason,
    });

    let timer: ReturnType<typeof setTimeout> | undefined;
    const TIMEOUT = Symbol('timeout');
    const timeout =
      this.timeoutMs === undefined
        ? new Promise<never>(() => {})
        : new Promise<typeof TIMEOUT>((resolve) => { timer = setTimeout(() => resolve(TIMEOUT), this.timeoutMs); });
    try {
      const result = await Promise.race([this.rerank(query, candidates, topN), timeout]);
      if (result === TIMEOUT) return fallback('timeout');
      return { items: result, fallback: false };
    } catch {
      return fallback('error');
    } finally {
      clearTimeout(timer);
    }
  }

  cacheStats(): { hits: number; misses: number } {
    return { hits: this.hits, misses: this.misses };
  }

  /** Returns one score per candidate. Uses the cache, dedupes texts, batches and limits concurrency. */
  private async scoreAll(query: string, candidates: Candidate[]): Promise<number[]> {
    const key = (text: string) => `${query}\u0000${text}`;
    const todo: string[] = [];
    const seen = new Set<string>();
    for (const c of candidates) {
      if (seen.has(c.text)) continue;
      seen.add(c.text);
      if (this.cache.has(key(c.text))) this.hits++;
      else {
        this.misses++;
        todo.push(c.text);
      }
    }

    const batches: string[][] = [];
    for (let i = 0; i < todo.length; i += this.maxBatch) batches.push(todo.slice(i, i + this.maxBatch));

    let next = 0;
    let failed = false;
    const worker = async () => {
      while (!failed && next < batches.length) {
        const batch = batches[next++]!;
        try {
          const scores = await this.scorer(query, batch);
          if (scores.length !== batch.length) {
            throw new Error(`scorer returned ${scores.length} scores for ${batch.length} texts (length mismatch)`);
          }
          // Cache as each batch lands, so work done before a timeout is not lost.
          batch.forEach((t, i) => this.cache.set(key(t), scores[i]!));
        } catch (err) {
          failed = true; // stop starting new batches
          throw err;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(this.concurrency, batches.length) }, worker));
    return candidates.map((c) => this.cache.get(key(c.text))!);
  }
}
