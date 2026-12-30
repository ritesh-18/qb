import { describe, it, expect } from 'vitest';
import { maxCoins, burstOrder } from '../src/index';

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

function randomNums(rand: () => number, n: number, max: number): number[] {
  return Array.from({ length: n }, () => Math.floor(rand() * (max + 1)));
}

// Brute force: try every order, memoised on the set of balloons still left (n <= 12).
function brute(nums: number[]): number {
  const n = nums.length;
  const memo = new Map<number, number>();
  const go = (left: number): number => {
    if (left === 0) return 0;
    const hit = memo.get(left);
    if (hit !== undefined) return hit;
    let best = 0;
    for (let i = 0; i < n; i++) {
      if (!(left & (1 << i))) continue;
      let l = i - 1;
      while (l >= 0 && !(left & (1 << l))) l--;
      let r = i + 1;
      while (r < n && !(left & (1 << r))) r++;
      const coins = (l >= 0 ? nums[l]! : 1) * nums[i]! * (r < n ? nums[r]! : 1);
      best = Math.max(best, coins + go(left & ~(1 << i)));
    }
    memo.set(left, best);
    return best;
  };
  return go((1 << n) - 1);
}

// Burst in the given order and add up the coins. Returns NaN if the order is not a permutation.
function simulate(nums: number[], order: number[]): number {
  if (order.length !== nums.length || new Set(order).size !== nums.length) return NaN;
  const alive = new Array<boolean>(nums.length).fill(true);
  let total = 0;
  for (const i of order) {
    if (!Number.isInteger(i) || i < 0 || i >= nums.length || !alive[i]) return NaN;
    let l = i - 1;
    while (l >= 0 && !alive[l]) l--;
    let r = i + 1;
    while (r < nums.length && !alive[r]) r++;
    total += (l >= 0 ? nums[l]! : 1) * nums[i]! * (r < nums.length ? nums[r]! : 1);
    alive[i] = false;
  }
  return total;
}

describe('L1 · maximum coins', () => {
  it('solves the classic examples', () => {
    expect(maxCoins([3, 1, 5, 8])).toBe(167);
    expect(maxCoins([1, 5])).toBe(10);
  });

  it('no balloons gives 0, one balloon gives its value', () => {
    expect(maxCoins([])).toBe(0);
    expect(maxCoins([7])).toBe(7);
    expect(maxCoins([0])).toBe(0);
  });

  it('zeros are handled', () => {
    expect(maxCoins([0, 0, 0])).toBe(0);
    expect(maxCoins([5, 0, 5])).toBe(brute([5, 0, 5]));
    expect(maxCoins([5, 0, 5])).toBe(30); // burst 0 (0), then 5 (5*5*1), then 5 (5)
  });

  it('rejects negative or fractional values', () => {
    expect(() => maxCoins([1, -2])).toThrow(RangeError);
    expect(() => maxCoins([1.5])).toThrow(RangeError);
  });
});

describe('L2 · O(n^3) interval DP', () => {
  it('matches brute force on random inputs', () => {
    const rand = rng(130);
    for (let i = 0; i < 120; i++) {
      const nums = randomNums(rand, Math.floor(rand() * 11), 9);
      expect(maxCoins(nums)).toBe(brute(nums));
    }
  });

  it('all ones: every burst is worth exactly 1', () => {
    expect(maxCoins(new Array(400).fill(1))).toBe(400);
  });

  it('all 100s: (n-2)·c³ + c² + c', () => {
    expect(maxCoins(new Array(400).fill(100))).toBe(398 * 1_000_000 + 10_000 + 100);
  });

  it('400 random balloons in well under 1.5 s', () => {
    const nums = randomNums(rng(2), 400, 100);
    const start = performance.now();
    const ans = maxCoins(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(ans).toBeGreaterThan(0);
    expect(ans).toBeLessThanOrEqual(400 * 100 ** 3);
  });
});

describe('L3 · the burst order', () => {
  it('returns an order worth 167 for the classic example', () => {
    const order = burstOrder([3, 1, 5, 8]);
    expect(simulate([3, 1, 5, 8], order)).toBe(167);
  });

  it('empty and single inputs', () => {
    expect(burstOrder([])).toEqual([]);
    expect(burstOrder([4])).toEqual([0]);
  });

  it('random inputs: a permutation that reaches the maximum', () => {
    const rand = rng(31);
    for (let i = 0; i < 120; i++) {
      const nums = randomNums(rand, Math.floor(rand() * 10), 9);
      expect(simulate(nums, burstOrder(nums))).toBe(brute(nums));
    }
  });

  it('reconstructs 400 balloons quickly', () => {
    const nums = randomNums(rng(12), 400, 100);
    const start = performance.now();
    const order = burstOrder(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(simulate(nums, order)).toBe(maxCoins(nums));
  });
});
