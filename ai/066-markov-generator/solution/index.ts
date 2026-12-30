// Reference solution: word-level Markov text generator.

export type StopReason = 'stop' | 'max' | 'dead-end' | 'overlap';
export type GenerateResult = { text: string; words: string[]; stoppedBy: StopReason };
export type GenerateOptions = {
  rng: () => number;
  maxWords?: number;
  start?: string[];
  stopTokens?: string[];
  // L3
  temperature?: number;
  maxOverlap?: number;
};

const SEP = '\u0000';

export class MarkovChain {
  readonly order: number;
  private readonly chain = new Map<string, Map<string, number>>();
  private readonly starts: string[][] = [];
  private readonly texts: string[][] = [];
  private readonly spanCache = new Map<number, Set<string>>();

  constructor(order = 1) {
    if (!Number.isInteger(order) || order < 1) throw new RangeError('order must be a positive integer');
    this.order = order;
  }

  // ---------- L1 ----------

  train(text: string): void {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length <= this.order) return; // no transition to learn
    this.texts.push(words);
    this.spanCache.clear();
    this.starts.push(words.slice(0, this.order));
    for (let i = 0; i + this.order < words.length; i++) {
      const key = words.slice(i, i + this.order).join(SEP);
      let next = this.chain.get(key);
      if (!next) this.chain.set(key, (next = new Map()));
      const w = words[i + this.order]!;
      next.set(w, (next.get(w) ?? 0) + 1);
    }
  }

  transitions(state: string[]): Map<string, number> {
    if (state.length !== this.order) throw new RangeError(`state must have exactly ${this.order} words`);
    return new Map(this.chain.get(state.join(SEP)) ?? []);
  }

  get startStates(): string[][] {
    return this.starts.map((s) => [...s]);
  }

  // ---------- L2 + L3 ----------

  generate(opts: GenerateOptions): GenerateResult {
    const { rng, maxWords = 50, stopTokens = [], temperature = 1, maxOverlap } = opts;
    if (this.starts.length === 0 && !opts.start) throw new Error('chain is untrained');
    if (!Number.isInteger(maxWords) || maxWords < 1) throw new RangeError('maxWords must be a positive integer');
    if (!(temperature > 0) || !Number.isFinite(temperature)) throw new RangeError('temperature must be > 0');
    if (maxOverlap !== undefined && (!Number.isInteger(maxOverlap) || maxOverlap <= this.order)) {
      // order + 1 consecutive words always come from training, so the limit must be above order
      throw new RangeError('maxOverlap must be an integer greater than order');
    }

    let start = opts.start;
    if (start) {
      if (start.length < this.order) throw new RangeError(`start must have at least ${this.order} words`);
    } else {
      start = this.starts[Math.min(this.starts.length - 1, Math.floor(rng() * this.starts.length))]!;
    }

    const words = [...start];
    const forbidden = maxOverlap === undefined ? null : this.spans(maxOverlap + 1);
    const done = (stoppedBy: StopReason): GenerateResult => ({ text: words.join(' '), words, stoppedBy });

    while (true) {
      if (words.length >= maxWords) return done('max');
      const next = this.chain.get(words.slice(-this.order).join(SEP));
      if (!next || next.size === 0) return done('dead-end');

      let candidates = [...next.entries()];
      if (forbidden && words.length >= maxOverlap!) {
        const tail = words.slice(-maxOverlap!);
        candidates = candidates.filter(([w]) => !forbidden.has([...tail, w].join(SEP)));
        if (candidates.length === 0) return done('overlap');
      }

      const word = pick(candidates, temperature, rng);
      words.push(word);
      if (stopTokens.some((s) => word.endsWith(s))) return done('stop');
    }
  }

  /** All runs of `len` consecutive training words, as keys. Cached per length. */
  private spans(len: number): Set<string> {
    let set = this.spanCache.get(len);
    if (!set) {
      set = new Set();
      for (const words of this.texts) {
        for (let i = 0; i + len <= words.length; i++) set.add(words.slice(i, i + len).join(SEP));
      }
      this.spanCache.set(len, set);
    }
    return set;
  }
}

function pick(candidates: Array<[string, number]>, temperature: number, rng: () => number): string {
  // Divide by the max count first so count^(1/T) can't overflow to Infinity at low T.
  const max = Math.max(...candidates.map(([, c]) => c));
  const weights = candidates.map(([, c]) => Math.pow(c / max, 1 / temperature));
  const total = weights.reduce((a, b) => a + b, 0);
  const r = rng() * total;
  let cum = 0;
  for (let i = 0; i < candidates.length; i++) {
    cum += weights[i]!;
    if (r < cum) return candidates[i]![0];
  }
  return candidates[candidates.length - 1]![0];
}
