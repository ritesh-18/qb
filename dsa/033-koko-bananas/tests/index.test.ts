import { describe, it, expect } from 'vitest';
import { minEatingSpeed, minSpeedOnTime } from '../src/index';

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

const hoursAt = (piles: number[], k: number) => piles.reduce((s, p) => s + Math.ceil(p / k), 0);

/** Brute force: try every speed from 1 upwards. Only usable for small piles. */
function bruteSpeed(piles: number[], h: number): number {
  for (let k = 1; ; k++) if (hoursAt(piles, k) <= h) return k;
}

/** Exact check for L3, in integer hundredths of an hour (independent of the solution's code). */
function arrivesInTime(dist: number[], hour: number, s: number): boolean {
  const budget = BigInt(Math.round(hour * 100));
  let whole = 0n;
  for (let i = 0; i < dist.length - 1; i++) whole += BigInt(Math.ceil(dist[i]! / s));
  const last = BigInt(dist[dist.length - 1]!);
  // whole + last / s <= budget / 100   <=>   100 * whole * s + 100 * last <= budget * s
  const S = BigInt(s);
  return 100n * whole * S + 100n * last <= budget * S;
}
function bruteOnTime(dist: number[], hour: number, maxSpeed: number): number {
  for (let s = 1; s <= maxSpeed; s++) if (arrivesInTime(dist, hour, s)) return s;
  return -1;
}

describe('L1 · minEatingSpeed', () => {
  it('solves the classic examples', () => {
    expect(minEatingSpeed([3, 6, 7, 11], 8)).toBe(4);
    expect(minEatingSpeed([30, 11, 23, 4, 20], 5)).toBe(30);
    expect(minEatingSpeed([30, 11, 23, 4, 20], 6)).toBe(23);
  });

  it('handles a single pile and all-equal piles', () => {
    expect(minEatingSpeed([1], 1)).toBe(1);
    expect(minEatingSpeed([10], 3)).toBe(4);
    expect(minEatingSpeed([5, 5, 5, 5], 4)).toBe(5);
    expect(minEatingSpeed([5, 5, 5, 5], 8)).toBe(3);
  });

  it('returns 1 when there is plenty of time', () => {
    expect(minEatingSpeed([3, 6, 7, 11], 1_000_000)).toBe(1);
    expect(minEatingSpeed([3, 6, 7, 11], 27)).toBe(1);
    expect(minEatingSpeed([3, 6, 7, 11], 26)).toBe(2);
  });

  it('rejects impossible input', () => {
    expect(() => minEatingSpeed([], 5)).toThrow(RangeError);
    expect(() => minEatingSpeed([1, 2, 3], 2)).toThrow(RangeError);
  });

  it('matches brute force on 300 random small cases', () => {
    const r = rng(33);
    for (let round = 0; round < 300; round++) {
      const piles = Array.from({ length: randInt(r, 1, 8) }, () => randInt(r, 1, 60));
      const h = randInt(r, piles.length, piles.length * 4 + 10);
      expect(minEatingSpeed(piles, h)).toBe(bruteSpeed(piles, h));
    }
  });
});

describe('L2 · large inputs', () => {
  it('handles huge piles', () => {
    expect(minEatingSpeed([1_000_000_000], 2)).toBe(500_000_000);
    expect(minEatingSpeed([1_000_000_000, 1_000_000_000], 2)).toBe(1_000_000_000);
    expect(minEatingSpeed([1_000_000_000], 1_000_000_000)).toBe(1);
  });

  it('finds the exact boundary on 100,000 random piles quickly', () => {
    const r = rng(330);
    const piles = Array.from({ length: 100_000 }, () => randInt(r, 1, 1_000_000_000));
    const h = 100_000 + 54_321;
    const start = performance.now();
    const k = minEatingSpeed(piles, h);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(hoursAt(piles, k)).toBeLessThanOrEqual(h);
    expect(hoursAt(piles, k - 1)).toBeGreaterThan(h);
  });

  it('copes with a total of 10^14 hours at speed 1', () => {
    const piles = new Array<number>(100_000).fill(1_000_000_000);
    const h = 100_000 * 1_000_000; // exactly enough at speed 1000
    const start = performance.now();
    expect(minEatingSpeed(piles, h)).toBe(1000);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('works when h equals the number of piles (answer is the max pile)', () => {
    const r = rng(331);
    const piles = Array.from({ length: 50_000 }, () => randInt(r, 1, 1_000_000_000));
    const max = piles.reduce((a, b) => Math.max(a, b), 0);
    expect(minEatingSpeed(piles, piles.length)).toBe(max);
  });
});

describe('L3 · minSpeedOnTime', () => {
  it('solves the classic examples', () => {
    expect(minSpeedOnTime([1, 3, 2], 6)).toBe(1);
    expect(minSpeedOnTime([1, 3, 2], 2.7)).toBe(3);
    expect(minSpeedOnTime([1, 3, 2], 1.9)).toBe(-1);
  });

  it('is exact at the floating-point boundary', () => {
    expect(minSpeedOnTime([1, 1, 100_000], 2.01)).toBe(10_000_000);
    expect(minSpeedOnTime([1, 1, 100_000], 2)).toBe(-1);
    expect(minSpeedOnTime([5, 3, 4, 6, 2, 2, 7], 10.92)).toBe(4);
  });

  it('handles a single train (no waiting at all)', () => {
    expect(minSpeedOnTime([100], 0.5)).toBe(200);
    expect(minSpeedOnTime([100], 3)).toBe(34);
    expect(minSpeedOnTime([7], 0.01)).toBe(700);
  });

  it('matches brute force on 200 random small cases', () => {
    const r = rng(3300);
    for (let round = 0; round < 200; round++) {
      const dist = Array.from({ length: randInt(r, 1, 5) }, () => randInt(r, 1, 30));
      const hour = randInt(r, 1, 1500) / 100;
      // With these sizes no answer is above 3000, so brute force up to 3000 is a full check.
      expect(minSpeedOnTime(dist, hour)).toBe(bruteOnTime(dist, hour, 3000));
    }
  });

  it('finds the exact boundary on 100,000 trains quickly', () => {
    const r = rng(3301);
    const dist = Array.from({ length: 100_000 }, () => randInt(r, 1, 100_000));
    const hour = 150_000.37;
    const start = performance.now();
    const s = minSpeedOnTime(dist, hour);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(arrivesInTime(dist, hour, s)).toBe(true);
    expect(arrivesInTime(dist, hour, s - 1)).toBe(false);
  });
});
