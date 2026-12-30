import { describe, it, expect } from 'vitest';
import { containsDuplicate, firstRepeated, containsNearbyDuplicate, containsNearbyAlmostDuplicate } from '../src/index';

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

// Brute-force references
function bruteFirstRepeated(nums: number[]): number | null {
  for (let j = 0; j < nums.length; j++)
    for (let i = 0; i < j; i++) if (nums[i] === nums[j]) return nums[j]!;
  return null;
}
function bruteAlmost(nums: number[], indexDiff: number, valueDiff: number): boolean {
  for (let i = 0; i < nums.length; i++)
    for (let j = i + 1; j < nums.length && j - i <= indexDiff; j++)
      if (Math.abs(nums[i]! - nums[j]!) <= valueDiff) return true;
  return false;
}

describe('L1 · any repeated value', () => {
  it('finds a duplicate', () => {
    expect(containsDuplicate([1, 2, 3, 1])).toBe(true);
    expect(containsDuplicate([1, 1, 1, 3, 3, 4, 3, 2, 4, 2])).toBe(true);
  });

  it('returns false when all values are distinct', () => {
    expect(containsDuplicate([1, 2, 3, 4])).toBe(false);
    expect(containsDuplicate([-1, 0, 1])).toBe(false);
  });

  it('handles empty, single and all-equal arrays', () => {
    expect(containsDuplicate([])).toBe(false);
    expect(containsDuplicate([7])).toBe(false);
    expect(containsDuplicate([4, 4, 4, 4])).toBe(true);
  });

  it('handles large and negative values and does not modify the input', () => {
    const nums = [1_000_000_000, -1_000_000_000, 0, -1_000_000_000];
    expect(containsDuplicate(nums)).toBe(true);
    expect(nums).toEqual([1_000_000_000, -1_000_000_000, 0, -1_000_000_000]);
    const unsorted = [3, 1, 2];
    containsDuplicate(unsorted);
    expect(unsorted).toEqual([3, 1, 2]);
  });
});

describe('L2 · linear time and first repeated value', () => {
  it('handles 200k distinct values quickly (O(n²) would time out)', () => {
    const nums = Array.from({ length: 200_000 }, (_, i) => (i * 7919) % 200_003);
    const start = performance.now();
    expect(containsDuplicate(nums)).toBe(false);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('firstRepeated returns the earliest second occurrence', () => {
    expect(firstRepeated([2, 5, 1, 5, 2])).toBe(5);
    expect(firstRepeated([1, 2, 3])).toBeNull();
    expect(firstRepeated([])).toBeNull();
    expect(firstRepeated([0, 0])).toBe(0);
  });

  it('firstRepeated agrees with brute force on random arrays', () => {
    const rng = mulberry32(7);
    for (let t = 0; t < 300; t++) {
      const nums = randArray(rng, 20, -15, 15);
      expect(firstRepeated(nums)).toBe(bruteFirstRepeated(nums));
      expect(containsDuplicate(nums)).toBe(bruteFirstRepeated(nums) !== null);
    }
  });

  it('firstRepeated is linear when the repeat is at the very end', () => {
    const nums = Array.from({ length: 200_000 }, (_, i) => i);
    nums.push(199_999);
    const start = performance.now();
    expect(firstRepeated(nums)).toBe(199_999);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · nearby duplicates', () => {
  it('containsNearbyDuplicate respects the distance k', () => {
    expect(containsNearbyDuplicate([1, 2, 3, 1], 3)).toBe(true);
    expect(containsNearbyDuplicate([1, 0, 1, 1], 1)).toBe(true);
    expect(containsNearbyDuplicate([1, 2, 3, 1, 2, 3], 2)).toBe(false);
    expect(containsNearbyDuplicate([1, 1], 0)).toBe(false);
    expect(containsNearbyDuplicate([], 5)).toBe(false);
  });

  it('containsNearbyDuplicate agrees with brute force', () => {
    const rng = mulberry32(8);
    for (let t = 0; t < 300; t++) {
      const nums = randArray(rng, 20, 0, 10);
      const k = randInt(rng, 0, 6);
      expect(containsNearbyDuplicate(nums, k)).toBe(bruteAlmost(nums, k, 0));
    }
  });

  it('containsNearbyAlmostDuplicate handles the examples and invalid limits', () => {
    expect(containsNearbyAlmostDuplicate([1, 2, 3, 1], 3, 0)).toBe(true);
    expect(containsNearbyAlmostDuplicate([1, 5, 9, 1, 5, 9], 2, 3)).toBe(false);
    expect(containsNearbyAlmostDuplicate([1, 2], 0, 5)).toBe(false);
    expect(containsNearbyAlmostDuplicate([1, 2], 1, -1)).toBe(false);
  });

  it('containsNearbyAlmostDuplicate works across zero and with negatives', () => {
    expect(containsNearbyAlmostDuplicate([-3, 3], 1, 6)).toBe(true);
    expect(containsNearbyAlmostDuplicate([-3, 3], 1, 5)).toBe(false);
    expect(containsNearbyAlmostDuplicate([-1, -1], 1, 0)).toBe(true);
    expect(containsNearbyAlmostDuplicate([-1_000_000_000, 1_000_000_000], 1, 2_000_000_000)).toBe(true);
  });

  it('containsNearbyAlmostDuplicate agrees with brute force', () => {
    const rng = mulberry32(9);
    for (let t = 0; t < 400; t++) {
      const nums = randArray(rng, 18, -30, 30);
      const indexDiff = randInt(rng, 0, 6);
      const valueDiff = randInt(rng, 0, 5);
      expect(containsNearbyAlmostDuplicate(nums, indexDiff, valueDiff)).toBe(bruteAlmost(nums, indexDiff, valueDiff));
    }
  });

  it('containsNearbyAlmostDuplicate is fast with a huge window', () => {
    // values far apart, so the answer is false and every window position is checked
    const nums = Array.from({ length: 100_000 }, (_, i) => i * 10);
    const start = performance.now();
    expect(containsNearbyAlmostDuplicate(nums, 50_000, 9)).toBe(false);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
