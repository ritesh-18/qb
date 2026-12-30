import { describe, it, expect } from 'vitest';
import { combinationSum, combinationSum4, MOD } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Brute force: for each candidate, try every possible count (0, 1, 2, ...). */
function bruteCombos(candidates: number[], target: number): number[][] {
  const out: number[][] = [];
  const go = (i: number, remaining: number, cur: number[]): void => {
    if (i === candidates.length) {
      if (remaining === 0) out.push([...cur]);
      return;
    }
    const c = candidates[i]!;
    for (let k = 0; k * c <= remaining; k++) {
      go(i + 1, remaining - k * c, [...cur, ...Array<number>(k).fill(c)]);
    }
  };
  go(0, target, []);
  return out;
}

/** Brute force for L3: plain recursion, no memo. Only usable for small targets. */
function bruteOrdered(nums: number[], target: number): number {
  if (target === 0) return 1;
  let total = 0;
  for (const c of nums) if (c <= target) total += bruteOrdered(nums, target - c);
  return total;
}

const norm = (list: number[][]) => list.map((s) => [...s].sort((a, b) => a - b).join(',')).sort();

function lexCompare(a: number[], b: number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return a.length - b.length;
}

function distinctPositives(rand: () => number, n: number, max: number): number[] {
  const s = new Set<number>();
  while (s.size < n) s.add(1 + Math.floor(rand() * max));
  return [...s];
}

describe('L1 · all combinations, reuse allowed', () => {
  it('[2, 3, 6, 7] with target 7', () => {
    expect(norm(combinationSum([2, 3, 6, 7], 7))).toEqual(norm([[2, 2, 3], [7]]));
  });

  it('[2, 3, 5] with target 8', () => {
    expect(norm(combinationSum([2, 3, 5], 8))).toEqual(norm([[2, 2, 2, 2], [2, 3, 3], [3, 5]]));
  });

  it('no answer, and target 0 gives one empty combination', () => {
    expect(combinationSum([2], 1)).toEqual([]);
    expect(combinationSum([4, 6], 0)).toEqual([[]]);
    expect(combinationSum([], 5)).toEqual([]);
  });

  it('matches brute force on random inputs', () => {
    const rand = mulberry32(82);
    for (let round = 0; round < 40; round++) {
      const cands = distinctPositives(rand, 1 + Math.floor(rand() * 6), 12);
      const target = Math.floor(rand() * 26);
      expect(norm(combinationSum(cands, target))).toEqual(norm(bruteCombos(cands, target)));
    }
  });

  it('rejects bad input with a RangeError', () => {
    expect(() => combinationSum([0, 2], 4)).toThrow(RangeError);
    expect(() => combinationSum([-1, 2], 4)).toThrow(RangeError);
    expect(() => combinationSum([2, 2], 4)).toThrow(RangeError);
    expect(() => combinationSum([2, 3], -1)).toThrow(RangeError);
  });
});

