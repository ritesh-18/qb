import { describe, it, expect } from 'vitest';
import { topKFrequent, topKFrequentWords, FrequencyTracker } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randInt = (rng: () => number, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

// Brute-force reference: count, then sort every distinct value.
function bruteTopK<T>(items: T[], k: number, cmp: (a: T, b: T) => number): T[] {
  const distinct = [...new Set(items)];
  const freq = (x: T) => items.filter((y) => y === x).length;
  return distinct
    .map((x) => ({ x, f: freq(x) }))
    .sort((a, b) => b.f - a.f || cmp(a.x, b.x))
    .slice(0, k)
    .map((e) => e.x);
}
const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

describe('L1 · the k most frequent numbers', () => {
  it('returns the most frequent values, highest count first', () => {
    expect(topKFrequent([1, 1, 1, 2, 2, 3], 2)).toEqual([1, 2]);
    expect(topKFrequent([3, 3, 3, 2, 2, 1], 3)).toEqual([3, 2, 1]);
  });

  it('breaks ties by the smaller value', () => {
    expect(topKFrequent([4, 4, 5, 5, 6], 2)).toEqual([4, 5]);
    expect(topKFrequent([9, 8, 7], 2)).toEqual([7, 8]);
    expect(topKFrequent([5, 5, 5, 5], 1)).toEqual([5]);
  });

  it('returns every distinct value when k is larger, and [] for empty input', () => {
    expect(topKFrequent([7], 3)).toEqual([7]);
    expect(topKFrequent([2, 1, 2], 10)).toEqual([2, 1]);
    expect(topKFrequent([], 1)).toEqual([]);
  });

  it('handles negative and large values', () => {
    expect(topKFrequent([-1_000_000_000, 1_000_000_000, -1_000_000_000, -1], 2)).toEqual([-1_000_000_000, -1]);
  });

  it('rejects k that is not a positive integer', () => {
    expect(() => topKFrequent([1], 0)).toThrow(RangeError);
    expect(() => topKFrequent([1], -2)).toThrow(RangeError);
    expect(() => topKFrequent([1], 1.5)).toThrow(RangeError);
  });
});

describe('L2 · scale', () => {
  it('agrees with brute force on random arrays', () => {
    const rng = mulberry32(51);
    for (let t = 0; t < 300; t++) {
      const nums = Array.from({ length: randInt(rng, 0, 25) }, () => randInt(rng, -6, 6));
      const k = randInt(rng, 1, 6);
      expect(topKFrequent(nums, k)).toEqual(bruteTopK(nums, k, (a, b) => a - b));
    }
  });

  it('handles 200k values with 100k distinct quickly', () => {
    const rng = mulberry32(52);
    const nums = Array.from({ length: 200_000 }, () => randInt(rng, 0, 99_999));
    for (let i = 0; i < 50; i++) nums.push(424_242); // a clear winner
    const start = performance.now();
    const res = topKFrequent(nums, 10);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(res).toHaveLength(10);
    expect(res[0]).toBe(424_242);
  });

  it('handles 200k values where all are distinct (every value ties)', () => {
    const nums = Array.from({ length: 200_000 }, (_, i) => 200_000 - i);
    const start = performance.now();
    expect(topKFrequent(nums, 3)).toEqual([1, 2, 3]);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('handles 200k copies of very few values', () => {
    const nums = Array.from({ length: 200_000 }, (_, i) => i % 3);
    nums.push(2, 2); // counts: 0 -> 66667, 1 -> 66667, 2 -> 66668
    expect(topKFrequent(nums, 2)).toEqual([2, 0]);
  });
});

describe('L3 · words and a live tracker', () => {
  it('topKFrequentWords orders by count, then alphabetically', () => {
    expect(topKFrequentWords(['i', 'love', 'code', 'i', 'love', 'tea'], 2)).toEqual(['i', 'love']);
    expect(topKFrequentWords(['b', 'a', 'c'], 2)).toEqual(['a', 'b']);
    expect(topKFrequentWords(['B', 'a', 'a', 'B'], 2)).toEqual(['B', 'a']); // 'B' < 'a' in code-unit order
    expect(() => topKFrequentWords(['a'], 0)).toThrow(RangeError);
  });

  it('topKFrequentWords agrees with brute force', () => {
    const rng = mulberry32(53);
    const pool = ['ant', 'bee', 'cat', 'dog', 'eel', 'fox'];
    for (let t = 0; t < 200; t++) {
      const words = Array.from({ length: randInt(rng, 0, 20) }, () => pool[randInt(rng, 0, pool.length - 1)]!);
      const k = randInt(rng, 1, 7);
      expect(topKFrequentWords(words, k)).toEqual(bruteTopK(words, k, byString));
    }
  });

  it('FrequencyTracker follows adds and removes', () => {
    const t = new FrequencyTracker();
    t.add('cricket');
    t.add('ipl');
    t.add('cricket');
    expect(t.top(1)).toEqual(['cricket']);
    expect(t.count('ipl')).toBe(1);
    expect(t.count('nothing')).toBe(0);
    expect(t.remove('cricket')).toBe(true);
    expect(t.top(2)).toEqual(['cricket', 'ipl']);
  });

  it('FrequencyTracker hides items whose count drops to zero', () => {
    const t = new FrequencyTracker();
    t.add('a');
    expect(t.remove('a')).toBe(true);
    expect(t.remove('a')).toBe(false);
    expect(t.remove('never')).toBe(false);
    expect(t.top(5)).toEqual([]);
    expect(t.count('a')).toBe(0);
    expect(() => t.top(0)).toThrow(RangeError);
  });

  it('FrequencyTracker matches brute force over a random sequence', () => {
    const rng = mulberry32(54);
    const t = new FrequencyTracker();
    const live: string[] = [];
    for (let step = 0; step < 500; step++) {
      const item = 'x' + randInt(rng, 0, 9);
      if (rng() < 0.7) {
        t.add(item);
        live.push(item);
      } else {
        const i = live.indexOf(item);
        expect(t.remove(item)).toBe(i !== -1);
        if (i !== -1) live.splice(i, 1);
      }
      if (step % 50 === 0) expect(t.top(3)).toEqual(bruteTopK(live, 3, byString));
    }
  });
});
