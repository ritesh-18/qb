export interface NaiveBayesOptions {
  /** Laplace / additive smoothing. Must be > 0. Default 1. */
  alpha?: number;
}

export interface Feature {
  word: string;
  score: number;
}

export interface Contribution {
  word: string;
  count: number;
  contribution: number;
}

export interface Explanation {
  predicted: string;
  runnerUp: string;
  contributions: Contribution[];
}

export function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

const byWord = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export class NaiveBayes {
  private readonly alpha: number;
  private _classes: string[] = [];
  private docCount = new Map<string, number>();
  private wordCounts = new Map<string, Map<string, number>>(); // class -> word -> count
  private totalWords = new Map<string, number>(); // class -> total tokens
  private vocab = new Set<string>();
  private nDocs = 0;

  constructor(opts: NaiveBayesOptions = {}) {
    const alpha = opts.alpha ?? 1;
    if (!(alpha > 0)) throw new RangeError('alpha must be > 0');
    this.alpha = alpha;
  }

  // ---------- L1 ----------

  fit(docs: string[], labels: string[]): this {
    if (docs.length !== labels.length) throw new RangeError('docs and labels differ in length');
    if (docs.length === 0) throw new RangeError('no training documents');
    this.docCount = new Map();
    this.wordCounts = new Map();
    this.totalWords = new Map();
    this.vocab = new Set();
    this.nDocs = docs.length;
    docs.forEach((doc, i) => {
      const c = labels[i]!;
      this.docCount.set(c, (this.docCount.get(c) ?? 0) + 1);
      let wc = this.wordCounts.get(c);
      if (!wc) this.wordCounts.set(c, (wc = new Map()));
      for (const w of tokenize(doc)) {
        wc.set(w, (wc.get(w) ?? 0) + 1);
        this.totalWords.set(c, (this.totalWords.get(c) ?? 0) + 1);
        this.vocab.add(w);
      }
    });
    this._classes = [...this.docCount.keys()].sort(byWord);
    return this;
  }

  get classes(): string[] {
    return [...this._classes];
  }

  get vocabularySize(): number {
    return this.vocab.size;
  }

  prior(cls: string): number {
    return this.docCount.get(this.checkClass(cls))! / this.nDocs;
  }

  wordProb(word: string, cls: string): number {
    return Math.exp(this.logWordProb(word, cls));
  }

  predict(text: string): string {
    const scores = this.jointLog(text);
    let best = this._classes[0]!;
    for (const c of this._classes) if (scores.get(c)! > scores.get(best)!) best = c; // strict: sorted order wins ties
    return best;
  }

  // ---------- L2 ----------

  predictLogProba(text: string): Record<string, number> {
    const joint = this.jointLog(text);
    // log-sum-exp: normalise without ever leaving log space
    const max = Math.max(...joint.values());
    let sum = 0;
    for (const v of joint.values()) sum += Math.exp(v - max);
    const logZ = max + Math.log(sum);
    const out: Record<string, number> = {};
    for (const c of this._classes) out[c] = joint.get(c)! - logZ;
    return out;
  }

  predictProba(text: string): Record<string, number> {
    const lp = this.predictLogProba(text);
    const out: Record<string, number> = {};
    for (const c of this._classes) out[c] = Math.exp(lp[c]!);
    return out;
  }

  // ---------- L3 ----------

  topFeatures(cls: string, k: number): Feature[] {
    this.checkClass(cls);
    this.needTwoClasses();
    // "rest" pools the counts of every other class, smoothed the same way
    const restCounts = new Map<string, number>();
    let restTotal = 0;
    for (const c of this._classes) {
      if (c === cls) continue;
      for (const [w, n] of this.wordCounts.get(c)!) restCounts.set(w, (restCounts.get(w) ?? 0) + n);
      restTotal += this.totalWords.get(c) ?? 0;
    }
    const V = this.vocab.size;
    const restLog = (w: string) => Math.log(((restCounts.get(w) ?? 0) + this.alpha) / (restTotal + this.alpha * V));
    return [...this.vocab]
      .map((word) => ({ word, score: this.logWordProb(word, cls) - restLog(word) }))
      .sort((a, b) => b.score - a.score || byWord(a.word, b.word))
      .slice(0, k);
  }

  explain(text: string, k = 5): Explanation {
    this.needTwoClasses();
    const joint = this.jointLog(text);
    const ranked = [...this._classes].sort((a, b) => joint.get(b)! - joint.get(a)! || byWord(a, b));
    const [predicted, runnerUp] = [ranked[0]!, ranked[1]!];
    const counts = new Map<string, number>();
    for (const w of tokenize(text)) if (this.vocab.has(w)) counts.set(w, (counts.get(w) ?? 0) + 1);
    const contributions = [...counts]
      .map(([word, count]) => ({
        word,
        count,
        contribution: count * (this.logWordProb(word, predicted) - this.logWordProb(word, runnerUp)),
      }))
      .sort((a, b) => b.contribution - a.contribution || byWord(a.word, b.word))
      .slice(0, k);
    return { predicted, runnerUp, contributions };
  }

  // ---------- helpers ----------

  private logWordProb(word: string, cls: string): number {
    const wc = this.wordCounts.get(this.checkClass(cls))!;
    const count = wc.get(word) ?? 0;
    return Math.log((count + this.alpha) / ((this.totalWords.get(cls) ?? 0) + this.alpha * this.vocab.size));
  }

  /** log P(c) + Σ log P(w|c) over in-vocabulary tokens. Unseen words carry no evidence, so skip them. */
  private jointLog(text: string): Map<string, number> {
    if (this._classes.length === 0) throw new Error('model is not fitted');
    const tokens = tokenize(text).filter((w) => this.vocab.has(w));
    const out = new Map<string, number>();
    for (const c of this._classes) {
      let s = Math.log(this.prior(c));
      for (const w of tokens) s += this.logWordProb(w, c);
      out.set(c, s);
    }
    return out;
  }

  private checkClass(cls: string): string {
    if (!this.docCount.has(cls)) throw new RangeError(`unknown class ${cls}`);
    return cls;
  }

  private needTwoClasses() {
    if (this._classes.length < 2) throw new Error('need at least 2 classes');
  }
}
