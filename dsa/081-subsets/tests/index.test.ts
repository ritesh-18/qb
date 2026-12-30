import { describe, it, expect } from 'vitest';
import { subsets, subsetsLazy, subsetsWithSum } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Brute force: bit j of mask says whether nums[j] is in the subset. */
function bruteSubsets(nums: number[]): number[][] {
  const out: number[][] = [];
  for (let mask = 0; mask < 1 << nums.length; mask++) {
    out.push(nums.filter((_, j) => (mask >> j) & 1));
  }
  return out;
}

/** Order-insensitive form: sort inside each subset, then sort the list of subsets. */
function norm(list: number[][]): string[] {
  return list.map((s) => [...s].sort((a, b) => a - b).join(',')).sort();
}

/** n distinct random integers in [-range, range]. */
function distinctInts(rand: () => number, n: number, range: number): number[] {
  const seen = new Set<number>();
  while (seen.size < n) seen.add(Math.floor(rand() * (2 * range + 1)) - range);
  return [...seen];
}

describe('L1 · all subsets', () => {
  it('lists the 8 subsets of [1, 2, 3]', () => {
    expect(norm(subsets([1, 2, 3]))).toEqual(norm([[], [1], [2], [3], [1, 2], [1, 3], [2, 3], [1, 2, 3]]));
  });

  it('empty input has exactly one subset: the empty one', () => {
    expect(subsets([])).toEqual([[]]);
  });

  it('a single element gives [] and [x], including negatives', () => {
    expect(norm(subsets([-7]))).toEqual(norm([[], [-7]]));
  });

  it('matches a bitmask brute force on random inputs', () => {
    const rand = mulberry32(81);
    for (let round = 0; round < 30; round++) {
      const nums = distinctInts(rand, Math.floor(rand() * 11), 50);
      const got = subsets(nums);
      expect(got.length).toBe(1 << nums.length);
      expect(norm(got)).toEqual(norm(bruteSubsets(nums)));
    }
  });

  it('returns independent arrays (no shared, later-mutated buffer)', () => {
    const got = subsets([4, 5]);
    expect(new Set(got).size).toBe(4); // four distinct array objects
    expect(norm(got)).toEqual(norm([[], [4], [5], [4, 5]]));
  });

  it('rejects duplicate values with a RangeError', () => {
    expect(() => subsets([1, 2, 1])).toThrow(RangeError);
  });
});

describe('L2 · lazy generator with O(n) memory', () => {
  it('yields the same subsets as the eager version', () => {
    const rand = mulberry32(8102);
    for (let round = 0; round < 15; round++) {
      const nums = distinctInts(rand, Math.floor(rand() * 10), 30);
      expect(norm([...subsetsLazy(nums)])).toEqual(norm(bruteSubsets(nums)));
    }
  });

  it('empty input yields exactly one empty subset', () => {
    expect([...subsetsLazy([])]).toEqual([[]]);
  });

  it('is lazy: the first 2,000 subsets of 40 numbers arrive quickly', () => {
    const nums = Array.from({ length: 40 }, (_, i) => i * 3 - 50);
    const start = performance.now();
    const seen = new Set<string>();
    for (const s of subsetsLazy(nums)) {
      seen.add(s.join(','));
      if (seen.size === 2000) break;
    }
    // 2^40 subsets exist; an eager solution would never get here.
    expect(seen.size).toBe(2000);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it('each yielded subset is a fresh copy', () => {
    const it = subsetsLazy([1, 2, 3]);
    const first = it.next().value as number[];
    const second = it.next().value as number[];
    second.push(999); // the caller mutates what it got
    const rest = [...it];
    expect(norm([first, second.slice(0, -1), ...rest])).toEqual(norm(bruteSubsets([1, 2, 3])));
  });

  it('streams 2^18 subsets of 18 numbers without building a list', () => {
    const nums = Array.from({ length: 18 }, (_, i) => i + 1);
    let count = 0;
    let total = 0;
    for (const s of subsetsLazy(nums)) {
      count++;
      total += s.length;
    }
    expect(count).toBe(1 << 18);
    expect(total).toBe(18 * (1 << 17)); // each element appears in half the subsets
  });
});

describe('L3 · subsets with a given sum', () => {
  it('finds both subsets of [1, 2, 3, 4] that sum to 5', () => {
    expect(norm(subsetsWithSum([1, 2, 3, 4], 5))).toEqual(norm([[1, 4], [2, 3]]));
  });

  it('target 0 includes the empty subset and handles negatives', () => {
    expect(norm(subsetsWithSum([-3, 1, 2, 5], 0))).toEqual(norm([[], [-3, 1, 2]]));
  });

  it('returns [] when no subset works', () => {
    expect(subsetsWithSum([2, 4, 6], 5)).toEqual([]);
    expect(subsetsWithSum([], 3)).toEqual([]);
  });

  it('matches brute force on random inputs with negative numbers', () => {
    const rand = mulberry32(8103);
    for (let round = 0; round < 40; round++) {
      const nums = distinctInts(rand, Math.floor(rand() * 13), 20);
      const target = Math.floor(rand() * 41) - 20;
      const expected = bruteSubsets(nums).filter((s) => s.reduce((a, b) => a + b, 0) === target);
      expect(norm(subsetsWithSum(nums, target))).toEqual(norm(expected));
    }
  });

  it('rejects duplicate values with a RangeError', () => {
    expect(() => subsetsWithSum([3, 3], 3)).toThrow(RangeError);
  });
});
