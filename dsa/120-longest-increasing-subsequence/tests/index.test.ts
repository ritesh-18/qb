import { describe, it, expect } from 'vitest';
import { lengthOfLIS, longestIncreasingSubsequence, countLIS } from '../src/index';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInts(r: () => number, n: number, lo: number, hi: number): number[] {
  return Array.from({ length: n }, () => lo + Math.floor(r() * (hi - lo + 1)));
}

// Brute force O(n^2) DP: longest strictly increasing subsequence ending at each i.
function bruteLength(nums: number[]): number {
  const best: number[] = [];
  let ans = 0;
  for (let i = 0; i < nums.length; i++) {
    best[i] = 1;
    for (let j = 0; j < i; j++) if (nums[j]! < nums[i]!) best[i] = Math.max(best[i]!, best[j]! + 1);
    ans = Math.max(ans, best[i]!);
  }
  return ans;
}

// Brute force: enumerate every subset of indices (small n only).
function bruteCount(nums: number[]): number {
  let bestLen = 0;
  let count = 0;
  for (let mask = 1; mask < 1 << nums.length; mask++) {
    let prev = -Infinity;
    let ok = true;
    let len = 0;
    for (let i = 0; i < nums.length && ok; i++) {
      if (!(mask & (1 << i))) continue;
      if (nums[i]! <= prev) ok = false;
      prev = nums[i]!;
      len++;
    }
    if (!ok) continue;
    if (len > bestLen) {
      bestLen = len;
      count = 1;
    } else if (len === bestLen) count++;
  }
  return count;
}

function isIncreasingSubsequence(seq: number[], nums: number[]): boolean {
  for (let i = 1; i < seq.length; i++) if (!(seq[i - 1]! < seq[i]!)) return false;
  let k = 0;
  for (let i = 0; i < nums.length && k < seq.length; i++) if (nums[i] === seq[k]) k++;
  return k === seq.length;
}

describe('L1 · length of the longest strictly increasing subsequence', () => {
  it('solves the examples', () => {
    expect(lengthOfLIS([10, 9, 2, 5, 3, 7, 101, 18])).toBe(4);
    expect(lengthOfLIS([0, 1, 0, 3, 2, 3])).toBe(4);
    expect(lengthOfLIS([7, 7, 7, 7, 7])).toBe(1);
  });

  it('handles empty and single-element arrays', () => {
    expect(lengthOfLIS([])).toBe(0);
    expect(lengthOfLIS([42])).toBe(1);
  });

  it('handles sorted, reverse-sorted and negative inputs', () => {
    expect(lengthOfLIS([1, 2, 3, 4, 5])).toBe(5);
    expect(lengthOfLIS([5, 4, 3, 2, 1])).toBe(1);
    expect(lengthOfLIS([-5, -1, -3, 0, -2, 2])).toBe(4);
  });

  it('is strictly increasing: equal values do not extend', () => {
    expect(lengthOfLIS([1, 2, 2, 3])).toBe(3);
    expect(lengthOfLIS([4, 10, 4, 3, 8, 9])).toBe(3);
  });
});

describe('L2 · O(n log n)', () => {
  it('matches the O(n^2) DP on random arrays', () => {
    const r = rng(120);
    for (let i = 0; i < 300; i++) {
      const nums = randomInts(r, Math.floor(r() * 60), -20, 20);
      expect(lengthOfLIS(nums)).toBe(bruteLength(nums));
    }
  });

  it('200,000 random values finish quickly', () => {
    const r = rng(1);
    const nums = randomInts(r, 200_000, -1e9, 1e9);
    const start = performance.now();
    const len = lengthOfLIS(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    // For random data the LIS is close to 2 * sqrt(n), about 894.
    expect(len).toBeGreaterThan(700);
    expect(len).toBeLessThan(1100);
  });

  it('200,000 increasing values give n; decreasing give 1', () => {
    const inc = Array.from({ length: 200_000 }, (_, i) => i * 3 - 1e5);
    expect(lengthOfLIS(inc)).toBe(200_000);
    expect(lengthOfLIS([...inc].reverse())).toBe(1);
  });

  it('a large staircase with a known answer', () => {
    // Blocks of 100 decreasing values, each block higher than the last: LIS = number of blocks.
    const nums: number[] = [];
    for (let b = 0; b < 1000; b++) for (let k = 99; k >= 0; k--) nums.push(b * 100 + k);
    expect(lengthOfLIS(nums)).toBe(1000);
  });
});

describe('L3 · the subsequence itself, and how many there are', () => {
  it('returns one longest increasing subsequence', () => {
    const seq = longestIncreasingSubsequence([10, 9, 2, 5, 3, 7, 101, 18]);
    expect(seq).toHaveLength(4);
    expect(isIncreasingSubsequence(seq, [10, 9, 2, 5, 3, 7, 101, 18])).toBe(true);
    expect(longestIncreasingSubsequence([])).toEqual([]);
    expect(longestIncreasingSubsequence([3, 1, 2])).toEqual([1, 2]);
  });

  it('returns a valid longest subsequence on random arrays', () => {
    const r = rng(12);
    for (let i = 0; i < 200; i++) {
      const nums = randomInts(r, Math.floor(r() * 50), 0, 30);
      const seq = longestIncreasingSubsequence(nums);
      expect(seq.length).toBe(bruteLength(nums));
      expect(isIncreasingSubsequence(seq, nums)).toBe(true);
    }
  });

  it('reconstructs from 100,000 values quickly', () => {
    const r = rng(6);
    const nums = randomInts(r, 100_000, 0, 1e9);
    const start = performance.now();
    const seq = longestIncreasingSubsequence(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(seq.length).toBe(lengthOfLIS(nums));
    expect(isIncreasingSubsequence(seq, nums)).toBe(true);
  });

  it('counts the longest increasing subsequences', () => {
    expect(countLIS([1, 3, 5, 4, 7])).toBe(2);
    expect(countLIS([2, 2, 2, 2, 2])).toBe(5);
    expect(countLIS([])).toBe(0);
    expect(countLIS([1, 2, 3])).toBe(1);
  });

  it('counts match brute force on random arrays', () => {
    const r = rng(33);
    for (let i = 0; i < 150; i++) {
      const nums = randomInts(r, Math.floor(r() * 12), 0, 6);
      expect(countLIS(nums)).toBe(bruteCount(nums));
    }
  });

  it('counts pairs that double the total, for 2,000 values', () => {
    // [2,1,4,3,6,5,...]: each pair offers 2 choices, so 2^(pairs) longest subsequences.
    const pairs = (k: number) => Array.from({ length: 2 * k }, (_, i) => (i % 2 === 0 ? i + 2 : i));
    expect(countLIS(pairs(40))).toBe(2 ** 40);
    const start = performance.now();
    expect(countLIS(Array.from({ length: 2000 }, (_, i) => 2000 - i))).toBe(2000);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
