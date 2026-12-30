import { describe, it, expect } from 'vitest';
import { combinationSum2, combinationSumK } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const key = (s: number[]) => s.join(',');
const norm = (list: number[][]) => list.map(key).sort();
const sum = (s: number[]) => s.reduce((a, b) => a + b, 0);

/** Brute force: every index subset, keep those with the right sum, sort, dedupe. */
function bruteCombos(cands: number[], target: number): number[][] {
  const seen = new Map<string, number[]>();
  for (let mask = 0; mask < 1 << cands.length; mask++) {
    const s = cands.filter((_, j) => (mask >> j) & 1).sort((a, b) => a - b);
    if (sum(s) === target) seen.set(key(s), s);
  }
  return [...seen.values()];
}

/** Brute force for L3: every subset of 1..maxValue by bitmask. */
function bruteK(k: number, n: number, maxValue: number): number[][] {
  const out: number[][] = [];
  for (let mask = 0; mask < 1 << maxValue; mask++) {
    const s: number[] = [];
    for (let v = 1; v <= maxValue; v++) if ((mask >> (v - 1)) & 1) s.push(v);
    if (s.length === k && sum(s) === n) out.push(s);
  }
  return out;
}

function lexCompare(a: number[], b: number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return a.length - b.length;
}

describe('L1 · each element at most once, no duplicate combinations', () => {
  it('[10, 1, 2, 7, 6, 1, 5] with target 8', () => {
    expect(norm(combinationSum2([10, 1, 2, 7, 6, 1, 5], 8))).toEqual(norm([[1, 1, 6], [1, 2, 5], [1, 7], [2, 6]]));
  });

  it('[2, 5, 2, 1, 2] with target 5', () => {
    expect(norm(combinationSum2([2, 5, 2, 1, 2], 5))).toEqual(norm([[1, 2, 2], [5]]));
  });

  it('edge cases: empty candidates, no answer, target 0, all equal', () => {
    expect(combinationSum2([], 3)).toEqual([]);
    expect(combinationSum2([4, 6], 5)).toEqual([]);
    expect(combinationSum2([4, 6], 0)).toEqual([[]]);
    expect(combinationSum2([3, 3, 3], 6)).toEqual([[3, 3]]);
    expect(combinationSum2([3, 3], 9)).toEqual([]); // only two 3s exist
  });

  it('matches brute force on random inputs with duplicates', () => {
    const rand = mulberry32(85);
    for (let round = 0; round < 50; round++) {
      const n = Math.floor(rand() * 12);
      const cands = Array.from({ length: n }, () => 1 + Math.floor(rand() * 6));
      const target = Math.floor(rand() * 16);
      const got = combinationSum2(cands, target);
      expect(new Set(got.map(key)).size).toBe(got.length);
      expect(norm(got)).toEqual(norm(bruteCombos(cands, target)));
    }
  });

  it('rejects bad input with a RangeError', () => {
    expect(() => combinationSum2([0, 1], 1)).toThrow(RangeError);
    expect(() => combinationSum2([-2, 4], 2)).toThrow(RangeError);
    expect(() => combinationSum2([1, 2], -1)).toThrow(RangeError);
    expect(() => combinationSum2([1, 2.5], 3)).toThrow(RangeError);
  });
});

describe('L2 · lexicographic order and heavy duplicates', () => {
  it('exact lexicographic output', () => {
    expect(combinationSum2([10, 1, 2, 7, 6, 1, 5], 8)).toEqual([[1, 1, 6], [1, 2, 5], [1, 7], [2, 6]]);
  });

  it('random inputs: every combination non-decreasing, list strictly increasing', () => {
    const rand = mulberry32(8502);
    for (let round = 0; round < 30; round++) {
      const cands = Array.from({ length: 14 }, () => 1 + Math.floor(rand() * 8));
      const got = combinationSum2(cands, 10 + Math.floor(rand() * 15));
      for (const c of got) for (let i = 1; i < c.length; i++) expect(c[i]!).toBeGreaterThanOrEqual(c[i - 1]!);
      for (let i = 1; i < got.length; i++) expect(lexCompare(got[i - 1]!, got[i]!)).toBeLessThan(0);
    }
  });

  it('100 ones with target 50: exactly one answer, fast', () => {
    const start = performance.now();
    const got = combinationSum2(Array<number>(100).fill(1), 50);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toEqual([Array<number>(50).fill(1)]);
  });

  it('30 ones and 30 twos with target 30: 16 answers, fast', () => {
    const cands: number[] = [];
    for (let i = 0; i < 30; i++) cands.push(2, 1);
    const start = performance.now();
    const got = combinationSum2(cands, 30);
    expect(performance.now() - start).toBeLessThan(1500);
    // a ones + b twos = 30, with b from 0 to 15
    expect(got.length).toBe(16);
    expect(got[0]).toEqual(Array<number>(30).fill(1));
    expect(got[15]).toEqual(Array<number>(15).fill(2));
  });

  it('does not change the input array', () => {
    const cands = [5, 1, 3, 1];
    combinationSum2(cands, 6);
    expect(cands).toEqual([5, 1, 3, 1]);
  });
});

describe('L3 · k distinct numbers from 1..maxValue (Combination Sum III)', () => {
  it('classic examples with maxValue 9', () => {
    expect(combinationSumK(3, 7)).toEqual([[1, 2, 4]]);
    expect(combinationSumK(3, 9)).toEqual([[1, 2, 6], [1, 3, 5], [2, 3, 4]]);
    expect(combinationSumK(9, 45)).toEqual([[1, 2, 3, 4, 5, 6, 7, 8, 9]]);
  });

  it('impossible cases return []', () => {
    expect(combinationSumK(4, 1)).toEqual([]);
    expect(combinationSumK(10, 55)).toEqual([]); // only 9 numbers available
    expect(combinationSumK(2, 18)).toEqual([]); // 9 + 9 would need a repeat
    expect(combinationSumK(1, -3)).toEqual([]);
  });

  it('matches brute force on random k, n and maxValue', () => {
    const rand = mulberry32(8503);
    for (let round = 0; round < 40; round++) {
      const maxValue = 1 + Math.floor(rand() * 12);
      const k = 1 + Math.floor(rand() * 5);
      const n = Math.floor(rand() * 40);
      expect(combinationSumK(k, n, maxValue)).toEqual(bruteK(k, n, maxValue).sort(lexCompare));
    }
  });

  it('bound pruning: k = 6 from 1..1000 summing to 30 is instant', () => {
    const start = performance.now();
    const got = combinationSumK(6, 30, 1000);
    expect(performance.now() - start).toBeLessThan(1500);
    // without pruning this is C(1000, 6), about 1.4 × 10^15 combinations
    for (const c of got) expect(sum(c)).toBe(30);
    expect(got[0]).toEqual([1, 2, 3, 4, 5, 15]);
    expect(got.length).toBe(26);
  });

  it('rejects bad arguments with a RangeError', () => {
    expect(() => combinationSumK(0, 5)).toThrow(RangeError);
    expect(() => combinationSumK(2, 5, 0)).toThrow(RangeError);
    expect(() => combinationSumK(2.5, 5)).toThrow(RangeError);
  });
});
