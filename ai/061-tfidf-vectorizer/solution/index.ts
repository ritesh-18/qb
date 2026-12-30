export interface SparseVector {
  /** Vocabulary indices, strictly increasing. */
  indices: number[];
  values: number[];
}

export interface TfidfOptions {
  /** L2: 'l2' (default) scales each vector to length 1; 'none' leaves raw tf-idf. */
  norm?: 'l2' | 'none';
  /** L2: use 1 + ln(tf) instead of tf. Default false. */
  sublinearTf?: boolean;
  /** L3: smallest and largest n-gram size. Default [1, 1]. */
  ngramRange?: [number, number];
  /** L3: keep terms that appear in at least this many documents. Default 1. */
  minDf?: number;
  /** L3: keep terms that appear in at most this FRACTION of documents, in (0, 1]. Default 1. */
  maxDf?: number;
  /** L3: keep only the most frequent terms across the corpus. Default: no limit. */
  maxFeatures?: number;
}

export function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

export function termFrequencies(text: string): Map<string, number> {
  const tf = new Map<string, number>();
  for (const t of tokenize(text)) tf.set(t, (tf.get(t) ?? 0) + 1);
  return tf;
}

const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export class TfidfVectorizer {
  private readonly opts: Required<Omit<TfidfOptions, 'maxFeatures'>> & { maxFeatures: number };
  private vocab: string[] = [];
  private index = new Map<string, number>();
  private idfs: number[] = [];
  private fitted = false;

  constructor(opts: TfidfOptions = {}) {
    const o = { norm: 'l2' as const, sublinearTf: false, ngramRange: [1, 1] as [number, number], minDf: 1, maxDf: 1, maxFeatures: Infinity, ...opts };
    const [lo, hi] = o.ngramRange;
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo < 1 || hi < lo) throw new RangeError('invalid ngramRange');
    if (!Number.isInteger(o.minDf) || o.minDf < 1) throw new RangeError('minDf must be an integer >= 1');
    if (!(o.maxDf > 0 && o.maxDf <= 1)) throw new RangeError('maxDf must be a fraction in (0, 1]');
    if (o.maxFeatures !== Infinity && (!Number.isInteger(o.maxFeatures) || o.maxFeatures < 1)) {
      throw new RangeError('maxFeatures must be an integer >= 1');
    }
    this.opts = o;
  }

  /** Word n-grams for every n in ngramRange, joined with a single space. */
  private terms(text: string): Map<string, number> {
    const tokens = tokenize(text);
    const [lo, hi] = this.opts.ngramRange;
    const counts = new Map<string, number>();
    for (let n = lo; n <= hi; n++) {
      for (let i = 0; i + n <= tokens.length; i++) {
        const term = tokens.slice(i, i + n).join(' ');
        counts.set(term, (counts.get(term) ?? 0) + 1);
      }
    }
    return counts;
  }

  // ---------- L1 ----------

  fit(docs: string[]): this {
    if (docs.length === 0) throw new RangeError('no documents');
    const df = new Map<string, number>();
    const total = new Map<string, number>();
    for (const doc of docs) {
      for (const [t, c] of this.terms(doc)) {
        df.set(t, (df.get(t) ?? 0) + 1);
        total.set(t, (total.get(t) ?? 0) + c);
      }
    }
    const n = docs.length;
    const { minDf, maxDf, maxFeatures } = this.opts;
    let kept = [...df.keys()].filter((t) => df.get(t)! >= minDf && df.get(t)! <= maxDf * n);
    if (kept.length > maxFeatures) {
      kept = kept.sort((a, b) => total.get(b)! - total.get(a)! || byString(a, b)).slice(0, maxFeatures);
    }
    if (kept.length === 0) throw new RangeError('after filtering, no terms remain');
    this.vocab = kept.sort(byString);
    this.index = new Map(this.vocab.map((t, i) => [t, i]));
    // Smooth idf (the scikit-learn default): as if one extra document contained every term.
    this.idfs = this.vocab.map((t) => Math.log((1 + n) / (1 + df.get(t)!)) + 1);
    this.fitted = true;
    return this;
  }

  get vocabulary(): string[] {
    this.ensureFitted();
    return [...this.vocab];
  }

  indexOf(term: string): number {
    this.ensureFitted();
    return this.index.get(term) ?? -1;
  }

  transformCounts(doc: string): SparseVector {
    this.ensureFitted();
    const pairs: Array<[number, number]> = [];
    for (const [t, c] of this.terms(doc)) {
      const i = this.index.get(t);
      if (i !== undefined) pairs.push([i, c]); // terms outside the vocabulary are ignored
    }
    pairs.sort((a, b) => a[0] - b[0]);
    return { indices: pairs.map((p) => p[0]), values: pairs.map((p) => p[1]) };
  }

  // ---------- L2 ----------

  idf(term: string): number {
    const i = this.indexOf(term);
    if (i < 0) throw new RangeError(`unknown term "${term}"`);
    return this.idfs[i]!;
  }

  transform(doc: string): SparseVector {
    const { indices, values } = this.transformCounts(doc);
    const out = values.map((tf, k) => (this.opts.sublinearTf ? 1 + Math.log(tf) : tf) * this.idfs[indices[k]!]!);
    if (this.opts.norm === 'l2') {
      const len = Math.hypot(...out);
      if (len > 0) for (let k = 0; k < out.length; k++) out[k] = out[k]! / len;
    }
    return { indices, values: out };
  }

  fitTransform(docs: string[]): SparseVector[] {
    this.fit(docs);
    return docs.map((d) => this.transform(d));
  }

  private ensureFitted() {
    if (!this.fitted) throw new Error('vectorizer is not fitted');
  }
}

/** Cosine similarity of two sparse vectors with sorted indices. A zero vector gives 0. */
export function cosineSimilarity(a: SparseVector, b: SparseVector): number {
  let dot = 0;
  let i = 0, j = 0;
  // Merge walk over two sorted index lists: O(|a| + |b|).
  while (i < a.indices.length && j < b.indices.length) {
    if (a.indices[i] === b.indices[j]) dot += a.values[i++]! * b.values[j++]!;
    else if (a.indices[i]! < b.indices[j]!) i++;
    else j++;
  }
  const na = Math.hypot(...a.values), nb = Math.hypot(...b.values);
  return na === 0 || nb === 0 ? 0 : dot / (na * nb);
}
