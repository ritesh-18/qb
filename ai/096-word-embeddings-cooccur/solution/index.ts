export type Matrix = number[][];

/** mulberry32: a tiny seeded PRNG returning floats in [0, 1). */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{M}]+|\p{N}+/gu) ?? []);
}

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new RangeError('vectors must have the same length');
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}

const norm = (v: number[]) => Math.sqrt(v.reduce((s, x) => s + x * x, 0));
const matVec = (m: Matrix, v: number[]) => m.map((row) => row.reduce((s, x, j) => s + x * v[j]!, 0));
const matTVec = (m: Matrix, u: number[]) => {
  const out = new Array<number>(m[0]?.length ?? 0).fill(0);
  m.forEach((row, i) => row.forEach((x, j) => (out[j]! += x * u[i]!)));
  return out;
};

/**
 * Top-k singular triplets by power iteration with deflation.
 * U[d] and V[d] are the d-th left and right singular vectors. Stops early when the rest of the matrix is ~0.
 */
export function topSingular(
  matrix: Matrix,
  k: number,
  opts: { iterations?: number; seed?: number } = {},
): { values: number[]; U: number[][]; V: number[][] } {
  const { iterations = 100, seed = 1 } = opts;
  if (!Number.isInteger(k) || k < 1) throw new RangeError('k must be a positive integer');
  const rng = createRng(seed);
  const m = matrix.map((row) => [...row]); // deflation edits a copy
  const cols = m[0]?.length ?? 0;
  const values: number[] = [], U: number[][] = [], V: number[][] = [];

  for (let d = 0; d < Math.min(k, m.length, cols); d++) {
    let v = Array.from({ length: cols }, () => rng() - 0.5);
    for (let it = 0; it < iterations; it++) {
      const next = matTVec(m, matVec(m, v)); // (MᵀM)v
      const n = norm(next);
      if (n < 1e-12) break;
      v = next.map((x) => x / n);
    }
    v = v.map((x) => x / (norm(v) || 1));
    const mv = matVec(m, v);
    const sigma = norm(mv);
    if (sigma < 1e-9) break;
    // Fix the sign so results are reproducible: the largest |entry| of v is positive.
    const big = v.reduce((bi, x, i) => (Math.abs(x) > Math.abs(v[bi]!) ? i : bi), 0);
    const sign = v[big]! < 0 ? -1 : 1;
    v = v.map((x) => x * sign);
    const u = mv.map((x) => (x * sign) / sigma);
    values.push(sigma);
    U.push(u);
    V.push(v);
    for (let i = 0; i < m.length; i++) for (let j = 0; j < cols; j++) m[i]![j]! -= sigma * u[i]! * v[j]!;
  }
  return { values, U, V };
}

/** "a is to b as c is to ?": nearest words to b - a + c by cosine, excluding a, b and c. */
export function analogy(vectors: Map<string, number[]>, a: string, b: string, c: string, k = 1): string[] {
  const va = vectors.get(a), vb = vectors.get(b), vc = vectors.get(c);
  if (!va || !vb || !vc) throw new RangeError('unknown word in analogy');
  const target = vb.map((x, i) => x - va[i]! + vc[i]!);
  return [...vectors]
    .filter(([w]) => w !== a && w !== b && w !== c)
    .map(([w, v]) => ({ w, s: cosine(target, v) }))
    .sort((x, y) => y.s - x.s || (x.w < y.w ? -1 : 1))
    .slice(0, k)
    .map((x) => x.w);
}

export class CooccurrenceModel {
  readonly vocab: string[];
  private readonly index: Map<string, number>;
  private readonly C: Matrix;
  private vectors?: Map<string, number[]>;

  private constructor(vocab: string[], C: Matrix) {
    this.vocab = vocab;
    this.index = new Map(vocab.map((w, i) => [w, i]));
    this.C = C;
  }

  static fromText(text: string, opts: { window: number; minCount?: number }): CooccurrenceModel {
    const { window, minCount = 1 } = opts;
    if (!Number.isInteger(window) || window < 1) throw new RangeError('window must be a positive integer');
    const all = tokenize(text);
    const freq = new Map<string, number>();
    for (const t of all) freq.set(t, (freq.get(t) ?? 0) + 1);
    const vocab = [...freq]
      .filter(([, n]) => n >= minCount)
      .sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))
      .map(([w]) => w);
    const idx = new Map(vocab.map((w, i) => [w, i]));
    const ids = all.map((t) => idx.get(t)).filter((i): i is number => i !== undefined); // drop rare words first
    const C: Matrix = vocab.map(() => new Array<number>(vocab.length).fill(0));
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j <= i + window && j < ids.length; j++) {
        C[ids[i]!]![ids[j]!]! += 1;
        C[ids[j]!]![ids[i]!]! += 1;
      }
    }
    return new CooccurrenceModel(vocab, C);
  }

  indexOf(word: string): number {
    return this.index.get(word) ?? -1;
  }

  count(a: string, b: string): number {
    const i = this.indexOf(a), j = this.indexOf(b);
    return i < 0 || j < 0 ? 0 : this.C[i]![j]!;
  }

  matrix(): Matrix {
    return this.C.map((r) => [...r]);
  }

  // L2
  ppmi(opts: { alpha?: number } = {}): Matrix {
    const alpha = opts.alpha ?? 1;
    const n = this.vocab.length;
    const rows = this.C.map((r) => r.reduce((s, x) => s + x, 0));
    const total = rows.reduce((s, x) => s + x, 0);
    const cols = new Array<number>(n).fill(0);
    this.C.forEach((r) => r.forEach((x, j) => (cols[j]! += x)));
    // Context-distribution smoothing: raising counts to alpha < 1 gives rare contexts more mass.
    const colPow = cols.map((x) => Math.pow(x, alpha));
    const colPowSum = colPow.reduce((s, x) => s + x, 0);
    return this.C.map((r, i) =>
      r.map((c, j) => {
        if (c === 0) return 0;
        const pmi = Math.log((c / total) / ((rows[i]! / total) * (colPow[j]! / colPowSum)));
        return Math.max(0, pmi);
      }),
    );
  }

  // L3
  embed(dim: number, opts: { iterations?: number; seed?: number; alpha?: number } = {}): void {
    const { values, U } = topSingular(this.ppmi({ alpha: opts.alpha }), dim, opts);
    // word vector = row of U · sqrt(Σ); the square root is a common choice that works well for similarity.
    this.vectors = new Map(this.vocab.map((w, i) => [w, values.map((s, d) => U[d]![i]! * Math.sqrt(s))]));
  }

  vector(word: string): number[] {
    if (!this.vectors) throw new Error('call embed() first');
    const v = this.vectors.get(word);
    if (!v) throw new RangeError(`unknown word: ${word}`);
    return [...v];
  }

  vectorsMap(): Map<string, number[]> {
    if (!this.vectors) throw new Error('call embed() first');
    return new Map([...this.vectors].map(([w, v]) => [w, [...v]]));
  }

  similarity(a: string, b: string): number {
    return cosine(this.vector(a), this.vector(b));
  }

  mostSimilar(word: string, k: number): Array<{ word: string; score: number }> {
    const v = this.vector(word);
    return this.vocab
      .filter((w) => w !== word)
      .map((w) => ({ word: w, score: cosine(v, this.vector(w)) }))
      .sort((x, y) => y.score - x.score || (x.word < y.word ? -1 : 1))
      .slice(0, k);
  }
}
