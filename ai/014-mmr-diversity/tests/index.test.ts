import { describe, it, expect } from 'vitest';
import { mmr, cosine, redundancy, averageRelevance, tuneLambda, type Candidate } from '../src/index';

// Query points along x. a and b are near-duplicates, c and d are less relevant but different.
const q = [1, 0, 0];
const cands: Candidate[] = [
  { id: 'a', embedding: [1, 0.1, 0], source: 's1' }, // rel 0.995
  { id: 'b', embedding: [1, 0.12, 0.01], source: 's1' }, // rel 0.993, almost the same as a
  { id: 'c', embedding: [0.8, 0.6, 0], source: 's2' }, // rel 0.8
  { id: 'd', embedding: [0.7, 0, 0.7], source: 's1' }, // rel 0.707
];

describe('L1 · maximal marginal relevance', () => {
  it('cosine similarity basics', () => {
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(cosine([1, 2], [2, 4])).toBeCloseTo(1, 12);
    expect(cosine([0, 0], [1, 1])).toBe(0);
    expect(() => cosine([1, 2], [1])).toThrow(/dimension/);
  });

  it('lambda = 1 is plain relevance ranking', () => {
    expect(mmr(q, cands, { k: 4, lambda: 1 })).toEqual(['a', 'b', 'c', 'd']);
  });

  it('lambda = 0.5 skips the near-duplicate', () => {
    expect(mmr(q, cands, { k: 2, lambda: 0.5 })).toEqual(['a', 'd']);
    expect(mmr(q, cands, { k: 4 })).toEqual(['a', 'd', 'b', 'c']); // default lambda is 0.5
  });

  it('lambda = 0 starts with the first candidate, then maximises diversity', () => {
    expect(mmr(q, cands, { k: 4, lambda: 0 })).toEqual(['a', 'd', 'c', 'b']);
  });

  it('k larger than the pool returns everything; empty pool returns []', () => {
    expect(mmr(q, cands.slice(0, 2), { k: 10, lambda: 1 })).toEqual(['a', 'b']);
    expect(mmr(q, [], { k: 3 })).toEqual([]);
  });

  it('validates k, lambda and duplicate ids', () => {
    expect(() => mmr(q, cands, { k: 0 })).toThrow(RangeError);
    expect(() => mmr(q, cands, { k: 1, lambda: -0.1 })).toThrow(RangeError);
    expect(() => mmr(q, [cands[0]!, cands[0]!], { k: 1 })).toThrow(/duplicate/);
  });
});

describe('L2 · redundancy metrics and lambda tuning', () => {
  it('redundancy is the mean pairwise cosine', () => {
    expect(redundancy([])).toBe(0);
    expect(redundancy([[1, 0]])).toBe(0);
    expect(redundancy([[1, 0], [0, 1]])).toBe(0);
    expect(redundancy([[1, 0], [1, 0], [0, 1]])).toBeCloseTo(1 / 3, 12);
  });

  it('averageRelevance is the mean cosine to the query', () => {
    expect(averageRelevance([1, 0], [])).toBe(0);
    expect(averageRelevance([1, 0], [[1, 0], [0, 1]])).toBeCloseTo(0.5, 12);
  });

  it('MMR lowers redundancy compared with plain ranking', () => {
    const emb = (ids: string[]) => ids.map((id) => cands.find((c) => c.id === id)!.embedding);
    const plain = redundancy(emb(mmr(q, cands, { k: 2, lambda: 1 })));
    const diverse = redundancy(emb(mmr(q, cands, { k: 2, lambda: 0.5 })));
    expect(diverse).toBeLessThan(plain);
  });

  it('tuneLambda picks the most relevant setting within the redundancy budget', () => {
    const loose = tuneLambda(q, cands, { k: 2, lambdas: [0, 0.5, 1], maxRedundancy: 1 });
    expect(loose.lambda).toBe(1);
    expect(loose.ids).toEqual(['a', 'b']);

    const strict = tuneLambda(q, cands, { k: 2, lambdas: [0, 0.5, 1], maxRedundancy: 0.9 });
    // lambda 0 and 0.5 pick the same set, so the tie goes to the larger lambda
    expect(strict.lambda).toBe(0.5);
    expect(strict.ids).toEqual(['a', 'd']);
    expect(strict.redundancy).toBeLessThanOrEqual(0.9);
    expect(strict.relevance).toBeCloseTo((0.9950371902099893 + Math.SQRT1_2) / 2, 10);
  });

  it('when nothing fits the budget, falls back to the least redundant', () => {
    const r = tuneLambda(q, cands, { k: 2, lambdas: [1, 0.5], maxRedundancy: 0.1 });
    expect(r.lambda).toBe(0.5);
    expect(() => tuneLambda(q, cands, { k: 2, lambdas: [], maxRedundancy: 1 })).toThrow(RangeError);
  });
});

describe('L3 · metadata diversity: max per source', () => {
  it('maxPerSource = 1 takes at most one result per source, even if that returns fewer than k', () => {
    expect(mmr(q, cands, { k: 4, lambda: 1, maxPerSource: 1 })).toEqual(['a', 'c']);
  });

  it('maxPerSource = 2 allows a second result from the same source', () => {
    expect(mmr(q, cands, { k: 4, lambda: 1, maxPerSource: 2 })).toEqual(['a', 'b', 'c']);
  });

  it('candidates without a source are never limited', () => {
    const noSource = cands.map(({ id, embedding }) => ({ id, embedding }));
    expect(mmr(q, noSource, { k: 4, lambda: 1, maxPerSource: 1 })).toEqual(['a', 'b', 'c', 'd']);
  });

  it('the cap and the diversity penalty work together', () => {
    const more: Candidate[] = [...cands, { id: 'e', embedding: [0.9, 0, 0.1], source: 's3' }];
    expect(mmr(q, more, { k: 3, lambda: 0.5, maxPerSource: 1 })).toEqual(['a', 'e', 'c']); // b and d are capped out (s1 is full)
  });

  it('rejects a bad maxPerSource', () => {
    expect(() => mmr(q, cands, { k: 2, maxPerSource: 0 })).toThrow(RangeError);
  });
});
