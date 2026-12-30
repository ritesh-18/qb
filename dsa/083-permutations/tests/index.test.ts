import { describe, it, expect } from 'vitest';
import { permute, nextPermutation, permuteUnique } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Brute force: every ordering, by removing each element in turn and recursing on the rest. */
function bruteAllOrders(nums: number[]): number[][] {
  const out: number[][] = [];
  const rec = (rest: number[], acc: number[]): void => {
    if (rest.length === 0) {
      out.push(acc);
      return;
    }
    for (let i = 0; i < rest.length; i++) rec([...rest.slice(0, i), ...rest.slice(i + 1)], [...acc, rest[i]!]);
  };
  rec(nums, []);
  return out;
}

/** Distinct orderings as sorted strings, for order-insensitive comparison. */
const key = (p: number[]) => p.join(',');
const normDistinct = (list: number[][]) => [...new Set(list.map(key))].sort();
const norm = (list: number[][]) => list.map(key).sort();

function lexCompare(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return 0;
}

/** Brute-force next permutation: list all distinct orderings, sort, pick the one after. */
function bruteNext(nums: number[]): number[] {
  const all = [...new Set(bruteAllOrders(nums).map(key))].map((s) => (s === '' ? [] : s.split(',').map(Number)));
  all.sort(lexCompare);
  const idx = all.findIndex((p) => key(p) === key(nums));
  return all[(idx + 1) % all.length]!;
}

describe('L1 · all permutations of distinct numbers', () => {
  it('lists the 6 permutations of [1, 2, 3]', () => {
    expect(norm(permute([1, 2, 3]))).toEqual(
      norm([[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]]),
    );
  });

  it('edge cases: empty and single element', () => {
    expect(permute([])).toEqual([[]]);
    expect(permute([-5])).toEqual([[-5]]);
  });

  it('matches brute force on random inputs (n up to 6)', () => {
    const rand = mulberry32(83);
    for (let round = 0; round < 20; round++) {
      const n = Math.floor(rand() * 7);
      const set = new Set<number>();
      while (set.size < n) set.add(Math.floor(rand() * 200) - 100);
      const nums = [...set];
      const got = permute(nums);
      expect(got.length).toBe([1, 1, 2, 6, 24, 120, 720][n]);
      expect(norm(got)).toEqual(norm(bruteAllOrders(nums)));
    }
  });

  it('8 numbers give 40,320 distinct permutations', () => {
    const got = permute([8, 7, 6, 5, 4, 3, 2, 1]);
    expect(got.length).toBe(40320);
    expect(new Set(got.map(key)).size).toBe(40320);
  });

  it('rejects duplicates with a RangeError', () => {
    expect(() => permute([1, 1, 2])).toThrow(RangeError);
  });
});

describe('L2 · next permutation, in place', () => {
  it('classic examples', () => {
    const a = [1, 2, 3];
    nextPermutation(a);
    expect(a).toEqual([1, 3, 2]);
    const b = [1, 3, 2];
    nextPermutation(b);
    expect(b).toEqual([2, 1, 3]);
    const c = [1, 5, 8, 4, 7, 6, 5, 3, 1];
    nextPermutation(c);
    expect(c).toEqual([1, 5, 8, 5, 1, 3, 4, 6, 7]);
  });

  it('the last permutation wraps to the first; tiny inputs are unchanged', () => {
    const a = [3, 2, 1];
    nextPermutation(a);
    expect(a).toEqual([1, 2, 3]);
    const e: number[] = [];
    nextPermutation(e);
    expect(e).toEqual([]);
    const one = [7];
    nextPermutation(one);
    expect(one).toEqual([7]);
    const same = [2, 2, 2];
    nextPermutation(same);
    expect(same).toEqual([2, 2, 2]);
  });

  it('matches brute force on random inputs with duplicates', () => {
    const rand = mulberry32(8302);
    for (let round = 0; round < 60; round++) {
      const n = 1 + Math.floor(rand() * 6);
      const nums = Array.from({ length: n }, () => Math.floor(rand() * 4) - 1);
      const expected = bruteNext(nums);
      const got = [...nums];
      nextPermutation(got);
      expect(got).toEqual(expected);
    }
  });

  it('walking from [1..7] visits all 7! permutations in increasing order and returns home', () => {
    const a = [1, 2, 3, 4, 5, 6, 7];
    let prev = [...a];
    for (let step = 1; step < 5040; step++) {
      nextPermutation(a);
      expect(lexCompare(prev, a) < 0).toBe(true);
      prev = [...a];
    }
    nextPermutation(a);
    expect(a).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('O(n): one step on 1,000,000 elements, and it mutates the same array', () => {
    const n = 1_000_000;
    const a = Array.from({ length: n }, (_, i) => n - i); // descending: the last permutation
    a[0] = 1; // now [1, n-1, n-2, ..., 1] with a 1 at the front
    const ref = a;
    const start = performance.now();
    nextPermutation(a);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(a).toBe(ref);
    // pivot is index 0 (value 1); the rightmost value > 1 is 2, swap, then reverse the rest
    expect(a[0]).toBe(2);
    expect(a[1]).toBe(1);
    expect(a[2]).toBe(1);
    expect(a[3]).toBe(3);
    expect(a[n - 1]).toBe(n - 1);
  });
});

describe('L3 · unique permutations with duplicates', () => {
  it('[1, 1, 2] has 3 distinct permutations', () => {
    expect(norm(permuteUnique([1, 1, 2]))).toEqual(norm([[1, 1, 2], [1, 2, 1], [2, 1, 1]]));
  });

  it('all equal, empty, and distinct input', () => {
    expect(permuteUnique([4, 4, 4])).toEqual([[4, 4, 4]]);
    expect(permuteUnique([])).toEqual([[]]);
    expect(norm(permuteUnique([3, 1, 2]))).toEqual(norm(bruteAllOrders([3, 1, 2])));
  });

  it('matches brute force (all orders, then dedupe) on random inputs', () => {
    const rand = mulberry32(8303);
    for (let round = 0; round < 30; round++) {
      const n = Math.floor(rand() * 7);
      const nums = Array.from({ length: n }, () => Math.floor(rand() * 3) - 1);
      const got = permuteUnique(nums);
      expect(new Set(got.map(key)).size).toBe(got.length); // no duplicates
      expect(norm(got)).toEqual(normDistinct(bruteAllOrders(nums)));
    }
  });

  it('[1×7, 2×7] gives C(14, 7) = 3,432 results without exploring 14! orderings', () => {
    const nums = [...Array<number>(7).fill(2), ...Array<number>(7).fill(1)];
    const start = performance.now();
    const got = permuteUnique(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got.length).toBe(3432);
    expect(new Set(got.map(key)).size).toBe(3432);
  });
});
