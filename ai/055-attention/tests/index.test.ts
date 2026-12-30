import { describe, it, expect } from 'vitest';
import {
  matmul,
  transpose,
  softmaxRows,
  attention,
  causalMask,
  splitHeads,
  concatHeads,
  multiHeadAttention,
  type Matrix,
} from '../src/index';

const identity = (n: number): Matrix =>
  Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));

function expectClose(actual: Matrix, expected: Matrix, digits = 10) {
  expect(actual.length).toBe(expected.length);
  actual.forEach((row, i) => {
    expect(row.length).toBe(expected[i]!.length);
    row.forEach((x, j) => expect(x).toBeCloseTo(expected[i]![j]!, digits));
  });
}

describe('L1 · matmul and single-head attention', () => {
  it('matmul multiplies an (n x k) by a (k x m) matrix', () => {
    expect(matmul([[1, 2], [3, 4]], [[5, 6], [7, 8]])).toEqual([[19, 22], [43, 50]]);
    expect(matmul([[1, 2, 3]], [[1], [1], [1]])).toEqual([[6]]);
  });

  it('matmul rejects incompatible, empty or ragged shapes', () => {
    expect(() => matmul([[1, 2]], [[1, 2]])).toThrow(RangeError);
    expect(() => matmul([], [[1]])).toThrow(RangeError);
    expect(() => matmul([[1, 2], [3]], [[1], [1]])).toThrow(RangeError);
  });

  it('transpose and softmaxRows', () => {
    expect(transpose([[1, 2, 3], [4, 5, 6]])).toEqual([[1, 4], [2, 5], [3, 6]]);
    const s = softmaxRows([[0, 0], [1000, 1000]]);
    expect(s).toEqual([[0.5, 0.5], [0.5, 0.5]]);
  });

  it('attention scales scores by 1/sqrt(d) and mixes the rows of V', () => {
    const Q = [[1, 0]];
    const K = [[1, 0], [0, 1]];
    const V = [[1, 2], [3, 4]];
    const { output, weights } = attention(Q, K, V);
    const a = Math.exp(1 / Math.SQRT2), b = Math.exp(0);
    const w0 = a / (a + b), w1 = b / (a + b);
    expectClose(weights, [[w0, w1]]);
    expectClose(output, [[w0 * 1 + w1 * 3, w0 * 2 + w1 * 4]]);
  });

  it('each row of weights sums to 1; output has shape (nq x dv)', () => {
    const Q = [[1, 2, 3], [0, 0, 1]];
    const K = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 1]];
    const V = [[1], [2], [3], [4]];
    const { output, weights } = attention(Q, K, V);
    expect(output.length).toBe(2);
    expect(output[0]!.length).toBe(1);
    for (const row of weights) expect(row.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
  });

  it('is stable for large scores and rejects mismatched shapes', () => {
    const { output } = attention([[1000, 1000]], [[1000, 1000], [999, 999]], [[1], [2]]);
    expect(Number.isFinite(output[0]![0])).toBe(true);
    expect(() => attention([[1, 2]], [[1, 2, 3]], [[1]])).toThrow(RangeError);
    expect(() => attention([[1, 2]], [[1, 2]], [[1], [2]])).toThrow(RangeError);
  });
});

