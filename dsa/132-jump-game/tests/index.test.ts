import { describe, it, expect } from 'vitest';
import { canJump, furthestReach, canReachZero } from '../src/index';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomArray(rand: () => number, n: number, maxValue: number): number[] {
  return Array.from({ length: n }, () => Math.floor(rand() * (maxValue + 1)));
}

// Brute force: mark every reachable index by trying every jump length. O(n * max jump).
function bruteReachable(nums: number[]): boolean[] {
  const ok = new Array<boolean>(nums.length).fill(false);
  ok[0] = true;
  for (let i = 0; i < nums.length; i++) {
    if (!ok[i]) continue;
    for (let s = 1; s <= nums[i]! && i + s < nums.length; s++) ok[i + s] = true;
  }
  return ok;
}

// Brute force for Jump Game III: depth-first search with a visited set.
function bruteReachZero(arr: number[], start: number): boolean {
  const seen = new Set<number>();
  const dfs = (i: number): boolean => {
    if (i < 0 || i >= arr.length || seen.has(i)) return false;
    seen.add(i);
    if (arr[i] === 0) return true;
    return dfs(i + arr[i]!) || dfs(i - arr[i]!);
  };
  return dfs(start);
}

describe('L1 · can you reach the end?', () => {
  it('solves the two classic examples', () => {
    expect(canJump([2, 3, 1, 1, 4])).toBe(true);
    expect(canJump([3, 2, 1, 0, 4])).toBe(false);
  });

  it('treats a single element as already at the end', () => {
    expect(canJump([0])).toBe(true);
    expect(canJump([7])).toBe(true);
  });

  it('gets stuck on a leading zero', () => {
    expect(canJump([0, 1])).toBe(false);
    expect(canJump([1, 0, 1])).toBe(false);
  });

  it('jumps over zeros when it can', () => {
    expect(canJump([2, 0, 0])).toBe(true);
    expect(canJump([1, 1, 1, 1])).toBe(true);
  });

  it('throws a RangeError on empty input', () => {
    expect(() => canJump([])).toThrow(RangeError);
  });

  it('matches brute force on 400 random arrays', () => {
    const rand = mulberry32(132);
    for (let t = 0; t < 400; t++) {
      const nums = randomArray(rand, 1 + Math.floor(rand() * 20), 3);
      const ok = bruteReachable(nums);
      expect(canJump(nums)).toBe(ok[nums.length - 1]);
    }
  });
});

describe('L2 · one pass and furthest reach', () => {
  it('returns the furthest index you can stand on', () => {
    expect(furthestReach([3, 2, 1, 0, 4])).toBe(3);
    expect(furthestReach([1, 0, 9])).toBe(1);
    expect(furthestReach([0, 5, 5])).toBe(0);
  });

  it('caps the answer at the last index', () => {
    expect(furthestReach([5, 0, 0])).toBe(2);
    expect(furthestReach([1_000_000_000])).toBe(0);
  });

  it('throws a RangeError on empty input', () => {
    expect(() => furthestReach([])).toThrow(RangeError);
  });

  it('matches brute force on 400 random arrays', () => {
    const rand = mulberry32(2132);
    for (let t = 0; t < 400; t++) {
      const nums = randomArray(rand, 1 + Math.floor(rand() * 20), 3);
      const ok = bruteReachable(nums);
      expect(furthestReach(nums)).toBe(ok.lastIndexOf(true));
    }
  });

  it('handles 200,000 elements with huge jump values quickly', () => {
    const n = 200_000;
    // Big values: anything that loops over every jump length does about n² / 2 steps.
    const reachable = Array.from({ length: n }, (_, i) => n - i);
    const stuck = Array.from({ length: n }, (_, i) => (i < n / 2 ? n / 2 - i : 0));
    const start = performance.now();
    expect(canJump(reachable)).toBe(true);
    expect(canJump(stuck)).toBe(false);
    expect(furthestReach(stuck)).toBe(n / 2);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · Jump Game III (forwards or backwards)', () => {
  it('finds a path that goes backwards', () => {
    expect(canReachZero([4, 2, 3, 0, 3, 1, 2], 5)).toBe(true);
    expect(canReachZero([4, 2, 3, 0, 3, 1, 2], 0)).toBe(true);
  });

  it('returns false when every path loops without finding a zero', () => {
    expect(canReachZero([3, 0, 2, 1, 2], 2)).toBe(false);
    expect(canReachZero([1, 1], 0)).toBe(false);
  });

  it('returns true when the start already holds a zero', () => {
    expect(canReachZero([0], 0)).toBe(true);
    expect(canReachZero([2, 5, 0], 2)).toBe(true);
  });

  it('throws a RangeError for a start outside the array', () => {
    expect(() => canReachZero([1, 0], 2)).toThrow(RangeError);
    expect(() => canReachZero([1, 0], -1)).toThrow(RangeError);
    expect(() => canReachZero([], 0)).toThrow(RangeError);
  });

  it('matches brute force on 400 random arrays', () => {
    const rand = mulberry32(3132);
    for (let t = 0; t < 400; t++) {
      const n = 1 + Math.floor(rand() * 15);
      const arr = randomArray(rand, n, 5);
      const start = Math.floor(rand() * n);
      expect(canReachZero(arr, start)).toBe(bruteReachZero(arr, start));
    }
  });

  it('handles a long chain with no zero (cycles everywhere) quickly', () => {
    const n = 200_000;
    const arr = new Array<number>(n).fill(1);
    const start = performance.now();
    expect(canReachZero(arr, 0)).toBe(false);
    arr[n - 1] = 0;
    expect(canReachZero(arr, 0)).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
