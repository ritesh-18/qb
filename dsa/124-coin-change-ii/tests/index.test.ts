import { describe, it, expect } from 'vitest';
import { change, changeMod, changeBounded, countOrdered, MOD } from '../src/index';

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

function distinctCoins(rand: () => number, k: number, max: number): number[] {
  const set = new Set<number>();
  while (set.size < k) set.add(1 + Math.floor(rand() * max));
  return [...set];
}

// Brute force: choose how many of each coin (with an optional limit), in order.
function bruteCombos(amount: number, coins: number[], limits?: number[]): number {
  const go = (i: number, left: number): number => {
    if (left === 0) return 1;
    if (i === coins.length) return 0;
    let total = 0;
    const max = limits ? limits[i]! : Infinity;
    for (let used = 0; used <= max && used * coins[i]! <= left; used++) total += go(i + 1, left - used * coins[i]!);
    return total;
  };
  return go(0, amount);
}

// Brute force: every ordered sequence of coins.
function bruteOrdered(amount: number, coins: number[]): number {
  if (amount === 0) return 1;
  let total = 0;
  for (const c of coins) if (c <= amount) total += bruteOrdered(amount - c, coins);
  return total;
}

describe('L1 · count combinations', () => {
  it('solves the classic examples', () => {
    expect(change(5, [1, 2, 5])).toBe(4);
    expect(change(3, [2])).toBe(0);
    expect(change(10, [10])).toBe(1);
  });

  it('amount 0 has exactly one way (take nothing), even with no coins', () => {
    expect(change(0, [1, 2])).toBe(1);
    expect(change(0, [])).toBe(1);
    expect(change(7, [])).toBe(0);
  });

  it('order of the coin list does not matter, and duplicates count once', () => {
    expect(change(12, [5, 2, 1])).toBe(change(12, [1, 2, 5]));
    expect(change(5, [1, 2, 2, 5, 5])).toBe(4);
  });

  it('matches brute force on random inputs', () => {
    const rand = rng(124);
    for (let i = 0; i < 120; i++) {
      const coins = distinctCoins(rand, 1 + Math.floor(rand() * 4), 12);
      const amount = Math.floor(rand() * 40);
      expect(change(amount, coins)).toBe(bruteCombos(amount, coins));
    }
  });

  it('rejects bad input', () => {
    expect(() => change(-1, [1])).toThrow(RangeError);
    expect(() => change(5, [0, 1])).toThrow(RangeError);
    expect(() => change(5, [-2])).toThrow(RangeError);
    expect(() => change(2.5, [1])).toThrow(RangeError);
  });
});

describe('L2 · modulo, big amounts', () => {
  it('agrees with change() when the answer is small', () => {
    const rand = rng(2);
    for (let i = 0; i < 60; i++) {
      const coins = distinctCoins(rand, 1 + Math.floor(rand() * 5), 30);
      const amount = Math.floor(rand() * 300);
      expect(changeMod(amount, coins)).toBe(change(amount, coins) % MOD);
    }
  });

  it('with coins [1, 2] there are floor(n/2) + 1 ways', () => {
    expect(changeMod(100_000, [1, 2])).toBe(50_001);
    expect(changeMod(99_999, [2, 1])).toBe(50_000);
  });

  it('reduces modulo 1e9+7 correctly (coins 1..k is the partition count)', () => {
    // Partitions of 200 into parts of size at most 200 = p(200) = 3972999029388.
    expect(changeMod(200, Array.from({ length: 200 }, (_, i) => i + 1))).toBe(3972999029388 % MOD);
  });

  it('amount 100,000 with 100 coin types in well under 1.5 s', () => {
    const coins = distinctCoins(rng(11), 100, 5000);
    const start = performance.now();
    const ans = changeMod(100_000, coins);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(ans).toBeGreaterThanOrEqual(0);
    expect(ans).toBeLessThan(MOD);
    expect(changeMod(100_000, [...coins].reverse())).toBe(ans);
  });
});

describe('L3 · limited coins, and ordered sequences', () => {
  it('changeBounded respects the limits', () => {
    expect(changeBounded(5, [1, 2, 5], [5, 2, 1])).toBe(4);
    expect(changeBounded(5, [1, 2, 5], [1, 2, 1])).toBe(2); // 1+2+2, 5
    expect(changeBounded(4, [2], [1])).toBe(0);
    expect(changeBounded(0, [3], [0])).toBe(1);
  });

  it('changeBounded matches brute force on random inputs', () => {
    const rand = rng(77);
    for (let i = 0; i < 120; i++) {
      const coins = distinctCoins(rand, 1 + Math.floor(rand() * 4), 10);
      const counts = coins.map(() => Math.floor(rand() * 5));
      const amount = Math.floor(rand() * 35);
      expect(changeBounded(amount, coins, counts)).toBe(bruteCombos(amount, coins, counts));
    }
  });

  it('changeBounded rejects mismatched or invalid input', () => {
    expect(() => changeBounded(5, [1, 2], [1])).toThrow(RangeError);
    expect(() => changeBounded(5, [1, 1], [1, 1])).toThrow(RangeError);
    expect(() => changeBounded(5, [1, 2], [1, -1])).toThrow(RangeError);
  });

  it('countOrdered counts every order separately', () => {
    expect(countOrdered(4, [1, 2, 3])).toBe(7);
    expect(countOrdered(3, [9])).toBe(0);
    expect(countOrdered(0, [1])).toBe(1);
    const rand = rng(5);
    for (let i = 0; i < 60; i++) {
      const coins = distinctCoins(rand, 1 + Math.floor(rand() * 3), 6);
      const amount = Math.floor(rand() * 18);
      expect(countOrdered(amount, coins)).toBe(bruteOrdered(amount, coins));
    }
  });

  it('countOrdered with coins [1, 2] gives Fibonacci numbers mod p', () => {
    let a = 1;
    let b = 1; // ways(0), ways(1)
    for (let n = 2; n <= 1000; n++) [a, b] = [b, (a + b) % MOD];
    expect(countOrdered(1000, [1, 2])).toBe(b);
  });

  it('changeBounded handles amount 50,000 with 50 coin types quickly', () => {
    const rand = rng(9);
    const coins = distinctCoins(rand, 50, 2000);
    const counts = coins.map(() => Math.floor(rand() * 100));
    const start = performance.now();
    const ans = changeBounded(50_000, coins, counts);
    expect(performance.now() - start).toBeLessThan(1500);
    // Huge limits behave exactly like unlimited coins.
    expect(changeBounded(3000, coins.slice(0, 10), new Array(10).fill(10_000))).toBe(changeMod(3000, coins.slice(0, 10)));
    expect(ans).toBeLessThan(MOD);
  });
});
