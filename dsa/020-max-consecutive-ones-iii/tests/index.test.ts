import { describe, it, expect } from 'vitest';
import { longestOnes, bestFlips, OnesStream } from '../src/index';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomBits(rand: () => number, n: number, pOne = 0.6): number[] {
  return Array.from({ length: n }, () => (rand() < pOne ? 1 : 0));
}

// Brute-force reference: longest length first, then the smallest start.
function bruteBest(nums: number[], k: number): { start: number; len: number } {
  for (let len = nums.length; len >= 1; len--)
    for (let start = 0; start + len <= nums.length; start++) {
      let zeros = 0;
      for (let i = start; i < start + len; i++) if (nums[i] === 0) zeros++;
      if (zeros <= k) return { start, len };
    }
  return { start: 0, len: 0 };
}

function bruteFlips(nums: number[], k: number): number[] {
  const { start, len } = bruteBest(nums, k);
  const out: number[] = [];
  for (let i = start; i < start + len; i++) if (nums[i] === 0) out.push(i);
  return out;
}

describe('L1 · the longest run', () => {
  it('solves the classic examples', () => {
    expect(longestOnes([1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0], 2)).toBe(6);
    expect(longestOnes([0, 0, 1, 1, 0, 0, 1, 1, 1, 0, 1, 1, 0, 0, 0, 1, 1, 1, 1], 3)).toBe(10);
  });

  it('handles empty, all-zero and all-one arrays', () => {
    expect(longestOnes([], 2)).toBe(0);
    expect(longestOnes([0, 0, 0], 0)).toBe(0);
    expect(longestOnes([0, 0, 0], 2)).toBe(2);
    expect(longestOnes([1, 1, 1, 1], 0)).toBe(4);
  });

  it('never exceeds the array length when k is large', () => {
    expect(longestOnes([0, 1, 0, 1], 10)).toBe(4);
    expect(longestOnes([0], 1)).toBe(1);
  });

  it('rejects a negative or fractional k', () => {
    expect(() => longestOnes([1, 0], -1)).toThrow(RangeError);
    expect(() => longestOnes([1, 0], 0.5)).toThrow(RangeError);
  });

  it('matches a brute-force reference on random arrays', () => {
    const rand = mulberry32(20);
    for (let t = 0; t < 600; t++) {
      const nums = randomBits(rand, Math.floor(rand() * 20));
      const k = Math.floor(rand() * 5);
      expect(longestOnes(nums, k)).toBe(bruteBest(nums, k).len);
    }
  });
});

describe('L2 · one pass on 200,000 elements', () => {
  const N = 200_000;

  it('random bits with k = 1000', () => {
    const nums = randomBits(mulberry32(200), N, 0.5);
    const start = performance.now();
    const got = longestOnes(nums, 1000);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toBeGreaterThan(1000);
    expect(got).toBeLessThan(N);
  });

  it('alternating bits have a known answer', () => {
    const nums = Array.from({ length: N }, (_, i) => i % 2);
    const start = performance.now();
    // A window with k zeros and k + 1 ones: length 2k + 1.
    expect(longestOnes(nums, 5000)).toBe(10_001);
    expect(longestOnes(nums, 0)).toBe(1);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a single zero in the middle of ones', () => {
    const nums = new Array<number>(N).fill(1);
    nums[N / 2] = 0;
    const start = performance.now();
    expect(longestOnes(nums, 0)).toBe(N / 2);
    expect(longestOnes(nums, 1)).toBe(N);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('matches brute force on mostly-zero arrays', () => {
    const rand = mulberry32(201);
    for (let t = 0; t < 300; t++) {
      const nums = randomBits(rand, Math.floor(rand() * 20), 0.2);
      const k = Math.floor(rand() * 4);
      expect(longestOnes(nums, k)).toBe(bruteBest(nums, k).len);
    }
  });
});

describe('L3 · which zeros to flip, and an endless stream', () => {
  it('bestFlips returns the zeros of the leftmost longest window', () => {
    expect(bestFlips([1, 0, 1, 1, 0, 1, 0], 1)).toEqual([1]);
    expect(bestFlips([1, 1, 0, 0, 1], 2)).toEqual([2, 3]);
    expect(bestFlips([1, 1, 1], 2)).toEqual([]);
    expect(bestFlips([], 2)).toEqual([]);
    expect(() => bestFlips([1], -1)).toThrow(RangeError);
  });

  it('bestFlips matches a brute-force reference', () => {
    const rand = mulberry32(202);
    for (let t = 0; t < 500; t++) {
      const nums = randomBits(rand, Math.floor(rand() * 18), 0.5);
      const k = Math.floor(rand() * 4);
      expect(bestFlips(nums, k)).toEqual(bruteFlips(nums, k));
    }
  });

  it('OnesStream follows the README example and validates input', () => {
    const s = new OnesStream(1);
    expect([1, 0, 0, 1, 1].map((b) => s.push(b))).toEqual([1, 2, 2, 2, 3]);
    expect(() => s.push(2)).toThrow(RangeError);
    expect(() => new OnesStream(-1)).toThrow(RangeError);
    const zeroK = new OnesStream(0);
    expect([0, 1, 1, 0, 1].map((b) => zeroK.push(b))).toEqual([0, 1, 2, 2, 2]);
  });

  it('OnesStream matches longestOnes on every prefix', () => {
    const rand = mulberry32(203);
    for (let t = 0; t < 40; t++) {
      const k = Math.floor(rand() * 4);
      const bits = randomBits(rand, 25, 0.55);
      const s = new OnesStream(k);
      bits.forEach((b, i) => {
        expect(s.push(b)).toBe(bruteBest(bits.slice(0, i + 1), k).len);
      });
    }
  });

  it('OnesStream handles 2,000,000 bits quickly', () => {
    const s = new OnesStream(3);
    const rand = mulberry32(204);
    const start = performance.now();
    let last = 0;
    for (let i = 0; i < 2_000_000; i++) last = s.push(rand() < 0.9 ? 1 : 0);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(last).toBeGreaterThan(50);
  });
});
