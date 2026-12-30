export type Example = { id: string; input: string; output: string; label?: string };
export type Embedder = (text: string) => number[];
export type CountTokens = (text: string) => number;

export type BudgetOptions = { k: number; maxTokens: number; countTokens: CountTokens };
export type DiverseOptions = {
  k: number;
  lambda?: number;
  maxPerLabel?: number;
  maxTokens?: number;
  countTokens?: CountTokens;
};

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new RangeError('vector length mismatch');
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  if (na === 0 || nb === 0) return 0; // a zero vector is similar to nothing
  return dot / Math.sqrt(na * nb);
}

export function formatExample(e: Example): string {
  return `Input: ${e.input}\nOutput: ${e.output}`;
}

function checkK(k: number): void {
  if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
}

type Scored = { ex: Example; vec: number[]; sim: number; idx: number };

export class FewShotSelector {
  private readonly items: Array<{ ex: Example; vec: number[] }>;

  constructor(examples: Example[], private readonly embed: Embedder) {
    const seen = new Set<string>();
    for (const e of examples) {
      if (seen.has(e.id)) throw new Error(`duplicate example id: ${e.id}`);
      seen.add(e.id);
    }
    // Embed once, up front. Queries are embedded per call.
    this.items = examples.map((ex) => ({ ex, vec: embed(ex.input) }));
  }

  get size(): number {
    return this.items.length;
  }

  /** Every example scored against the query, best first; ties keep insertion order. */
  private ranked(query: string): Scored[] {
    const q = this.embed(query);
    return this.items
      .map((it, idx) => ({ ex: it.ex, vec: it.vec, sim: cosine(q, it.vec), idx }))
      .sort((a, b) => b.sim - a.sim || a.idx - b.idx);
  }

  // L1
  select(query: string, k: number): Example[] {
    checkK(k);
    if (k === 0) return [];
    return this.ranked(query).slice(0, k).map((s) => s.ex);
  }

  // L2
  selectWithinBudget(query: string, opts: BudgetOptions): Example[] {
    checkK(opts.k);
    if (opts.maxTokens < 0) throw new RangeError('maxTokens must be >= 0');
    const out: Example[] = [];
    let left = opts.maxTokens;
    for (const s of this.ranked(query)) {
      if (out.length === opts.k) break;
      const cost = opts.countTokens(formatExample(s.ex));
      if (cost > left) continue; // skip it; a shorter, less similar one may still fit
      out.push(s.ex);
      left -= cost;
    }
    return out;
  }

  // L3: maximal marginal relevance with a per-label cap.
  selectDiverse(query: string, opts: DiverseOptions): Example[] {
    checkK(opts.k);
    const lambda = opts.lambda ?? 0.5;
    if (!(lambda >= 0 && lambda <= 1)) throw new RangeError('lambda must be in [0, 1]');
    const maxPerLabel = opts.maxPerLabel ?? Infinity;
    if (opts.maxTokens !== undefined && !opts.countTokens) throw new Error('countTokens is required with maxTokens');
    let left = opts.maxTokens ?? Infinity;

    const pool = this.ranked(query);
    const chosen: Scored[] = [];
    const perLabel = new Map<string, number>();

    while (chosen.length < opts.k) {
      let best: Scored | undefined;
      let bestScore = -Infinity;
      for (const c of pool) {
        const label = c.ex.label ?? '';
        if ((perLabel.get(label) ?? 0) >= maxPerLabel) continue;
        if (opts.countTokens && opts.countTokens(formatExample(c.ex)) > left) continue;
        let redundancy = 0;
        for (const p of chosen) redundancy = Math.max(redundancy, cosine(c.vec, p.vec));
        const score = lambda * c.sim - (1 - lambda) * redundancy;
        // Strict '>' keeps the earlier (more similar, then older) candidate on ties.
        if (score > bestScore) { bestScore = score; best = c; }
      }
      if (!best) break;
      chosen.push(best);
      pool.splice(pool.indexOf(best), 1);
      const label = best.ex.label ?? '';
      perLabel.set(label, (perLabel.get(label) ?? 0) + 1);
      if (opts.countTokens) left -= opts.countTokens(formatExample(best.ex));
    }
    return chosen.map((c) => c.ex);
  }
}
