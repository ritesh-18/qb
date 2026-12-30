// Reference solution: n-gram language model with add-k smoothing, perplexity and backoff sampling.

export const BOS = '<s>';
export const EOS = '</s>';
const SEP = '\u0000';

export type GenerateOptions = { rng: () => number; maxTokens?: number; prefix?: string[] };

export class NGramModel {
  readonly order: number;
  readonly k: number;
  /** context key (last m-1 tokens, for every m in 1..order) → next word → count */
  private readonly table = new Map<string, Map<string, number>>();
  private readonly totals = new Map<string, number>();
  private readonly vocab = new Set<string>();

  constructor(order = 2, opts: { k?: number } = {}) {
    if (!Number.isInteger(order) || order < 1) throw new RangeError('order must be a positive integer');
    const k = opts.k ?? 0;
    if (!(k >= 0) || !Number.isFinite(k)) throw new RangeError('k must be a finite number >= 0');
    this.order = order;
    this.k = k;
  }

  // ---------- L1 ----------

  train(sentences: string[][]): void {
    const pad = this.order - 1;
    for (const tokens of sentences) {
      const seq = [...new Array<string>(pad).fill(BOS), ...tokens, EOS];
      for (let i = pad; i < seq.length; i++) {
        const word = seq[i]!;
        this.vocab.add(word);
        // record the word after every context length 0..order-1 (needed for backoff)
        for (let m = 0; m <= pad; m++) {
          const key = seq.slice(i - m, i).join(SEP);
          let next = this.table.get(key);
          if (!next) this.table.set(key, (next = new Map()));
          next.set(word, (next.get(word) ?? 0) + 1);
          this.totals.set(key, (this.totals.get(key) ?? 0) + 1);
        }
      }
    }
  }

  private checkContext(context: string[]): string {
    if (context.length !== this.order - 1) {
      throw new RangeError(`context must have exactly ${this.order - 1} tokens`);
    }
    return context.join(SEP);
  }

  count(context: string[], word: string): number {
    return this.table.get(this.checkContext(context))?.get(word) ?? 0;
  }

  contextCount(context: string[]): number {
    return this.totals.get(this.checkContext(context)) ?? 0;
  }

  // ---------- L2 ----------

  /** Distinct tokens that can be predicted: every training word plus </s>, never <s>. */
  get vocabSize(): number {
    return this.vocab.size;
  }

  prob(context: string[], word: string): number {
    const key = this.checkContext(context);
    const c = this.table.get(key)?.get(word) ?? 0;
    const total = this.totals.get(key) ?? 0;
    if (this.k === 0) return total === 0 ? 0 : c / total; // avoid 0/0 for unseen contexts
    return (c + this.k) / (total + this.k * this.vocab.size);
  }

  perplexity(sentences: string[][]): number {
    const pad = this.order - 1;
    let logSum = 0;
    let n = 0;
    for (const tokens of sentences) {
      const seq = [...new Array<string>(pad).fill(BOS), ...tokens, EOS];
      for (let i = pad; i < seq.length; i++) {
        const p = this.prob(seq.slice(i - pad, i), seq[i]!);
        if (p === 0) return Infinity;
        logSum += Math.log(p); // sum logs: multiplying many small numbers underflows to 0
        n++;
      }
    }
    if (n === 0) throw new RangeError('perplexity needs at least one sentence');
    return Math.exp(-logSum / n);
  }

  // ---------- L3 ----------

  /** Raw continuation counts from the longest seen context (stupid-backoff style). */
  nextCounts(context: string[]): { contextUsed: string[]; counts: Map<string, number> } {
    const pad = this.order - 1;
    // left-pad with <s> so a short context still means "start of sentence", then keep the last `pad` tokens
    const history = pad === 0 ? [] : [...new Array<string>(pad).fill(BOS), ...context].slice(-pad);
    for (let m = history.length; m >= 0; m--) {
      const ctx = history.slice(history.length - m);
      const next = this.table.get(ctx.join(SEP));
      if (next && next.size > 0) return { contextUsed: ctx, counts: new Map(next) };
    }
    return { contextUsed: [], counts: new Map() };
  }

  generate(opts: GenerateOptions): string[] {
    const { rng, maxTokens = 50, prefix = [] } = opts;
    if (this.vocab.size === 0) throw new Error('model is untrained');
    if (!Number.isInteger(maxTokens) || maxTokens < 0) throw new RangeError('maxTokens must be a non-negative integer');
    const history = [...prefix];
    const out: string[] = [];
    while (out.length < maxTokens) {
      const { counts } = this.nextCounts(history);
      const word = sample(counts, rng);
      if (word === EOS) break;
      out.push(word);
      history.push(word);
    }
    return out;
  }
}

/** Weighted pick; candidates are sorted so the result depends only on the counts and rng. */
function sample(counts: Map<string, number>, rng: () => number): string {
  const keys = [...counts.keys()].sort();
  let total = 0;
  for (const k of keys) total += counts.get(k)!;
  const r = rng() * total;
  let cum = 0;
  for (const k of keys) {
    cum += counts.get(k)!;
    if (r < cum) return k;
  }
  return keys[keys.length - 1]!; // guards against rng() returning exactly 1
}
