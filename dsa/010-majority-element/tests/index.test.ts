import { describe, it, expect } from 'vitest';
import { majorityElement, boyerMooreCandidate, majorityElementsK } from '../src/index';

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
const randArray = (rng: () => number, maxLen: number, lo: number, hi: number) =>
  Array.from({ length: randInt(rng, 0, maxLen) }, () => randInt(rng, lo, hi));

// Brute-force reference: count everything.
function bruteMoreThan(nums: number[], k: number): number[] {
  const counts = new Map<number, number>();
  for (const x of nums) counts.set(x, (counts.get(x) ?? 0) + 1);
  return [...counts].filter(([, c]) => c * k > nums.length).map(([x]) => x).sort((a, b) => a - b);
}

describe('L1 · find the majority, if it exists', () => {
  it('finds the majority', () => {
    expect(majorityElement([3, 2, 3])).toBe(3);
    expect(majorityElement([2, 2, 1, 1, 1, 2, 2])).toBe(2);
  });

  it('returns null when no value has more than half', () => {
    expect(majorityElement([1, 2, 1, 2])).toBeNull(); // exactly half
    expect(majorityElement([1, 2, 3])).toBeNull();
    expect(majorityElement([])).toBeNull();
  });

  it('handles a single element, all equal, and negatives', () => {
    expect(majorityElement([7])).toBe(7);
    expect(majorityElement([4, 4, 4, 4])).toBe(4);
    expect(majorityElement([-1_000_000_000, 5, -1_000_000_000])).toBe(-1_000_000_000);
    expect(majorityElement([0, 0, 1])).toBe(0);
  });

  it('agrees with brute force and does not modify the input', () => {
    const rng = mulberry32(101);
    for (let t = 0; t < 300; t++) {
      const nums = randArray(rng, 15, -2, 2);
      const copy = [...nums];
      expect(majorityElement(nums)).toBe(bruteMoreThan(nums, 2)[0] ?? null);
      expect(nums).toEqual(copy);
    }
  });
});

describe('L2 · Boyer-Moore, O(1) extra space', () => {
  it('boyerMooreCandidate follows the algorithm exactly', () => {
    expect(boyerMooreCandidate([3, 2, 3])).toBe(3);
    expect(boyerMooreCandidate([1, 2, 3])).toBe(3);
    expect(boyerMooreCandidate([2, 2, 1, 1])).toBe(2);
    expect(boyerMooreCandidate([1, 1, 2, 2, 3])).toBe(3);
    expect(boyerMooreCandidate([5, 6, 6, 5, 5, 7])).toBe(5);
    expect(boyerMooreCandidate([])).toBeNull();
  });

  it('boyerMooreCandidate always finds the majority when there is one', () => {
    const rng = mulberry32(102);
    for (let t = 0; t < 300; t++) {
      const n = randInt(rng, 1, 30);
      const major = randInt(rng, -5, 5);
      const nums = Array.from({ length: n }, () => randInt(rng, -5, 5));
      // force a majority in random positions
      const need = Math.floor(n / 2) + 1;
      const positions = [...nums.keys()].sort(() => rng() - 0.5).slice(0, need);
      for (const p of positions) nums[p] = major;
      expect(boyerMooreCandidate(nums)).toBe(major);
      expect(majorityElement(nums)).toBe(major);
    }
  });

  it('majorityElement verifies the candidate (no false positives)', () => {
    // candidate after the first pass is 3, but 3 is not a majority
    expect(majorityElement([1, 1, 2, 2, 3])).toBeNull();
    expect(majorityElement([1, 2, 3, 3])).toBeNull();
  });

  it('handles 200k values quickly', () => {
    const rng = mulberry32(103);
    const n = 200_000;
    const nums = Array.from({ length: n }, (_, i) => (i % 2 === 0 ? 42 : randInt(rng, 0, 1_000_000)));
    nums.push(42); // 100,001 copies out of 200,001
    const start = performance.now();
    expect(majorityElement(nums)).toBe(42);
    nums.pop();
    nums.pop();
    nums[nums.length - 1] = 43; // 99,999 copies of 42 out of 199,999: not a majority
    expect(majorityElement(nums)).toBe(bruteMoreThan(nums, 2)[0] ?? null);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · more than n / k times', () => {
  it('solves the examples', () => {
    expect(majorityElementsK([3, 2, 3], 3)).toEqual([3]);
    expect(majorityElementsK([1, 1, 1, 3, 3, 2, 2, 2], 3)).toEqual([1, 2]);
    expect(majorityElementsK([1, 2, 3, 4], 2)).toEqual([]);
  });

  it('uses a strict threshold, and handles empty and single inputs', () => {
    expect(majorityElementsK([1, 1, 2, 2, 3, 3], 3)).toEqual([]); // exactly n/3 each
    expect(majorityElementsK([], 3)).toEqual([]);
    expect(majorityElementsK([9], 5)).toEqual([9]);
    expect(majorityElementsK([2, 1], 3)).toEqual([1, 2]);
  });

  it('rejects k below 2 or not an integer', () => {
    expect(() => majorityElementsK([1], 1)).toThrow(RangeError);
    expect(() => majorityElementsK([1], 0)).toThrow(RangeError);
    expect(() => majorityElementsK([1], 2.5)).toThrow(RangeError);
  });

  it('agrees with brute force for many k', () => {
    const rng = mulberry32(104);
    for (let t = 0; t < 400; t++) {
      const nums = randArray(rng, 25, -3, 3);
      const k = randInt(rng, 2, 6);
      expect(majorityElementsK(nums, k)).toEqual(bruteMoreThan(nums, k));
    }
  });

  it('handles 200k values with k = 3 quickly', () => {
    const rng = mulberry32(105);
    const nums = Array.from({ length: 200_000 }, (_, i) => (i % 3 === 0 ? 7 : i % 3 === 1 ? -7 : randInt(rng, 0, 1_000_000)));
    nums.push(7, -7);
    const start = performance.now();
    expect(majorityElementsK(nums, 3)).toEqual([-7, 7]);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