describe('L2 · sorted, limited and output-sensitive', () => {
  it('each combination is non-decreasing and the list is lexicographic', () => {
    expect(combinationSum([7, 3, 2, 6], 7)).toEqual([[2, 2, 3], [7]]);
    expect(combinationSum([5, 3, 2], 8)).toEqual([[2, 2, 2, 2], [2, 3, 3], [3, 5]]);
  });

  it('random inputs come out sorted, with no duplicates', () => {
    const rand = mulberry32(8202);
    for (let round = 0; round < 25; round++) {
      const cands = distinctPositives(rand, 1 + Math.floor(rand() * 8), 15);
      const got = combinationSum(cands, 10 + Math.floor(rand() * 20));
      for (const combo of got) {
        for (let i = 1; i < combo.length; i++) expect(combo[i]!).toBeGreaterThanOrEqual(combo[i - 1]!);
      }
      for (let i = 1; i < got.length; i++) expect(lexCompare(got[i - 1]!, got[i]!)).toBeLessThan(0);
    }
  });

  it('limit returns the smallest results first', () => {
    expect(combinationSum([5, 3, 2], 8, 2)).toEqual([[2, 2, 2, 2], [2, 3, 3]]);
    expect(combinationSum([5, 3, 2], 8, 0)).toEqual([]);
    expect(combinationSum([5, 3, 2], 8, 99)).toHaveLength(3);
    expect(() => combinationSum([5, 3, 2], 8, -1)).toThrow(RangeError);
    expect(() => combinationSum([5, 3, 2], 8, 1.5)).toThrow(RangeError);
  });

  it('a huge answer set: first 500 of 1..100 summing to 500, fast', () => {
    const rand = mulberry32(8203);
    const cands = Array.from({ length: 100 }, (_, i) => i + 1);
    for (let i = cands.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [cands[i], cands[j]] = [cands[j]!, cands[i]!];
    }
    const start = performance.now();
    const got = combinationSum(cands, 500, 500);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toHaveLength(500);
    expect(got[0]).toEqual(Array<number>(500).fill(1));
    expect(got[1]).toEqual([...Array<number>(498).fill(1), 2]);
    for (const combo of got) expect(combo.reduce((a, b) => a + b, 0)).toBe(500);
  });

  it('dead ends: evens 10..200 plus 301, target 1001, never wanders into hopeless branches', () => {
    const cands = [301];
    for (let v = 10; v <= 200; v += 2) cands.push(v);
    const start = performance.now();
    const got = combinationSum(cands, 1001, 50);
    // A plain sort + break search tries partitions of evens forever before finding one answer.
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toHaveLength(50);
    expect(got[0]).toEqual([...Array<number>(70).fill(10), 301]);
    for (const combo of got) {
      expect(combo.reduce((a, b) => a + b, 0)).toBe(1001);
      expect(combo.filter((x) => x === 301).length % 2).toBe(1);
    }
  });

  it('an unreachable target returns [] immediately', () => {
    const evens = Array.from({ length: 100 }, (_, i) => 2 * (i + 1));
    const start = performance.now();
    expect(combinationSum(evens, 999)).toEqual([]);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · ordered count (Combination Sum IV)', () => {
  it('[1, 2, 3] with target 4 has 7 ordered sequences', () => {
    // 1111, 112, 121, 211, 22, 13, 31
    expect(combinationSum4([1, 2, 3], 4)).toBe(7);
  });

  it('edge cases: unreachable target, target 0, empty nums', () => {
    expect(combinationSum4([9], 3)).toBe(0);
    expect(combinationSum4([4, 5], 0)).toBe(1);
    expect(combinationSum4([], 7)).toBe(0);
  });

  it('matches plain recursion on random small inputs', () => {
    const rand = mulberry32(8204);
    for (let round = 0; round < 30; round++) {
      const nums = distinctPositives(rand, 1 + Math.floor(rand() * 5), 8);
      const target = Math.floor(rand() * 18);
      expect(combinationSum4(nums, target)).toBe(bruteOrdered(nums, target));
    }
  });

  it('large target: 1..100 to 10,000, modulo 1e9+7, fast', () => {
    const nums = Array.from({ length: 100 }, (_, i) => i + 1);
    const start = performance.now();
    const got = combinationSum4(nums, 10_000);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(Number.isInteger(got)).toBe(true);
    expect(got).toBeGreaterThanOrEqual(0);
    expect(got).toBeLessThan(MOD);
    expect(got).toBe(66_960_491); // computed once with the DP; a sanity anchor
    // With only 1 and 2 the count is a Fibonacci number: F(31) = 1,346,269.
    expect(combinationSum4([1, 2], 30)).toBe(1_346_269);
  });

  it('rejects bad input with a RangeError', () => {
    expect(() => combinationSum4([0, 1], 3)).toThrow(RangeError);
    expect(() => combinationSum4([1, 2], -2)).toThrow(RangeError);
  });
});
