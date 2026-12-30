// Write your solution here. Keep exported names and signatures.

export type Matrix = number[][];

export interface AttentionOptions {
  /** L2: mask[i][j] === true means query i may attend to key j. */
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

// L1
export function matmul(a: Matrix, b: Matrix): Matrix {
  throw new Error('TODO');
}

// L1
export function transpose(a: Matrix): Matrix {
  throw new Error('TODO');
}

// L1: row-wise stable softmax; an all -Infinity row becomes all zeros
export function softmaxRows(m: Matrix): Matrix {
  throw new Error('TODO');
}

// L1 (opts.mask and opts.causal: L2)
export function attention(Q: Matrix, K: Matrix, V: Matrix, opts: AttentionOptions = {}): AttentionResult {
  throw new Error('TODO');
}

// L2
export function causalMask(nq: number, nk: number = nq): boolean[][] {
  throw new Error('TODO');
}

// L3
export function splitHeads(m: Matrix, numHeads: number): Matrix[] {
  throw new Error('TODO');
}

// L3
export function concatHeads(heads: Matrix[]): Matrix {
  throw new Error('TODO');
}

// L3
export function multiHeadAttention(
  X: Matrix,
  w: MultiHeadWeights,
  numHeads: number,
  opts: { causal?: boolean } = {},
): MultiHeadResult {
  throw new Error('TODO');
}
