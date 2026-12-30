import { describe, it, expect } from 'vitest';
import { MedianFinder, medianSlidingWindow } from '../src/index';

// Seeded random number generator (mulberry32), so every run is the same.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randInt = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

// Brute-force reference: sort a copy and read the middle.
function bruteMedian(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
const bruteWindows = (nums: number[], k: number) =>
  Array.from({ length: nums.length - k + 1 }, (_, i) => bruteMedian(nums.slice(i, i + k)));

describe('L1 · a running median', () => {
  it('matches the worked example', () => {
    const m = new MedianFinder();
    m.addNum(1);
    m.addNum(2);
    expect(m.findMedian()).toBe(1.5);
    m.addNum(3);
    expect(m.findMedian()).toBe(2);
    expect(m.size).toBe(3);
  });

  it('throws a RangeError before any number is added', () => {
    const m = new MedianFinder();
    expect(() => m.findMedian()).toThrow(RangeError);
    expect(m.size).toBe(0);
  });

  it('handles a single number and all-equal numbers', () => {
    const m = new MedianFinder();
    m.addNum(-7);
    expect(m.findMedian()).toBe(-7);
    m.addNum(-7);
    m.addNum(-7);
    expect(m.findMedian()).toBe(-7);
  });

  it('handles numbers arriving in descending order and negatives', () => {
    const m = new MedianFinder();
    [5, 4, 3, 2, 1, 0, -1].forEach((v) => m.addNum(v));
    expect(m.findMedian()).toBe(2);
    m.addNum(-2);
    expect(m.findMedian()).toBe(1.5);
  });

  it('averages the two middle values for an even count', () => {
    const m = new MedianFinder();
    [10, 1, 7, 2].forEach((v) => m.addNum(v));
    expect(m.findMedian()).toBe(4.5);
  });
});

describe('L2 · O(log n) add, O(1) median', () => {
  it('matches a sort reference after every add on random streams', () => {
    const r = rng(76);
    for (let trial = 0; trial < 30; trial++) {
      const m = new MedianFinder();
      const seen: number[] = [];
      for (let i = 0; i < 40; i++) {
        const v = randInt(r, -10, 10);
        m.addNum(v);
        seen.push(v);
        expect(m.findMedian()).toBe(bruteMedian(seen));
      }
    }
  });

  it('handles values up to 1e9 in absolute value', () => {
    const m = new MedianFinder();
    [1e9, -1e9, 1e9, 1e9].forEach((v) => m.addNum(v));
    expect(m.findMedian()).toBe(1e9);
    m.addNum(-1e9);
    m.addNum(-1e9);
    expect(m.findMedian()).toBe(0);
  });

  it('200,000 adds with a median after each finish well under 1.5 s', () => {
    const r = rng(760);
    const m = new MedianFinder();
    const values: number[] = [];
    let last = 0;
    const start = performance.now();
    for (let i = 0; i < 200_000; i++) {
      const v = randInt(r, -1e9, 1e9);
      values.push(v);
      m.addNum(v);
      last = m.findMedian();
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(last).toBe(bruteMedian(values));
  });

  it('200,000 sorted adds (a worst case for naive balancing) stay fast', () => {
    const m = new MedianFinder();
    const start = performance.now();
    for (let i = 0; i < 200_000; i++) {
      m.addNum(i);
      m.findMedian();
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(m.findMedian()).toBe(99_999.5);
  });
});

describe('L3 · sliding window median', () => {
  it('matches the worked example', () => {
    expect(medianSlidingWindow([1, 3, -1, -3, 5, 3, 6, 7], 3)).toEqual([1, -1, -1, 3, 5, 6]);
  });

  it('k = 1 returns the numbers, k = n returns one median', () => {
    expect(medianSlidingWindow([4, -2, 9], 1)).toEqual([4, -2, 9]);
    expect(medianSlidingWindow([4, -2, 9, 1], 4)).toEqual([2.5]);
  });

  it('handles even windows and repeated values', () => {
    expect(medianSlidingWindow([1, 2, 3, 4, 2, 3, 1, 4, 2], 4)).toEqual([2.5, 2.5, 3, 2.5, 2.5, 2.5]);
    expect(medianSlidingWindow([5, 5, 5, 5], 2)).toEqual([5, 5, 5]);
  });

  it('rejects k outside 1..n', () => {
    expect(() => medianSlidingWindow([1, 2], 0)).toThrow(RangeError);
    expect(() => medianSlidingWindow([1, 2], 3)).toThrow(RangeError);
    expect(() => medianSlidingWindow([], 1)).toThrow(RangeError);
  });

  it('matches a sort-every-window reference on random inputs with many duplicates', () => {
    const r = rng(7600);
    for (let trial = 0; trial < 150; trial++) {
      const nums = Array.from({ length: randInt(r, 1, 40) }, () => randInt(r, -4, 4));
      const k = randInt(r, 1, nums.length);
      expect(medianSlidingWindow(nums, k)).toEqual(bruteWindows(nums, k));
    }
  });

  it('100,000 numbers with k = 50,000 finish well under 1.5 s', () => {
    const r = rng(7601);
    const nums = Array.from({ length: 100_000 }, () => randInt(r, -1e6, 1e6));
    const start = performance.now();
    const got = medianSlidingWindow(nums, 50_000);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toHaveLength(50_001);
    expect(got[0]).toBe(bruteMedian(nums.slice(0, 50_000)));
    expect(got[50_000]).toBe(bruteMedian(nums.slice(50_000)));
    expect(got[12_345]).toBe(bruteMedian(nums.slice(12_345, 62_345)));
  });
});
