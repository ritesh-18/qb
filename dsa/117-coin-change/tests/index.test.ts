import { describe, it, expect } from 'vitest';
import { coinChange, coinChangePlan, countCombinations } from '../src/index';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomCoins(r: () => number, k: number, max: number): number[] {
  return Array.from({ length: k }, () => 1 + Math.floor(r() * max));
}

// Brute force: try every coin as the next one, no memo (small amounts only).
function bruteMin(coins: number[], amount: number): number {
  if (amount === 0) return 0;
  let best = Infinity;
  for (const c of new Set(coins)) if (c <= amount) best = Math.min(best, 1 + bruteMin(coins, amount - c));
  return best;
}
const bruteAnswer = (coins: number[], amount: number) => {
  const b = bruteMin(coins, amount);
  return b === Infinity ? -1 : b;
};

// Brute force: choose how many of each coin, one coin type at a time.
function bruteCombos(coins: number[], amount: number, i = 0): number {
  if (amount === 0) return 1;
  if (i === coins.length) return 0;
  let total = 0;
  for (let used = 0; used * coins[i]! <= amount; used++) total += bruteCombos(coins, amount - used * coins[i]!, i + 1);
  return total;
}

describe('L1 · fewest coins', () => {
  it('solves the examples', () => {
    expect(coinChange([1, 2, 5], 11)).toBe(3);
    expect(coinChange([2], 3)).toBe(-1);
    expect(coinChange([1], 0)).toBe(0);
  });

  it('greedy (largest coin first) is not always right', () => {
    expect(coinChange([1, 3, 4], 6)).toBe(2); // 3 + 3, not 4 + 1 + 1
    expect(coinChange([9, 6, 5, 1], 11)).toBe(2); // 6 + 5
  });

  it('handles empty coins, duplicates and unreachable amounts', () => {
    expect(coinChange([], 0)).toBe(0);
    expect(coinChange([], 7)).toBe(-1);
    expect(coinChange([3, 3, 3], 9)).toBe(3);
    expect(coinChange([4, 6], 7)).toBe(-1);
  });

  it('rejects invalid coins and amounts', () => {
    expect(() => coinChange([0, 1], 5)).toThrow(RangeError);
    expect(() => coinChange([1, 2], -1)).toThrow(RangeError);
    expect(() => coinChange([1.5], 3)).toThrow(RangeError);
  });
});

describe('L2 · O(amount × coins)', () => {
  it('matches brute force on random inputs', () => {
    const r = rng(117);
    for (let i = 0; i < 200; i++) {
      const coins = randomCoins(r, 1 + Math.floor(r() * 3), 9);
      const amount = Math.floor(r() * 22);
      expect(coinChange(coins, amount)).toBe(bruteAnswer(coins, amount));
    }
  });

  it('amount 100,000 with 50 coin types finishes quickly', () => {
    const r = rng(8);
    const coins = randomCoins(r, 50, 500).map((c) => c + 37);
    const start = performance.now();
    const ans = coinChange(coins, 100_000);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(ans).toBeGreaterThan(0);
  });

  it('large amount with a known answer', () => {
    expect(coinChange([186, 419, 83, 408], 6249)).toBe(20);
    expect(coinChange([1, 7, 10], 100_000)).toBe(10_000);
  });

  it('a large unreachable amount returns -1', () => {
    expect(coinChange([4, 10, 26], 99_999)).toBe(-1);
  });
});

describe('L3 · the coins used, and counting combinations', () => {
  function checkPlan(coins: number[], amount: number) {
    const plan = coinChangePlan(coins, amount);
    const best = bruteAnswer(coins, amount);
    if (best === -1) {
      expect(plan).toBeNull();
      return;
    }
    expect(plan).not.toBeNull();
    expect(plan!.length).toBe(best);
    expect(plan!.reduce((a, b) => a + b, 0)).toBe(amount);
    for (const c of plan!) expect(coins).toContain(c);
    for (let i = 1; i < plan!.length; i++) expect(plan![i - 1]!).toBeGreaterThanOrEqual(plan![i]!);
  }

  it('returns an optimal plan, largest coin first', () => {
    expect(coinChangePlan([1, 2, 5], 11)).toEqual([5, 5, 1]);
    expect(coinChangePlan([1, 3, 4], 6)).toEqual([3, 3]);
    expect(coinChangePlan([2], 3)).toBeNull();
    expect(coinChangePlan([7], 0)).toEqual([]);
  });

  it('returns valid optimal plans on random inputs', () => {
    const r = rng(17);
    for (let i = 0; i < 150; i++) checkPlan(randomCoins(r, 1 + Math.floor(r() * 3), 8), Math.floor(r() * 20));
  });

  it('counts combinations where order does not matter', () => {
    expect(countCombinations([1, 2, 5], 5)).toBe(4);
    expect(countCombinations([2], 3)).toBe(0);
    expect(countCombinations([10], 10)).toBe(1);
    expect(countCombinations([1, 2], 0)).toBe(1);
  });

  it('counts combinations correctly on random inputs, ignoring duplicate coins', () => {
    const r = rng(71);
    for (let i = 0; i < 150; i++) {
      const coins = [...new Set(randomCoins(r, 1 + Math.floor(r() * 4), 10))];
      const amount = Math.floor(r() * 40);
      expect(countCombinations(coins, amount)).toBe(bruteCombos(coins, amount));
    }
    expect(countCombinations([1, 1, 2], 4)).toBe(3);
  });

  it('counts combinations for a large amount quickly', () => {
    const start = performance.now();
    expect(countCombinations([1, 5, 10, 25, 50, 100], 100)).toBe(293);
    expect(countCombinations([3, 7, 11], 50_000)).toBeGreaterThan(0);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
