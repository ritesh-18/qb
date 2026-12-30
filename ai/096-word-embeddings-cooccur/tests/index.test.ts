import { describe, it, expect } from 'vitest';
import { CooccurrenceModel, analogy, cosine, tokenize, topSingular } from '../src/index';

const CORPUS = [
  'the cat drinks milk', 'the dog drinks milk', 'the cat eats fish', 'the dog eats meat',
  'the cat chases the dog', 'the dog chases the cat',
  'the car needs fuel', 'the truck needs fuel', 'the car has wheels', 'the truck has wheels',
  'the car drives on roads', 'the truck drives on roads',
].join(' . ');

describe('L1 · co-occurrence matrix with a window', () => {
  it('tokenizes to lowercase words and numbers', () => {
    expect(tokenize('The Cat, the CAT! 42 times.')).toEqual(['the', 'cat', 'the', 'cat', '42', 'times']);
    expect(tokenize('')).toEqual([]);
  });

  it('orders the vocab by frequency, then alphabetically', () => {
    const m = CooccurrenceModel.fromText('b a c a b a', { window: 1 });
    expect(m.vocab).toEqual(['a', 'b', 'c']);
    expect(m.indexOf('c')).toBe(2);
    expect(m.indexOf('zzz')).toBe(-1);
  });

  it('counts neighbours within the window, symmetrically', () => {
    const m = CooccurrenceModel.fromText('a b c d', { window: 1 });
    expect(m.count('a', 'b')).toBe(1);
    expect(m.count('b', 'a')).toBe(1);
    expect(m.count('a', 'c')).toBe(0);
    const w2 = CooccurrenceModel.fromText('a b c d', { window: 2 });
    expect(w2.count('a', 'c')).toBe(1);
    expect(w2.count('a', 'd')).toBe(0);
    expect(w2.count('a', 'unknown')).toBe(0);
  });

  it('a word next to itself adds 2 to its diagonal cell', () => {
    const m = CooccurrenceModel.fromText('a a', { window: 1 });
    expect(m.matrix()).toEqual([[2]]);
  });

  it('drops words below minCount before windowing', () => {
    const m = CooccurrenceModel.fromText('a x b a y b', { window: 1, minCount: 2 });
    expect(m.vocab).toEqual(['a', 'b']);
    expect(m.count('a', 'b')).toBe(3); // stream becomes a b a b
  });

  it('rejects a bad window, and matrix() returns a copy', () => {
    expect(() => CooccurrenceModel.fromText('a b', { window: 0 })).toThrow(RangeError);
    const m = CooccurrenceModel.fromText('a b', { window: 1 });
    m.matrix()[0]![1] = 99;
    expect(m.count('a', 'b')).toBe(1);
  });
});

describe('L2 · PPMI weighting', () => {
  it('matches the PMI formula on a small example', () => {
    // stream: a b a c, window 1 → C = a:{b:2, c:1}, b:{a:2}, c:{a:1}; total 6
    const m = CooccurrenceModel.fromText('a b a c', { window: 1 });
    const P = m.ppmi();
    const [ia, ib, ic] = ['a', 'b', 'c'].map((w) => m.indexOf(w)) as [number, number, number];
    // PMI(a,b) = log((2/6) / ((3/6) * (2/6))) = log(2)
    expect(P[ia]![ib]).toBeCloseTo(Math.log(2));
    expect(P[ia]![ic]).toBeCloseTo(Math.log(2));
    expect(P[ib]![ic]).toBe(0); // never seen together
  });

  it('clips negative PMI to zero', () => {
    const m = CooccurrenceModel.fromText('the a the b the c the a', { window: 1 });
    const P = m.ppmi();
    for (const row of P) for (const x of row) expect(x).toBeGreaterThanOrEqual(0);
    const t = m.indexOf('the');
    expect(P[t]![t]).toBe(0); // 'the' never sits next to itself
  });

  it('frequent function words get lower weight than specific pairs', () => {
    const m = CooccurrenceModel.fromText(CORPUS, { window: 2 });
    const P = m.ppmi();
    const at = (x: string, y: string) => P[m.indexOf(x)]![m.indexOf(y)]!;
    expect(at('drinks', 'milk')).toBeGreaterThan(at('the', 'milk'));
    expect(m.count('the', 'milk')).toBeGreaterThan(0); // they do co-occur, yet the weight is lower
  });

  it('alpha < 1 smooths the context distribution and changes the weights', () => {
    const m = CooccurrenceModel.fromText(CORPUS, { window: 2 });
    const a = m.ppmi(), b = m.ppmi({ alpha: 0.75 });
    const i = m.indexOf('drinks'), j = m.indexOf('milk');
    expect(b[i]![j]).not.toBeCloseTo(a[i]![j]!, 5);
  });
});

