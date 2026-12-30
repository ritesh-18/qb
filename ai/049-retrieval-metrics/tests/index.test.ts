import { describe, it, expect } from 'vitest';
import {
  recallAtK,
  precisionAtK,
  reciprocalRank,
  ndcgAtK,
  evaluateRetriever,
  compareSystems,
  type QueryCase,
  type Retriever,
} from '../src/index';

describe('L1 · recall@k and precision@k', () => {
  const retrieved = ['d1', 'd9', 'd2', 'd8', 'd3'];
  const relevant = ['d1', 'd2', 'd3', 'd4'];

  it('recall@k is the share of relevant docs found in the top k', () => {
    expect(recallAtK(retrieved, relevant, 1)).toBeCloseTo(1 / 4);
    expect(recallAtK(retrieved, relevant, 3)).toBeCloseTo(2 / 4);
    expect(recallAtK(retrieved, relevant, 10)).toBeCloseTo(3 / 4);
  });

  it('precision@k divides by k, even when fewer results come back', () => {
    expect(precisionAtK(retrieved, relevant, 3)).toBeCloseTo(2 / 3);
    expect(precisionAtK(['d1'], relevant, 5)).toBeCloseTo(1 / 5);
  });

  it('duplicate ids in the results count once', () => {
    expect(recallAtK(['d1', 'd1', 'd1'], relevant, 3)).toBeCloseTo(1 / 4);
    expect(precisionAtK(['d1', 'd1', 'd2'], relevant, 2)).toBeCloseTo(1);
  });

  it('graded relevance: only grade > 0 counts as relevant', () => {
    expect(recallAtK(['a', 'b'], { a: 2, b: 0, c: 1 }, 2)).toBeCloseTo(1 / 2);
  });

  it('no relevant docs gives 0, and k must be a positive integer', () => {
    expect(recallAtK(['a'], [], 1)).toBe(0);
    expect(() => recallAtK(['a'], ['a'], 0)).toThrow(RangeError);
    expect(() => precisionAtK(['a'], ['a'], 1.5)).toThrow(RangeError);
  });
});

describe('L2 · MRR and nDCG', () => {
  it('reciprocal rank of the first relevant hit', () => {
    expect(reciprocalRank(['x', 'y', 'a'], ['a', 'y'])).toBeCloseTo(1 / 2);
    expect(reciprocalRank(['a'], ['a'])).toBe(1);
    expect(reciprocalRank(['x', 'z'], ['a'])).toBe(0);
  });

  it('reciprocal rank respects k and ignores duplicates when ranking', () => {
    expect(reciprocalRank(['x', 'y', 'a'], ['a'], 2)).toBe(0);
    expect(reciprocalRank(['x', 'x', 'a'], ['a'])).toBeCloseTo(1 / 2);
  });

  it('nDCG with graded relevance', () => {
    const grades = { d1: 3, d2: 2, d3: 0 };
    const dcg = 0 + (2 ** 3 - 1) / Math.log2(3) + (2 ** 2 - 1) / Math.log2(4);
    const idcg = (2 ** 3 - 1) / 1 + (2 ** 2 - 1) / Math.log2(3);
    expect(ndcgAtK(['d3', 'd1', 'd2'], grades, 3)).toBeCloseTo(dcg / idcg);
    expect(ndcgAtK(['d1', 'd2', 'd3'], grades, 3)).toBeCloseTo(1);
  });

  it('ideal DCG only counts the best k grades', () => {
    // with k = 1, putting the grade-3 doc first is already ideal
    expect(ndcgAtK(['d1', 'x'], { d1: 3, d2: 3, d3: 2 }, 1)).toBeCloseTo(1);
    expect(ndcgAtK(['d3'], { d1: 3, d2: 3, d3: 2 }, 1)).toBeCloseTo(3 / 7);
  });

  it('nDCG is 0 with no relevant docs, and binary lists use grade 1', () => {
    expect(ndcgAtK(['a'], { a: 0 }, 3)).toBe(0);
    expect(ndcgAtK(['x', 'a'], ['a'], 2)).toBeCloseTo(1 / Math.log2(3));
  });
});

describe('L3 · evaluate a retriever and compare two systems', () => {
  const DATA: QueryCase[] = [
    { id: 'q1', query: 'refund policy', relevant: { r1: 1 } },
    { id: 'q2', query: 'shipping time', relevant: { s1: 2, s2: 1 } },
    { id: 'q3', query: 'nothing relevant', relevant: { z: 0 } },
    { id: 'q4', query: 'warranty', relevant: { w1: 1 } },
  ];
  const INDEX_A: Record<string, string[]> = {
    'refund policy': ['r1', 'x'],
    'shipping time': ['x', 's2', 's1'],
    warranty: ['w1'],
  };
  const INDEX_B: Record<string, string[]> = {
    'refund policy': ['x', 'r1'],
    'shipping time': ['s1', 's2'],
    warranty: ['w1'],
  };
  const fromIndex = (idx: Record<string, string[]>): Retriever => async (q) => idx[q] ?? [];

  it('scores each query and averages, skipping queries with no relevant docs', async () => {
    const r = await evaluateRetriever(DATA, fromIndex(INDEX_A), 2);
    expect(r.skipped).toEqual(['q3']);
    expect(r.perQuery.map((p) => p.id)).toEqual(['q1', 'q2', 'q4']);
    expect(r.perQuery[1]).toMatchObject({ recall: 0.5, precision: 0.5, rr: 0.5 });
    expect(r.mean.recall).toBeCloseTo((1 + 0.5 + 1) / 3);
    expect(r.mean.rr).toBeCloseTo((1 + 0.5 + 1) / 3);
  });

  it('does not call the retriever for skipped queries', async () => {
    const seen: string[] = [];
    await evaluateRetriever(DATA, async (q) => { seen.push(q); return []; }, 3);
    expect(seen).not.toContain('nothing relevant');
    expect(seen).toHaveLength(3);
  });

  it('compareSystems lists wins, losses and ties, worst regression first', async () => {
    const a = await evaluateRetriever(DATA, fromIndex(INDEX_A), 2);
    const b = await evaluateRetriever(DATA, fromIndex(INDEX_B), 2);
    const c = compareSystems(a, b, 'rr');
    expect(c.wins).toEqual(['q2']); // 0.5 → 1
    expect(c.losses).toEqual(['q1']); // 1 → 0.5
    expect(c.ties).toEqual(['q4']);
    expect(c.meanDelta).toBeCloseTo(0);
    expect(c.diffs.map((d) => d.id)).toEqual(['q1', 'q4', 'q2']);
    expect(c.diffs[0]).toEqual({ id: 'q1', a: 1, b: 0.5, delta: -0.5 });
  });

  it('compareSystems on recall', async () => {
    const a = await evaluateRetriever(DATA, fromIndex(INDEX_A), 2);
    const b = await evaluateRetriever(DATA, fromIndex(INDEX_B), 2);
    const c = compareSystems(a, b, 'recall');
    expect(c.wins).toEqual(['q2']);
    expect(c.losses).toEqual([]);
    expect(c.meanDelta).toBeCloseTo(0.5 / 3);
  });

  it('rejects results over different query sets', async () => {
    const a = await evaluateRetriever(DATA, fromIndex(INDEX_A), 2);
    const b = await evaluateRetriever(DATA.slice(0, 2), fromIndex(INDEX_B), 2);
    expect(() => compareSystems(a, b, 'ndcg')).toThrow(/mismatch/);
  });
});
