export type Embedder = (text: string) => number[];
export type Prediction = { intent: string; score: number };

export const UNKNOWN = 'unknown';

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new RangeError(`dimension mismatch: ${a.length} vs ${b.length}`);
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!, y = b[i]!;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  if (na === 0 || nb === 0) return 0; // a zero vector has no direction
  return dot / Math.sqrt(na * nb);
}

export class IntentClassifier {
  private readonly embed: Embedder;
  private readonly threshold: number | undefined;
  // Keep a running sum and count per intent: the centroid is sum / n, updated in O(d).
  private readonly sums = new Map<string, { sum: number[]; n: number }>();
  private readonly labeled = new Set<string>();
  private dim: number | undefined;

  constructor(opts: { embed: Embedder; threshold?: number }) {
    this.embed = opts.embed;
    this.threshold = opts.threshold;
  }

  addExample(intent: string, text: string): void {
    const name = intent.trim();
    if (!name) throw new Error('intent must be a non-empty string');
    if (name === UNKNOWN) throw new Error(`"${UNKNOWN}" is a reserved intent name`);
    const v = this.embed(text);
    if (this.dim !== undefined && v.length !== this.dim) {
      throw new RangeError(`dimension mismatch: expected ${this.dim}, got ${v.length}`);
    }
    this.dim = v.length;
    const entry = this.sums.get(name) ?? { sum: new Array<number>(v.length).fill(0), n: 0 };
    v.forEach((x, i) => { entry.sum[i]! += x; });
    entry.n++;
    this.sums.set(name, entry);
    this.labeled.add(text);
  }

  intents(): string[] {
    return [...this.sums.keys()].sort();
  }

  centroid(intent: string): number[] | undefined {
    const e = this.sums.get(intent);
    return e ? e.sum.map((x) => x / e.n) : undefined;
  }

  scores(text: string): Prediction[] {
    if (this.sums.size === 0) throw new Error('no intents: add examples first');
    const q = this.embed(text);
    const out: Prediction[] = [];
    for (const name of this.sums.keys()) out.push({ intent: name, score: cosine(q, this.centroid(name)!) });
    return out.sort((a, b) => b.score - a.score || (a.intent < b.intent ? -1 : a.intent > b.intent ? 1 : 0));
  }

  classify(text: string): Prediction {
    const best = this.scores(text)[0]!;
    if (this.threshold !== undefined && best.score < this.threshold) return { intent: UNKNOWN, score: best.score };
    return best;
  }

  margin(text: string): number {
    if (this.sums.size < 2) throw new Error('margin needs at least two intents');
    const [a, b] = this.scores(text);
    return a!.score - b!.score;
  }

  /** Margin sampling: the texts the model is least sure about are the most useful to label next. */
  pickUncertain(texts: string[], k: number): string[] {
    if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
    if (this.sums.size < 2) throw new Error('pickUncertain needs at least two intents');
    const seen = new Set<string>();
    const candidates: Array<{ text: string; m: number }> = [];
    for (const t of texts) {
      if (seen.has(t) || this.labeled.has(t)) continue;
      seen.add(t);
      candidates.push({ text: t, m: this.margin(t) });
    }
    // Array.prototype.sort is stable, so equal margins keep input order.
    return candidates.sort((a, b) => a.m - b.m).slice(0, k).map((c) => c.text);
  }
}