describe('L3 · SVD-lite, similarity and analogies', () => {
  it('finds singular values of a known matrix', () => {
    const { values, U, V } = topSingular([[3, 2, 2], [2, 3, -2]], 2, { seed: 3 });
    expect(values[0]).toBeCloseTo(5, 6);
    expect(values[1]).toBeCloseTo(3, 6);
    expect(Math.abs(cosine(U[0]!, [1, 1]))).toBeCloseTo(1, 6);
    expect(Math.abs(cosine(V[0]!, [1, 1, 0]))).toBeCloseTo(1, 6);
  });

  it('reconstructs the matrix from all its components', () => {
    const M = [[4, 1, 0], [1, 3, 1], [0, 1, 2]];
    const { values, U, V } = topSingular(M, 3, { iterations: 500, seed: 9 });
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const x = values.reduce((s, sv, d) => s + sv * U[d]![i]! * V[d]![j]!, 0);
        expect(x).toBeCloseTo(M[i]![j]!, 4);
      }
    }
  });

  it('stops early when the matrix has lower rank than k', () => {
    const { values } = topSingular([[1, 2], [2, 4]], 2);
    expect(values).toHaveLength(1);
    expect(values[0]).toBeCloseTo(5, 6);
    expect(() => topSingular([[1]], 0)).toThrow(RangeError);
  });

  it('embeddings put words used in similar contexts close together', () => {
    const m = CooccurrenceModel.fromText(CORPUS, { window: 2 });
    m.embed(3, { seed: 7 });
    expect(m.vector('cat')).toHaveLength(3);
    expect(m.similarity('cat', 'dog')).toBeGreaterThan(m.similarity('cat', 'car') + 0.5);
    expect(m.similarity('car', 'truck')).toBeGreaterThan(m.similarity('car', 'dog') + 0.5);
    expect(m.mostSimilar('truck', 3).map((x) => x.word)).toContain('car');
  });

  it('embedding is deterministic for a seed; vector() needs embed() and a known word', () => {
    const a = CooccurrenceModel.fromText(CORPUS, { window: 2 });
    const b = CooccurrenceModel.fromText(CORPUS, { window: 2 });
    expect(() => a.vector('cat')).toThrow(/embed/);
    a.embed(3, { seed: 5 });
    b.embed(3, { seed: 5 });
    expect(a.vector('cat')).toEqual(b.vector('cat'));
    expect(() => a.vector('zebra')).toThrow(RangeError);
  });

  it('solves analogies with vector arithmetic: man → king as woman → queen', () => {
    const vecs = new Map<string, number[]>([
      ['king', [1, 1, 0]],
      ['queen', [0, 1, 1]],
      ['man', [1, 0, 0]],
      ['woman', [0, 0, 1]],
      ['apple', [1, 0, 1]],
    ]);
    expect(analogy(vecs, 'man', 'king', 'woman')).toEqual(['queen']);
    expect(analogy(vecs, 'man', 'king', 'woman', 2)).toEqual(['queen', 'apple']);
    expect(() => analogy(vecs, 'man', 'king', 'robot')).toThrow(RangeError);
  });

  it('cosine handles zero vectors and checks lengths', () => {
    expect(cosine([0, 0], [1, 2])).toBe(0);
    expect(cosine([1, 0], [2, 0])).toBeCloseTo(1);
    expect(() => cosine([1], [1, 2])).toThrow(RangeError);
  });
});
