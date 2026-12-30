export type Embedder = (text: string) => number[];

export interface SemanticCacheOptions {
  /** L2: turns a normalized prompt into a vector. Without it the cache is exact-only. */
  embed?: Embedder;
  /** L2: minimum cosine similarity for a semantic hit (inclusive). Default 0.9. */
  threshold?: number;
  /** L3: entries live for this many ms. Default: forever. */
  ttlMs?: number;
  /** L3: injected clock. Default Date.now. */
  now?: () => number;
}

export interface LookupResult {
  response: string;
  kind: 'exact' | 'semantic';
  similarity: number;
}

export interface SetMeta {
  error?: boolean;
}

export interface CacheStats {
  hits: number;
  exactHits: number;
  semanticHits: number;
  misses: number;
  rejected: number;
  hitRate: number;
}

interface Entry {
  model: string;
  normalized: string;
  response: string;
  vector?: number[];
  createdAt: number;
}

const REFUSAL = /^\s*(i'm sorry|i am sorry|i cannot|i can't|i can not|as an ai)\b/i;

export function normalizePrompt(prompt: string): string {
  return prompt.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new RangeError(`dimension mismatch: ${a.length} vs ${b.length}`);
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!, y = b[i]!;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  if (na === 0 || nb === 0) return 0;
  return dot / Math.sqrt(na * nb);
}

export class SemanticCache {
  private readonly entries = new Map<string, Entry>(); // key: model + \u0000 + normalized prompt
  private readonly embed?: Embedder;
  private readonly threshold: number;
  private readonly ttlMs: number;
  private readonly now: () => number;
  private counters = { exactHits: 0, semanticHits: 0, misses: 0, rejected: 0 };

  constructor(opts: SemanticCacheOptions = {}) {
    this.embed = opts.embed;
    this.threshold = opts.threshold ?? 0.9;
    if (this.threshold < -1 || this.threshold > 1) throw new RangeError('threshold must be in [-1, 1]');
    this.ttlMs = opts.ttlMs ?? Infinity;
    if (this.ttlMs <= 0) throw new RangeError('ttlMs must be > 0');
    this.now = opts.now ?? Date.now;
  }

  get size(): number {
    this.purgeExpired();
    return this.entries.size;
  }

  get(prompt: string, model: string): string | undefined {
    return this.lookup(prompt, model)?.response;
  }

  set(prompt: string, model: string, response: string, meta: SetMeta = {}): boolean {
    if (!this.isCacheable(response, meta)) {
      this.counters.rejected++;
      return false;
    }
    const normalized = normalizePrompt(prompt);
    this.entries.set(keyOf(model, normalized), {
      model,
      normalized,
      response,
      vector: this.embed?.(normalized),
      createdAt: this.now(),
    });
    return true;
  }

  lookup(prompt: string, model: string): LookupResult | undefined {
    const normalized = normalizePrompt(prompt);
    const k = keyOf(model, normalized);
    const exact = this.entries.get(k);
    if (exact && this.expired(exact)) this.entries.delete(k);
    else if (exact) {
      this.counters.exactHits++;
      return { response: exact.response, kind: 'exact', similarity: 1 };
    }

    if (this.embed) {
      const q = this.embed(normalized);
      let best: Entry | undefined;
      let bestSim = -Infinity;
      for (const [key, e] of this.entries) {
        if (this.expired(e)) { this.entries.delete(key); continue; }
        if (e.model !== model || !e.vector) continue;
        const sim = cosineSimilarity(q, e.vector);
        if (sim > bestSim) { bestSim = sim; best = e; } // strict '>' keeps the oldest on ties
      }
      if (best && bestSim >= this.threshold) {
        this.counters.semanticHits++;
        return { response: best.response, kind: 'semantic', similarity: bestSim };
      }
    }
    this.counters.misses++;
    return undefined;
  }

  stats(): CacheStats {
    const { exactHits, semanticHits, misses, rejected } = this.counters;
    const hits = exactHits + semanticHits;
    const total = hits + misses;
    return { hits, exactHits, semanticHits, misses, rejected, hitRate: total === 0 ? 0 : hits / total };
  }

  private isCacheable(response: string, meta: SetMeta): boolean {
    if (meta.error) return false;
    if (response.trim() === '') return false;
    return !REFUSAL.test(response);
  }

  private expired(e: Entry): boolean {
    return this.now() - e.createdAt >= this.ttlMs;
  }

  private purgeExpired(): void {
    for (const [k, e] of this.entries) if (this.expired(e)) this.entries.delete(k);
  }
}

function keyOf(model: string, normalized: string): string {
  return `${model}\u0000${normalized}`;
}
