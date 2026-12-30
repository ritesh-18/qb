import { describe, it, expect } from 'vitest';
import { climbStairs, climbStairsMod, climbStairsWithSteps, listClimbs } from '../src/index';

// Seeded random number generator (mulberry32), so every run is the same.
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

// Brute-force references, written the slow and obvious way.
function bruteModWays(n: number, mod: number): number {
  let a = 1;
  let b = 1;
  for (let i = 2; i <= n; i++) {
    const c = (a + b) % mod;
    a = b;
    b = c;
  }
  return b % mod;
}

function bruteCount(n: number, steps: number[]): number {
  if (n === 0) return 1;
  let total = 0;
  for (const s of new Set(steps)) if (s <= n) total += bruteCount(n - s, steps);
  return total;
}

describe('L1 · count the ways with 1 or 2 steps', () => {
  it('handles the smallest staircases', () => {
    expect(climbStairs(0)).toBe(1);
    expect(climbStairs(1)).toBe(1);
    expect(climbStairs(2)).toBe(2);
    expect(climbStairs(3)).toBe(3);
  });

  it('matches known values', () => {
    expect(climbStairs(5)).toBe(8);
    expect(climbStairs(10)).toBe(89);
    expect(climbStairs(45)).toBe(1836311903);
  });

  it('handles n = 70 without recursion blowing up', () => {
    expect(climbStairs(70)).toBe(308061521170129);
  });

  it('rejects negative or fractional n', () => {
    expect(() => climbStairs(-1)).toThrow(RangeError);
    expect(() => climbStairs(2.5)).toThrow(RangeError);
  });
});

describe('L2 · huge n, answer modulo a prime', () => {
  it('matches the O(n) loop on random n', () => {
    const r = rng(111);
    for (let i = 0; i < 200; i++) {
      const n = Math.floor(r() * 5000);
      expect(climbStairsMod(n)).toBe(bruteModWays(n, 1_000_000_007));
    }
  });

  it('uses the given modulus', () => {
    expect(climbStairsMod(10, 7)).toBe(89 % 7);
    expect(climbStairsMod(0, 13)).toBe(1);
    expect(climbStairsMod(5, 1)).toBe(0);
  });

  it('matches the loop at n = 1,000,000', () => {
    expect(climbStairsMod(1_000_000)).toBe(bruteModWays(1_000_000, 1_000_000_007));
  });

  it('obeys the recurrence at n = 10^15', () => {
    const p = 1_000_000_007;
    const n = 1e15;
    const expected = (climbStairsMod(n - 1) + climbStairsMod(n - 2)) % p;
    expect(climbStairsMod(n)).toBe(expected);
  });

  it('is O(log n): 3,000 calls with n near 10^15 finish quickly', () => {
    const start = performance.now();
    let acc = 0;
    for (let i = 0; i < 3000; i++) acc = (acc + climbStairsMod(1e15 - i)) % 1_000_000_007;
    expect(performance.now() - start).toBeLessThan(1500);
    expect(Number.isInteger(acc)).toBe(true);
  });

  it('rejects negative n', () => {
    expect(() => climbStairsMod(-5)).toThrow(RangeError);
  });
});

describe('L3 · any set of step sizes, and listing every climb', () => {
  it('with steps [1, 2] it matches L1', () => {
    for (let n = 0; n <= 30; n++) expect(climbStairsWithSteps(n, [1, 2])).toBe(climbStairs(n));
  });

  it('matches a brute-force count on random step sets', () => {
    const r = rng(7);
    for (let i = 0; i < 60; i++) {
      const steps = Array.from({ length: 1 + Math.floor(r() * 3) }, () => 1 + Math.floor(r() * 5));
      const n = Math.floor(r() * 18);
      expect(climbStairsWithSteps(n, steps)).toBe(bruteCount(n, steps));
    }
  });

  it('handles empty and unreachable cases, and ignores duplicate steps', () => {
    expect(climbStairsWithSteps(0, [])).toBe(1);
    expect(climbStairsWithSteps(3, [])).toBe(0);
    expect(climbStairsWithSteps(5, [2, 4])).toBe(0);
    expect(climbStairsWithSteps(4, [2, 2, 1, 1])).toBe(5);
  });

  it('lists every climb in lexicographic order', () => {
    expect(listClimbs(4, [2, 1])).toEqual([
      [1, 1, 1, 1],
      [1, 1, 2],
      [1, 2, 1],
      [2, 1, 1],
      [2, 2],
    ]);
    expect(listClimbs(0, [1, 2])).toEqual([[]]);
    expect(listClimbs(3, [2])).toEqual([]);
  });

  it('the list has one entry per counted way, and each sums to n', () => {
    const list = listClimbs(10, [1, 3, 5]);
    expect(list.length).toBe(climbStairsWithSteps(10, [1, 3, 5]));
    for (const climb of list) expect(climb.reduce((a, b) => a + b, 0)).toBe(10);
  });

  it('rejects step sizes that are not positive integers', () => {
    expect(() => climbStairsWithSteps(5, [0, 1])).toThrow(RangeError);
    expect(() => listClimbs(5, [1.5])).toThrow(RangeError);
  });
});
