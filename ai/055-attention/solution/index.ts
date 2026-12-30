export type Matrix = number[][];

export interface AttentionOptions {
  /** mask[i][j] === true means query i may attend to key j. */
  mask?: boolean[][];
  /** L2: apply a causal mask (combined with `mask` if both are given). */
  causal?: boolean;
}

export interface AttentionResult {
  output: Matrix;
  weights: Matrix;
}

export interface MultiHeadWeights {
  Wq: Matrix;
  Wk: Matrix;
  Wv: Matrix;
  Wo: Matrix;
}

export interface MultiHeadResult {
  output: Matrix;
  /** One attention-weight matrix per head. */
  weights: Matrix[];
}

/** Returns [rows, cols] and checks the matrix is non-empty and rectangular. */
function shape(m: Matrix, name: string): [number, number] {
  if (m.length === 0 || m[0]!.length === 0) throw new RangeError(`${name} is empty`);
  const cols = m[0]!.length;
  for (const row of m) if (row.length !== cols) throw new RangeError(`${name} is ragged`);
  return [m.length, cols];
}

// ---------- L1 ----------

export function matmul(a: Matrix, b: Matrix): Matrix {
  const [n, k] = shape(a, 'a');
  const [k2, m] = shape(b, 'b');
  if (k !== k2) throw new RangeError(`cannot multiply ${n}x${k} by ${k2}x${m}`);
  const out: Matrix = Array.from({ length: n }, () => new Array<number>(m).fill(0));
  for (let i = 0; i < n; i++) {
    const ai = a[i]!, oi = out[i]!;
    for (let p = 0; p < k; p++) {
      const x = ai[p]!, bp = b[p]!; // i-p-j loop order walks b row by row (cache friendly)
      for (let j = 0; j < m; j++) oi[j]! += x * bp[j]!;
    }
  }
  return out;
}

export function transpose(a: Matrix): Matrix {
  const [n, m] = shape(a, 'a');
  return Array.from({ length: m }, (_, j) => Array.from({ length: n }, (_, i) => a[i]![j]!));
}

/** Row-wise stable softmax. A row that is entirely -Infinity becomes all zeros. */
export function softmaxRows(m: Matrix): Matrix {
  return m.map((row) => {
    const max = Math.max(...row);
    if (max === -Infinity) return row.map(() => 0);
    const exps = row.map((x) => Math.exp(x - max));
    const sum = exps.reduce((s, e) => s + e, 0);
    return exps.map((e) => e / sum);
  });
}

export function attention(Q: Matrix, K: Matrix, V: Matrix, opts: AttentionOptions = {}): AttentionResult {
  const [nq, d] = shape(Q, 'Q');
  const [nk, dk] = shape(K, 'K');
  const [nv] = shape(V, 'V');
  if (d !== dk) throw new RangeError(`Q has ${d} columns but K has ${dk}`);
  if (nk !== nv) throw new RangeError(`K has ${nk} rows but V has ${nv}`);

  const scale = 1 / Math.sqrt(d);
  const scores = matmul(Q, transpose(K)).map((row) => row.map((x) => x * scale));

  const masks: boolean[][][] = [];
  if (opts.causal) masks.push(causalMask(nq, nk));
  if (opts.mask) {
    if (opts.mask.length !== nq || opts.mask.some((r) => r.length !== nk)) throw new RangeError(`mask must be ${nq}x${nk}`);
    masks.push(opts.mask);
  }
  for (const mask of masks) {
    for (let i = 0; i < nq; i++) for (let j = 0; j < nk; j++) if (!mask[i]![j]) scores[i]![j] = -Infinity;
  }

  const weights = softmaxRows(scores);
  // A fully masked row has all-zero weights, so its output is a zero vector (never NaN).
  const output = matmul(weights, V);
  return { output, weights };
}

// ---------- L2 ----------

/**
 * Query i may see key j when j <= i + (nk - nq). With nk === nq this is the usual lower triangle.
 * With nk > nq (new queries appended after cached keys), the queries are the LAST nq positions.
 */
export function causalMask(nq: number, nk: number = nq): boolean[][] {
  if (!Number.isInteger(nq) || !Number.isInteger(nk) || nq < 1 || nk < nq) {
    throw new RangeError('causalMask needs integers with 1 <= nq <= nk');
  }
  const offset = nk - nq;
  return Array.from({ length: nq }, (_, i) => Array.from({ length: nk }, (_, j) => j <= i + offset));
}

// ---------- L3 ----------

export function splitHeads(m: Matrix, numHeads: number): Matrix[] {
  const [, cols] = shape(m, 'matrix');
  if (!Number.isInteger(numHeads) || numHeads < 1 || cols % numHeads !== 0) {
    throw new RangeError(`${cols} columns cannot be split into ${numHeads} heads`);
  }
  const dh = cols / numHeads;
  return Array.from({ length: numHeads }, (_, h) => m.map((row) => row.slice(h * dh, (h + 1) * dh)));
}

export function concatHeads(heads: Matrix[]): Matrix {
  if (heads.length === 0) throw new RangeError('no heads');
  const rows = heads[0]!.length;
  if (heads.some((h) => h.length !== rows)) throw new RangeError('heads have different row counts');
  return Array.from({ length: rows }, (_, i) => heads.flatMap((h) => h[i]!));
}

export function multiHeadAttention(
  X: Matrix,
  w: MultiHeadWeights,
  numHeads: number,
  opts: { causal?: boolean } = {},
): MultiHeadResult {
  const Q = splitHeads(matmul(X, w.Wq), numHeads);
  const K = splitHeads(matmul(X, w.Wk), numHeads);
  const V = splitHeads(matmul(X, w.Wv), numHeads);
  const results = Q.map((q, h) => attention(q, K[h]!, V[h]!, { causal: opts.causal }));
  const output = matmul(concatHeads(results.map((r) => r.output)), w.Wo);
  return { output, weights: results.map((r) => r.weights) };
}