describe('L2 · causal and custom masks', () => {
  it('causalMask is lower-triangular for a square mask', () => {
    expect(causalMask(3)).toEqual([
      [true, false, false],
      [true, true, false],
      [true, true, true],
    ]);
  });

  it('causalMask with more keys than queries treats queries as the last positions', () => {
    // 2 new tokens after 3 cached ones: query 0 is position 3, query 1 is position 4
    expect(causalMask(2, 5)).toEqual([
      [true, true, true, true, false],
      [true, true, true, true, true],
    ]);
    expect(() => causalMask(3, 2)).toThrow(RangeError);
  });

  it('with causal: true, the first query only sees the first key', () => {
    const X = [[1, 0], [0, 1], [1, 1]];
    const V = [[10], [20], [30]];
    const { output, weights } = attention(X, X, V, { causal: true });
    expect(weights[0]).toEqual([1, 0, 0]);
    expect(output[0]![0]).toBe(10);
    expect(weights[1]![2]).toBe(0);
  });

  it('future rows do not change earlier outputs under a causal mask', () => {
    const X1 = [[1, 2], [3, 4], [5, 6]];
    const X2 = [[1, 2], [3, 4], [-50, 99]];
    const a = attention(X1, X1, X1, { causal: true }).output;
    const b = attention(X2, X2, X2, { causal: true }).output;
    expectClose(a.slice(0, 2), b.slice(0, 2));
  });

  it('a custom mask blocks keys; a fully masked row gives zero weights and a zero output', () => {
    const Q = [[1, 0], [0, 1]];
    const K = [[1, 0], [0, 1]];
    const V = [[1, 2], [3, 4]];
    const { output, weights } = attention(Q, K, V, { mask: [[false, true], [false, false]] });
    expect(weights).toEqual([[0, 1], [0, 0]]);
    expect(output).toEqual([[3, 4], [0, 0]]);
  });

  it('rejects a mask with the wrong shape', () => {
    expect(() => attention([[1]], [[1], [1]], [[1], [1]], { mask: [[true]] })).toThrow(RangeError);
  });
});

describe('L3 · multi-head attention', () => {
  const X = [[1, 0, 2, 1], [0, 1, 1, 0], [2, 1, 0, 1]];

  it('splitHeads and concatHeads are inverses', () => {
    const heads = splitHeads(X, 2);
    expect(heads[0]).toEqual([[1, 0], [0, 1], [2, 1]]);
    expect(heads[1]).toEqual([[2, 1], [1, 0], [0, 1]]);
    expect(concatHeads(heads)).toEqual(X);
  });

  it('rejects a model width that does not divide by the number of heads', () => {
    expect(() => splitHeads(X, 3)).toThrow(RangeError);
    const I = identity(4);
    expect(() => multiHeadAttention(X, { Wq: I, Wk: I, Wv: I, Wo: I }, 3)).toThrow(RangeError);
  });

  it('one head with identity weights equals plain attention(X, X, X)', () => {
    const I = identity(4);
    const mha = multiHeadAttention(X, { Wq: I, Wk: I, Wv: I, Wo: I }, 1);
    expectClose(mha.output, attention(X, X, X).output);
    expect(mha.weights.length).toBe(1);
  });

  it('two heads attend independently over their own slice of the columns', () => {
    const I = identity(4);
    const mha = multiHeadAttention(X, { Wq: I, Wk: I, Wv: I, Wo: I }, 2);
    const [h0, h1] = splitHeads(X, 2);
    const expected = concatHeads([attention(h0!, h0!, h0!).output, attention(h1!, h1!, h1!).output]);
    expectClose(mha.output, expected);
    expect(mha.weights.length).toBe(2);
    // the heads see different features, so their attention patterns differ
    expect(mha.weights[0]).not.toEqual(mha.weights[1]);
  });

  it('applies the projections: Wq, Wk, Wv before attention and Wo after', () => {
    const Wq = [[1, 0, 0, 0], [0, 2, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
    const Wk = identity(4);
    const Wv = [[0, 0, 0, 1], [0, 0, 1, 0], [0, 1, 0, 0], [1, 0, 0, 0]];
    const Wo = [[2, 0, 0, 0], [0, 2, 0, 0], [0, 0, 2, 0], [0, 0, 0, 2]];
    const mha = multiHeadAttention(X, { Wq, Wk, Wv, Wo }, 2);
    const Q = splitHeads(matmul(X, Wq), 2), K = splitHeads(X, 2), V = splitHeads(matmul(X, Wv), 2);
    const heads = [0, 1].map((h) => attention(Q[h]!, K[h]!, V[h]!).output);
    expectClose(mha.output, matmul(concatHeads(heads), Wo));
  });

  it('causal multi-head attention: row 0 depends only on token 0', () => {
    const I = identity(4);
    const w = { Wq: I, Wk: I, Wv: I, Wo: I };
    const a = multiHeadAttention(X, w, 2, { causal: true }).output;
    const b = multiHeadAttention([X[0]!, [9, 9, 9, 9], [-9, 0, 9, 0]], w, 2, { causal: true }).output;
    expectClose([a[0]!], [b[0]!]);
    expectClose([a[0]!], [X[0]!]); // token 0 can only attend to itself
  });
});
