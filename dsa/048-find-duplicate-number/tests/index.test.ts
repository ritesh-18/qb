import { describe, it, expect } from 'vitest';
import { findDuplicate, findAllDuplicates } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(a: T[], rnd: () => number): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** n + 1 values in 1..n where `dup` appears `copies` times and every other value at most once. */
function makeInput(n: number, dup: number, copies: number, rnd: () => number): number[] {
  const others = shuffle(Array.from({ length: n }, (_, i) => i + 1).filter((v) => v !== dup), rnd);
  const arr = [...others.slice(0, n + 1 - copies), ...Array<number>(copies).fill(dup)];
  return shuffle(arr, rnd);
}

// Brute-force references.
function refDuplicate(nums: readonly number[]): number {
  for (let i = 0; i < nums.length; i++) for (let j = i + 1; j < nums.length; j++) if (nums[i] === nums[j]) return nums[i]!;
  return -1;
}
function refAllDuplicates(nums: number[]): number[] {
  const count = new Map<number, number>();
  for (const v of nums) count.set(v, (count.get(v) ?? 0) + 1);
  return [...count].filter(([, c]) => c === 2).map(([v]) => v).sort((a, b) => a - b);
}

describe('L1 · find the duplicate', () => {
  it('finds the duplicate in small examples', () => {
    expect(findDuplicate(Object.freeze([1, 3, 4, 2, 2]))).toBe(2);
    expect(findDuplicate(Object.freeze([3, 1, 3, 4, 2]))).toBe(3);
  });

  it('handles the smallest input, n = 1', () => {
    expect(findDuplicate(Object.freeze([1, 1]))).toBe(1);
  });

  it('handles a value repeated many times', () => {
    expect(findDuplicate(Object.freeze([2, 2, 2, 2, 2]))).toBe(2);
    expect(findDuplicate(Object.freeze([4, 1, 4, 4, 4]))).toBe(4);
  });

  it('does not modify the input (it is frozen)', () => {
    const nums = Object.freeze([5, 4, 1, 3, 2, 5]);
    expect(findDuplicate(nums)).toBe(5);
    expect(nums).toEqual([5, 4, 1, 3, 2, 5]);
  });

  it('matches a brute-force reference on 400 random inputs', () => {
    const rnd = mulberry32(48);
    for (let t = 0; t < 400; t++) {
      const n = 1 + Math.floor(rnd() * 40);
      const dup = 1 + Math.floor(rnd() * n);
      const copies = 2 + Math.floor(rnd() * Math.min(n, 4));
      const nums = Object.freeze(makeInput(n, dup, copies, rnd));
      expect(findDuplicate(nums)).toBe(refDuplicate(nums));
    }
  });
});

describe('L2 · O(n) time, O(1) space, read-only', () => {
  it('finds the duplicate when it is the largest or smallest value', () => {
    const rnd = mulberry32(4801);
    expect(findDuplicate(Object.freeze(makeInput(1000, 1000, 2, rnd)))).toBe(1000);
    expect(findDuplicate(Object.freeze(makeInput(1000, 1, 2, rnd)))).toBe(1);
  });

  it('handles 1,000,000 values with one pair quickly', () => {
    const rnd = mulberry32(4802);
    const nums = Object.freeze(makeInput(1_000_000, 777_777, 2, rnd));
    const start = performance.now();
    expect(findDuplicate(nums)).toBe(777_777);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('handles 1,000,000 values where half are the duplicate', () => {
    const rnd = mulberry32(4803);
    const nums = Object.freeze(makeInput(1_000_000, 31_337, 500_000, rnd));
    const start = performance.now();
    expect(findDuplicate(nums)).toBe(31_337);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('works on a sorted input', () => {
    expect(findDuplicate(Object.freeze([1, 2, 3, 4, 5, 6, 6, 7]))).toBe(6);
  });
});

describe('L3 · all values that appear twice', () => {
  it('finds every duplicate, in ascending order', () => {
    expect(findAllDuplicates([4, 3, 2, 7, 8, 2, 3, 1])).toEqual([2, 3]);
    expect(findAllDuplicates([1, 1, 2])).toEqual([1]);
  });

  it('returns [] when there are none', () => {
    expect(findAllDuplicates([])).toEqual([]);
    expect(findAllDuplicates([1])).toEqual([]);
    expect(findAllDuplicates([3, 1, 2])).toEqual([]);
  });

  it('restores the input array before returning', () => {
    const nums = [5, 4, 6, 7, 9, 3, 10, 9, 5, 6];
    expect(findAllDuplicates(nums)).toEqual([5, 6, 9]);
    expect(nums).toEqual([5, 4, 6, 7, 9, 3, 10, 9, 5, 6]);
  });

  it('matches a Map-based reference on random inputs', () => {
    const rnd = mulberry32(4848);
    for (let t = 0; t < 300; t++) {
      const n = Math.floor(rnd() * 50);
      // pick values; each one appears once or twice, total length exactly n
      const pool = shuffle(Array.from({ length: n }, (_, i) => i + 1), rnd);
      const arr: number[] = [];
      for (const v of pool) {
        if (arr.length >= n) break;
        arr.push(v);
        if (arr.length < n && rnd() < 0.4) arr.push(v);
      }
      shuffle(arr, rnd);
      const copy = [...arr];
      expect(findAllDuplicates(arr)).toEqual(refAllDuplicates(copy));
      expect(arr).toEqual(copy);
    }
  });

  it('handles 1,000,000 values quickly', () => {
    const n = 1_000_000;
    const nums = Array.from({ length: n }, (_, i) => (i % 2 === 0 ? i + 1 : i)); // 1,1,3,3,5,5,...
    const start = performance.now();
    const out = findAllDuplicates(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out.length).toBe(n / 2);
    expect(out[0]).toBe(1);
    expect(out[out.length - 1]).toBe(n - 1);
  });
});
