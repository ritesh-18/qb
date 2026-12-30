import { describe, it, expect } from 'vitest';
import { shipWithinDays, shipSchedule } from '../src/index';

// Seeded random number generator (mulberry32), so every run sees the same inputs.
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
const randInt = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

/** Greedy day count, written independently of the solution. */
function daysAt(weights: number[], cap: number): number {
  let d = 0;
  let i = 0;
  while (i < weights.length) {
    if (weights[i]! > cap) return Infinity;
    let load = 0;
    while (i < weights.length && load + weights[i]! <= cap) load += weights[i++]!;
    d++;
  }
  return d;
}
/** Brute force: try every capacity from 1 upwards. */
function bruteCapacity(weights: number[], days: number): number {
  for (let cap = 1; ; cap++) if (daysAt(weights, cap) <= days) return cap;
}

describe('L1 · shipWithinDays', () => {
  it('solves the classic examples', () => {
    expect(shipWithinDays([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5)).toBe(15);
    expect(shipWithinDays([3, 2, 2, 4, 1, 4], 3)).toBe(6);
    expect(shipWithinDays([1, 2, 3, 1, 1], 4)).toBe(3);
  });

  it('returns the total for one day and the heaviest package for many days', () => {
    expect(shipWithinDays([4, 8, 1, 3], 1)).toBe(16);
    expect(shipWithinDays([4, 8, 1, 3], 4)).toBe(8);
    expect(shipWithinDays([4, 8, 1, 3], 100)).toBe(8);
  });

  it('handles a single package and all-equal weights', () => {
    expect(shipWithinDays([7], 1)).toBe(7);
    expect(shipWithinDays([7], 3)).toBe(7);
    expect(shipWithinDays([5, 5, 5, 5, 5, 5], 4)).toBe(10);
    expect(shipWithinDays([5, 5, 5, 5, 5, 5], 2)).toBe(15);
  });

  it('rejects invalid input', () => {
    expect(() => shipWithinDays([], 3)).toThrow(RangeError);
    expect(() => shipWithinDays([1, 2], 0)).toThrow(RangeError);
    expect(() => shipWithinDays([1, 2], -1)).toThrow(RangeError);
  });

  it('matches brute force on 300 random small cases', () => {
    const r = rng(39);
    for (let round = 0; round < 300; round++) {
      const weights = Array.from({ length: randInt(r, 1, 9) }, () => randInt(r, 1, 20));
      const days = randInt(r, 1, weights.length + 2);
      expect(shipWithinDays(weights, days)).toBe(bruteCapacity(weights, days));
    }
  });
});

describe('L2 · O(n log(sum))', () => {
  it('handles days = 1 on 50,000 packages (answer is the total) quickly', () => {
    const r = rng(390);
    const weights = Array.from({ length: 50_000 }, () => randInt(r, 1, 500));
    const total = weights.reduce((a, b) => a + b, 0);
    const start = performance.now();
    expect(shipWithinDays(weights, 1)).toBe(total);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('finds the exact boundary for several deadlines on 50,000 packages', () => {
    const r = rng(391);
    const weights = Array.from({ length: 50_000 }, () => randInt(r, 1, 1_000_000));
    const start = performance.now();
    for (const days of [2, 7, 100, 5_000, 49_999]) {
      const cap = shipWithinDays(weights, days);
      expect(daysAt(weights, cap)).toBeLessThanOrEqual(days);
      expect(daysAt(weights, cap - 1)).toBeGreaterThan(days);
    }
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('handles large weights without losing precision', () => {
    const weights = new Array<number>(100_000).fill(1_000_000);
    expect(shipWithinDays(weights, 1)).toBe(100_000_000_000);
    expect(shipWithinDays(weights, 3)).toBe(33_334_000_000);
  });

  it('one huge package dominates', () => {
    const weights = [...new Array<number>(10_000).fill(1), 1_000_000, ...new Array<number>(10_000).fill(1)];
    expect(shipWithinDays(weights, 3)).toBe(1_000_000);
    expect(shipWithinDays(weights, 2)).toBe(1_010_000);
  });
});

describe('L3 · shipSchedule', () => {
  it('returns the greedy plan for the examples', () => {
    expect(shipSchedule([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5)).toEqual([[1, 2, 3, 4, 5], [6, 7], [8], [9], [10]]);
    expect(shipSchedule([3, 2, 2, 4, 1, 4], 3)).toEqual([[3, 2], [2, 4], [1, 4]]);
  });

  it('may use fewer days than allowed', () => {
    expect(shipSchedule([1, 2, 3], 10)).toEqual([[1, 2], [3]]);
    expect(shipSchedule([9], 5)).toEqual([[9]]);
  });

  it('rejects invalid input', () => {
    expect(() => shipSchedule([], 1)).toThrow(RangeError);
    expect(() => shipSchedule([1], 0)).toThrow(RangeError);
  });

  it('produces valid plans on random cases', () => {
    const r = rng(3900);
    for (let round = 0; round < 300; round++) {
      const weights = Array.from({ length: randInt(r, 1, 12) }, () => randInt(r, 1, 30));
      const days = randInt(r, 1, weights.length + 1);
      const plan = shipSchedule(weights, days);
      const cap = bruteCapacity(weights, days);
      expect(plan.flat()).toEqual(weights); // same packages, same order
      expect(plan.length).toBeLessThanOrEqual(days);
      expect(plan.every((day) => day.length > 0)).toBe(true);
      expect(Math.max(...plan.map((day) => day.reduce((a, b) => a + b, 0)))).toBe(cap);
    }
  });

  it('plans 100,000 packages quickly', () => {
    const r = rng(3901);
    const weights = Array.from({ length: 100_000 }, () => randInt(r, 1, 1000));
    const start = performance.now();
    const plan = shipSchedule(weights, 365);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(plan.length).toBeLessThanOrEqual(365);
    expect(plan.reduce((n, day) => n + day.length, 0)).toBe(100_000);
  });
});
