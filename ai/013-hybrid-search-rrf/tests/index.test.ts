import { describe, it, expect } from 'vitest';
import { rrf, minMaxNormalize, weightedFusion, fuseAndDiversify, cosine, type Chunk } from '../src/index';

const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe('L1 · reciprocal rank fusion', () => {
  it('sums 1/(k + rank) across lists, best first', () => {
    const out = rrf([['a', 'b', 'c'], ['b', 'c', 'd']]);
    expect(ids(out)).toEqual(['b', 'c', 'a', 'd']);
    expect(out[0]!.score).toBeCloseTo(1 / 61 + 1 / 62, 12);
    expect(out[3]!.score).toBeCloseTo(1 / 63, 12);
  });

  it('k controls how much the top ranks dominate', () => {
    const out = rrf([['x', 'y']], 0);
    expect(out).toEqual([{ id: 'x', score: 1 }, { id: 'y', score: 0.5 }]);
  });

  it('an id repeated inside one list only counts at its first position', () => {
    const out = rrf([['a', 'a', 'b']]);
    expect(out.find((r) => r.id === 'a')!.score).toBeCloseTo(1 / 61, 12);
    expect(out.find((r) => r.id === 'b')!.score).toBeCloseTo(1 / 63, 12); // b is still at position 3
  });

  it('empty input gives an empty result and ties sort by id', () => {
    expect(rrf([])).toEqual([]);
    expect(rrf([[], []])).toEqual([]);
    expect(ids(rrf([['b'], ['a']]))).toEqual(['a', 'b']);
  });

  it('rejects a negative k', () => {
    expect(() => rrf([['a']], -1)).toThrow(RangeError);
  });
});

describe('L2 · weighted fusion with min-max normalisation', () => {
  it('minMaxNormalize maps scores onto 0..1', () => {
    expect(minMaxNormalize([{ id: 'a', score: 10 }, { id: 'b', score: 20 }, { id: 'c', score: 15 }])).toEqual([
      { id: 'a', score: 0 },
      { id: 'b', score: 1 },
      { id: 'c', score: 0.5 },
    ]);
    expect(minMaxNormalize([])).toEqual([]);
    expect(minMaxNormalize([{ id: 'a', score: 3 }, { id: 'b', score: 3 }]).map((r) => r.score)).toEqual([1, 1]);
  });

  it('weightedFusion normalises each list, then sums weight * score', () => {
    const bm25 = [{ id: 'a', score: 12 }, { id: 'b', score: 6 }, { id: 'c', score: 0 }];
    const vec = [{ id: 'b', score: 0.9 }, { id: 'c', score: 0.8 }, { id: 'd', score: 0.7 }];
    const out = weightedFusion([{ results: bm25, weight: 0.3 }, { results: vec, weight: 0.7 }]);
    expect(ids(out)).toEqual(['b', 'c', 'a', 'd']);
    expect(out[0]!.score).toBeCloseTo(0.85, 12);
    expect(out[1]!.score).toBeCloseTo(0.35, 12);
    expect(out[2]!.score).toBeCloseTo(0.3, 12);
    expect(out[3]!.score).toBeCloseTo(0, 12);
  });

  it('is unaffected by the raw scale of a list', () => {
    const vec = [{ id: 'x', score: 0.2 }, { id: 'y', score: 0.9 }];
    const small = [{ id: 'x', score: 3 }, { id: 'y', score: 1 }];
    const big = small.map((r) => ({ id: r.id, score: r.score * 1000 }));
    const a = weightedFusion([{ results: small, weight: 0.5 }, { results: vec, weight: 0.5 }]);
    const b = weightedFusion([{ results: big, weight: 0.5 }, { results: vec, weight: 0.5 }]);
    expect(a).toEqual(b);
  });

  it('keeps the max score when an id repeats in one list', () => {
    const out = weightedFusion([{ results: [{ id: 'a', score: 1 }, { id: 'a', score: 5 }, { id: 'b', score: 3 }], weight: 1 }]);
    expect(out).toEqual([{ id: 'a', score: 1 }, { id: 'b', score: 0 }]);
  });

  it('rejects negative weights', () => {
    expect(() => weightedFusion([{ results: [{ id: 'a', score: 1 }], weight: -0.1 }])).toThrow(RangeError);
  });
});

describe('L3 · dedupe by document and MMR after fusion', () => {
  const chunks: Record<string, Chunk> = {
    a1: { docId: 'doc1', embedding: [1, 0] },
    a2: { docId: 'doc1', embedding: [1, 0.1] },
    b1: { docId: 'doc2', embedding: [0.99, 0.01] }, // almost the same as a1
    c1: { docId: 'doc3', embedding: [0, 1] },
  };

  it('keeps only the best chunk per document', () => {
    const out = fuseAndDiversify({ lists: [['a1', 'a2', 'c1']], chunks, k: 5, lambda: 1 });
    expect(ids(out)).toEqual(['a1', 'c1']);
    expect(out.map((h) => h.docId)).toEqual(['doc1', 'doc3']);
  });

  it('lambda = 1 keeps the fused order; returns the fused RRF score', () => {
    const lists = [['a1', 'b1', 'c1'], ['a1', 'b1', 'c1']];
    const out = fuseAndDiversify({ lists, chunks, k: 3, lambda: 1 });
    expect(ids(out)).toEqual(['a1', 'b1', 'c1']);
    expect(out[0]!.score).toBeCloseTo(2 / 61, 12);
  });

  it('a lower lambda skips near-duplicates in favour of diverse results', () => {
    const lists = [['a1', 'b1', 'c1'], ['a1', 'b1', 'c1']];
    expect(ids(fuseAndDiversify({ lists, chunks, k: 3, lambda: 0.5 }))).toEqual(['a1', 'c1', 'b1']);
    expect(ids(fuseAndDiversify({ lists, chunks, k: 2, lambda: 0.5 }))).toEqual(['a1', 'c1']);
  });

  it('throws on chunk ids it has no data for', () => {
    expect(() => fuseAndDiversify({ lists: [['zz']], chunks, k: 1 })).toThrow(/unknown chunk/);
  });

  it('validates k and lambda', () => {
    expect(() => fuseAndDiversify({ lists: [['a1']], chunks, k: 0 })).toThrow(RangeError);
    expect(() => fuseAndDiversify({ lists: [['a1']], chunks, k: 1, lambda: 1.5 })).toThrow(RangeError);
  });

  it('cosine handles zero vectors and checks dimensions', () => {
    expect(cosine([1, 0], [0, 0])).toBe(0);
    expect(cosine([1, 2], [2, 4])).toBeCloseTo(1, 12);
    expect(() => cosine([1], [1, 2])).toThrow(/dimension/);
  });
});
