import { describe, it, expect } from 'vitest';
import { KthLargest, KthLargestWithRemove } from '../src/index';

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

// Brute-force reference: sort everything, pick the k-th largest.
function bruteKth(all: number[], k: number): number | undefined {
  if (all.length < k) return undefined;
  return [...all].sort((a, b) => b - a)[k - 1];
}

describe('L1 · kth largest in a stream', () => {
  it('matches the worked example', () => {
    const t = new KthLargest(3, [4, 5, 8, 2]);
    expect([3, 5, 10, 9, 4].map((v) => t.add(v))).toEqual([4, 5, 5, 8, 8]);
  });

  it('returns undefined until k values have arrived', () => {
    const t = new KthLargest(2);
    expect(t.add(1)).toBeUndefined();
    expect(t.add(7)).toBe(1);
    expect(t.add(3)).toBe(3);
  });

  it('k = 1 tracks the maximum, including negative numbers', () => {
    const t = new KthLargest(1, [-5]);
    expect(t.add(-9)).toBe(-5);
    expect(t.add(0)).toBe(0);
    expect(t.add(-1)).toBe(0);
  });

  it('counts duplicates separately', () => {
    const t = new KthLargest(2, [5, 5]);
    expect(t.add(1)).toBe(5);
    expect(t.add(5)).toBe(5);
    expect(t.add(6)).toBe(5);
    expect(t.add(6)).toBe(6);
  });

  it('rejects a k that is not a positive integer', () => {
    expect(() => new KthLargest(0)).toThrow(RangeError);
    expect(() => new KthLargest(-2)).toThrow(RangeError);
    expect(() => new KthLargest(1.5)).toThrow(RangeError);
  });

  it('does not change the nums array passed in', () => {
    const nums = [9, 1, 8, 2, 7];
    const t = new KthLargest(2, nums);
    t.add(10);
    expect(nums).toEqual([9, 1, 8, 2, 7]);
  });
});

describe('L2 · O(log k) per add', () => {
  it('matches a brute-force reference on random streams', () => {
    const r = rng(71);
    for (let trial = 0; trial < 40; trial++) {
      const k = randInt(r, 1, 8);
      const init = Array.from({ length: randInt(r, 0, 10) }, () => randInt(r, -20, 20));
      const t = new KthLargest(k, init);
      const all = [...init];
      for (let i = 0; i < 30; i++) {
        const v = randInt(r, -20, 20);
        all.push(v);
        expect(t.add(v)).toBe(bruteKth(all, k));
      }
    }
  });

  it('handles very large and very small values', () => {
    const t = new KthLargest(2, [Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER]);
    expect(t.add(0)).toBe(0);
    expect(t.add(Number.MAX_SAFE_INTEGER - 1)).toBe(Number.MAX_SAFE_INTEGER - 1);
  });

  it('k = 50,000 with 200,000 adds finishes well under 1.5 s', () => {
    const r = rng(7);
    const k = 50_000;
    const t = new KthLargest(k);
    const all: number[] = [];
    let last: number | undefined;
    const start = performance.now();
    for (let i = 0; i < 200_000; i++) {
      const v = randInt(r, -1e9, 1e9);
      all.push(v);
      last = t.add(v);
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(last).toBe(bruteKth(all, k));
  });

  it('a large initial array followed by many adds stays fast', () => {
    const r = rng(8);
    const init = Array.from({ length: 100_000 }, () => randInt(r, 0, 1e6));
    const start = performance.now();
    const t = new KthLargest(40_000, init);
    let last: number | undefined;
    for (let i = 0; i < 100_000; i++) last = t.add(i);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(last).toBe(bruteKth([...init, ...Array.from({ length: 100_000 }, (_, i) => i)], 40_000));
  });
});

describe('L3 · kth largest with removals', () => {
  it('matches the worked example', () => {
    const t = new KthLargestWithRemove(2, [1, 5, 3]);
    expect(t.kth()).toBe(3);
    expect(t.remove(5)).toBe(true);
    expect(t.kth()).toBe(1);
    expect(t.remove(42)).toBe(false);
    expect(t.size).toBe(2);
  });

  it('removes only one copy of a duplicate', () => {
    const t = new KthLargestWithRemove(2, [4, 4, 4]);
    expect(t.remove(4)).toBe(true);
    expect(t.size).toBe(2);
    expect(t.kth()).toBe(4);
    t.remove(4);
    expect(t.kth()).toBeUndefined();
  });

  it('a removal brings a smaller value back into the top k', () => {
    const t = new KthLargestWithRemove(3);
    [10, 20, 30, 1].forEach((v) => t.add(v));
    expect(t.kth()).toBe(10);
    t.remove(30);
    expect(t.kth()).toBe(1);
  });

  it('rejects an invalid k', () => {
    expect(() => new KthLargestWithRemove(0)).toThrow(RangeError);
  });

  it('matches a brute-force multiset on random operations', () => {
    const r = rng(710);
    const k = 3;
    const t = new KthLargestWithRemove(k);
    const all: number[] = [];
    for (let i = 0; i < 2000; i++) {
      const v = randInt(r, -10, 10);
      if (r() < 0.55) {
        t.add(v);
        all.push(v);
      } else {
        const idx = all.indexOf(v);
        expect(t.remove(v)).toBe(idx !== -1);
        if (idx !== -1) all.splice(idx, 1);
      }
      expect(t.kth()).toBe(bruteKth(all, k));
      expect(t.size).toBe(all.length);
    }
  });
});
