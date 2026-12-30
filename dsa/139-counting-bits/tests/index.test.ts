import { describe, it, expect } from 'vitest';
import { countBits, totalSetBits, totalHammingDistance } from '../src/index';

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

// Brute-force popcount using arithmetic only, so it works above 2^31 too.
function popcount(x: number): number {
  let c = 0;
  while (x > 0) {
    c += x % 2;
    x = Math.floor(x / 2);
  }
  return c;
}

function bruteTotal(n: number): number {
  let t = 0;
  for (let i = 0; i <= n; i++) t += popcount(i);
  return t;
}

// Brute force: compare every pair. O(n² · bits).
function bruteHamming(nums: number[]): number {
  let t = 0;
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) t += popcount((nums[i]! ^ nums[j]!) >>> 0);
  }
  return t;
}

describe('L1 · popcount of 0..n', () => {
  it('solves the classic examples', () => {
    expect(countBits(2)).toEqual([0, 1, 1]);
    expect(countBits(5)).toEqual([0, 1, 1, 2, 1, 2]);
  });

  it('handles n = 0 and n = 1', () => {
    expect(countBits(0)).toEqual([0]);
    expect(countBits(1)).toEqual([0, 1]);
  });

  it('gets powers of two and the numbers just below them right', () => {
    const ans = countBits(1024);
    expect(ans[1023]).toBe(10);
    expect(ans[1024]).toBe(1);
    expect(ans[767]).toBe(9);
  });

  it('throws a RangeError for invalid n', () => {
    expect(() => countBits(-1)).toThrow(RangeError);
    expect(() => countBits(2.5)).toThrow(RangeError);
    expect(() => countBits(10_000_001)).toThrow(RangeError);
  });

  it('matches a brute-force popcount for every value up to 5,000', () => {
    const ans = countBits(5000);
    expect(ans.length).toBe(5001);
    for (let i = 0; i <= 5000; i++) expect(ans[i]).toBe(popcount(i));
  });

  it('builds 2 million answers quickly', () => {
    const start = performance.now();
    const ans = countBits(2_000_000);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(ans[2_000_000]).toBe(popcount(2_000_000));
    expect(ans[2 ** 20 - 1]).toBe(20);
  });
});

describe('L2 · the total, for huge n', () => {
  it('solves small examples', () => {
    expect(totalSetBits(0)).toBe(0);
    expect(totalSetBits(1)).toBe(1);
    expect(totalSetBits(5)).toBe(7);
    expect(totalSetBits(7)).toBe(12);
  });

  it('matches brute force for 300 random n up to 3,000', () => {
    const rand = mulberry32(139);
    for (let t = 0; t < 300; t++) {
      const n = Math.floor(rand() * 3001);
      expect(totalSetBits(n)).toBe(bruteTotal(n));
    }
  });

  it('uses the closed form for 2^k - 1 and handles 2^40', () => {
    // From 0 to 2^k - 1, every bit is set in exactly half the numbers.
    for (const k of [10, 31, 32, 33, 40]) {
      expect(totalSetBits(2 ** k - 1)).toBe(k * 2 ** (k - 1));
    }
    expect(totalSetBits(2 ** 40)).toBe(40 * 2 ** 39 + 1);
  });

  it('throws a RangeError outside 0..2^40', () => {
    expect(() => totalSetBits(-1)).toThrow(RangeError);
    expect(() => totalSetBits(2 ** 40 + 1)).toThrow(RangeError);
    expect(() => totalSetBits(1.5)).toThrow(RangeError);
  });

  it('answers 20,000 large queries quickly and consistently', () => {
    const rand = mulberry32(2139);
    const start = performance.now();
    for (let t = 0; t < 20_000; t++) {
      const n = Math.floor(rand() * 2 ** 40);
      // Adding one more number changes the total by exactly its popcount.
      expect(totalSetBits(n + 1) - totalSetBits(n)).toBe(popcount(n + 1));
    }
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · total Hamming distance', () => {
  it('solves the classic examples', () => {
    expect(totalHammingDistance([4, 14, 2])).toBe(6);
    expect(totalHammingDistance([4, 14, 4])).toBe(4);
  });

  it('returns 0 for fewer than two numbers and for all-equal numbers', () => {
    expect(totalHammingDistance([])).toBe(0);
    expect(totalHammingDistance([7])).toBe(0);
    expect(totalHammingDistance([9, 9, 9, 9])).toBe(0);
  });

  it('handles the largest values', () => {
    expect(totalHammingDistance([0, 1_000_000_000])).toBe(popcount(1_000_000_000));
    expect(totalHammingDistance([2 ** 29, 0, 2 ** 29])).toBe(2);
  });

  it('matches brute force on 200 random arrays', () => {
    const rand = mulberry32(3139);
    for (let t = 0; t < 200; t++) {
      const n = Math.floor(rand() * 25);
      const nums = Array.from({ length: n }, () => Math.floor(rand() * 1_000_000_001));
      expect(totalHammingDistance(nums)).toBe(bruteHamming(nums));
    }
  });

  it('handles 100,000 numbers quickly', () => {
    const rand = mulberry32(4139);
    const nums = Array.from({ length: 100_000 }, () => Math.floor(rand() * 1_000_000_001));
    const start = performance.now();
    const got = totalHammingDistance(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    // Check one bit by hand: the answer must be at least that bit's contribution.
    let ones = 0;
    for (const x of nums) ones += x & 1;
    expect(got).toBeGreaterThanOrEqual(ones * (nums.length - ones));
    // Half-and-half split: 50,000 zeros and 50,000 copies of 2^29 - 1 → 29 bits × 50,000²
    const split = [...new Array<number>(50_000).fill(0), ...new Array<number>(50_000).fill(2 ** 29 - 1)];
    expect(totalHammingDistance(split)).toBe(29 * 50_000 * 50_000);
  });
});
