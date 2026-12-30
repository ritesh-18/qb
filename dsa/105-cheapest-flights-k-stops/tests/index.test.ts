import { describe, it, expect } from 'vitest';
import { findCheapestPrice, findCheapestPriceWithCoupons, type Flight } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomFlights(rand: () => number, n: number, m: number, maxPrice: number): Flight[] {
  const out: Flight[] = [];
  for (let i = 0; i < m; i++) {
    out.push([Math.floor(rand() * n), Math.floor(rand() * n), Math.floor(rand() * (maxPrice + 1))]);
  }
  return out;
}

// Brute force: try every sequence of up to k + 1 flights (exponential, fine for tiny inputs).
function brute(n: number, flights: Flight[], src: number, dst: number, k: number, coupons = 0): number {
  let best = Infinity;
  const go = (city: number, flightsUsed: number, couponsLeft: number, cost: number) => {
    if (city === dst) best = Math.min(best, cost);
    if (flightsUsed === k + 1) return;
    for (const [u, v, p] of flights) {
      if (u !== city) continue;
      go(v, flightsUsed + 1, couponsLeft, cost + p);
      if (couponsLeft > 0) go(v, flightsUsed + 1, couponsLeft - 1, cost + Math.floor(p / 2));
    }
  };
  go(src, 0, coupons, 0);
  return best === Infinity ? -1 : best;
}

const CLASSIC: Flight[] = [[0, 1, 100], [1, 2, 100], [2, 0, 100], [1, 3, 600], [2, 3, 200]];

describe('L1 · cheapest price with at most k stops', () => {
  it('solves the classic example', () => {
    expect(findCheapestPrice(4, CLASSIC, 0, 3, 1)).toBe(700); // 0 -> 1 -> 3
    expect(findCheapestPrice(4, CLASSIC, 0, 3, 2)).toBe(400); // 0 -> 1 -> 2 -> 3
  });

  it('k = 0 allows only a direct flight', () => {
    const flights: Flight[] = [[0, 1, 100], [1, 2, 100], [0, 2, 500]];
    expect(findCheapestPrice(3, flights, 0, 2, 0)).toBe(500);
    expect(findCheapestPrice(3, flights, 0, 2, 1)).toBe(200);
    expect(findCheapestPrice(3, [[0, 1, 100], [1, 2, 100]], 0, 2, 0)).toBe(-1);
  });

  it('returns 0 when src is dst and -1 when dst is unreachable', () => {
    expect(findCheapestPrice(3, [[0, 1, 5]], 1, 1, 0)).toBe(0);
    expect(findCheapestPrice(3, [[0, 1, 5]], 1, 0, 5)).toBe(-1);
  });

  it('does not chain two flights inside one round (the in-place Bellman-Ford bug)', () => {
    // Edges listed so that an in-place update would reach 3 using 3 flights while k = 0.
    expect(findCheapestPrice(4, [[0, 1, 1], [1, 2, 1], [2, 3, 1], [0, 3, 100]], 0, 3, 0)).toBe(100);
  });

  it('throws RangeError for bad cities, a negative k or a negative price', () => {
    expect(() => findCheapestPrice(3, [[0, 3, 1]], 0, 1, 1)).toThrow(RangeError);
    expect(() => findCheapestPrice(3, [], 0, 3, 1)).toThrow(RangeError);
    expect(() => findCheapestPrice(3, [], 0, 1, -1)).toThrow(RangeError);
    expect(() => findCheapestPrice(3, [[0, 1, -5]], 0, 1, 1)).toThrow(RangeError);
  });

  it('matches brute force on 300 random networks', () => {
    const rand = mulberry32(105);
    for (let t = 0; t < 300; t++) {
      const n = 2 + Math.floor(rand() * 6);
      const flights = randomFlights(rand, n, Math.floor(rand() * 14), 50);
      const src = Math.floor(rand() * n), dst = Math.floor(rand() * n), k = Math.floor(rand() * 4);
      expect(findCheapestPrice(n, flights, src, dst, k)).toBe(brute(n, flights, src, dst, k));
    }
  });
});

describe('L2 · O(k · m), not exponential', () => {
  it('2,000 cities, 40,000 flights, k = 60 finishes quickly', () => {
    const rand = mulberry32(77);
    const n = 2000;
    const flights = randomFlights(rand, n, 40_000, 10_000);
    const start = performance.now();
    const got = findCheapestPrice(n, flights, 0, n - 1, 60);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toBe(2_294);
  });

  it('a dense complete graph of 120 cities (where enumerating paths explodes) finishes quickly', () => {
    // Flights to the next city cost 1; every other flight costs 1000.
    const n = 120;
    const flights: Flight[] = [];
    for (let u = 0; u < n; u++) for (let v = 0; v < n; v++) if (u !== v) flights.push([u, v, v === u + 1 ? 1 : 1000]);
    const start = performance.now();
    expect(findCheapestPrice(n, flights, 0, n - 1, 10)).toBe(1000);
    expect(findCheapestPrice(n, flights, 0, n - 1, n - 2)).toBe(n - 1);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a long chain needs exactly n - 1 flights', () => {
    const n = 1500;
    const flights: Flight[] = [];
    for (let i = n - 2; i >= 0; i--) flights.push([i, i + 1, 2]);
    expect(findCheapestPrice(n, flights, 0, n - 1, n - 2)).toBe(2 * (n - 1));
    expect(findCheapestPrice(n, flights, 0, n - 1, n - 3)).toBe(-1);
  });

  it('a very large k behaves like unlimited stops', () => {
    expect(findCheapestPrice(4, CLASSIC, 0, 3, 1_000_000)).toBe(400);
  });
});

describe('L3 · coupons for half-price flights', () => {
  it('uses the coupon on the most expensive flight of the best route', () => {
    // k = 1: 0 -> 1 -> 3 costs 100 + 600, or 100 + 300 = 400 with the coupon on the 600 flight.
    // k = 2: 0 -> 1 -> 2 -> 3 costs 100 + 100 + 200, or 300 with the coupon on the 200 flight.
    expect(findCheapestPriceWithCoupons(4, CLASSIC, 0, 3, 1, 1)).toBe(400);
    expect(findCheapestPriceWithCoupons(4, CLASSIC, 0, 3, 2, 1)).toBe(300);
  });

  it('a coupon can make a route that was worse become the best one', () => {
    const flights: Flight[] = [[0, 2, 300], [0, 1, 100], [1, 2, 100]];
    expect(findCheapestPriceWithCoupons(3, flights, 0, 2, 1, 0)).toBe(200);
    expect(findCheapestPriceWithCoupons(3, flights, 0, 2, 1, 1)).toBe(150);
    expect(findCheapestPriceWithCoupons(3, flights, 0, 2, 1, 2)).toBe(100);
  });

  it('rounds half prices down and handles zero coupons, src = dst and no route', () => {
    expect(findCheapestPriceWithCoupons(2, [[0, 1, 7]], 0, 1, 0, 1)).toBe(3);
    expect(findCheapestPriceWithCoupons(2, [[0, 1, 7]], 0, 1, 0, 0)).toBe(7);
    expect(findCheapestPriceWithCoupons(2, [[0, 1, 7]], 1, 1, 0, 3)).toBe(0);
    expect(findCheapestPriceWithCoupons(2, [[0, 1, 7]], 1, 0, 3, 3)).toBe(-1);
  });

  it('throws RangeError for a negative coupon count', () => {
    expect(() => findCheapestPriceWithCoupons(2, [[0, 1, 7]], 0, 1, 0, -1)).toThrow(RangeError);
  });

  it('matches brute force on 300 random networks', () => {
    const rand = mulberry32(1050);
    for (let t = 0; t < 300; t++) {
      const n = 2 + Math.floor(rand() * 5);
      const flights = randomFlights(rand, n, Math.floor(rand() * 10), 60);
      const src = Math.floor(rand() * n), dst = Math.floor(rand() * n);
      const k = Math.floor(rand() * 3), coupons = Math.floor(rand() * 3);
      expect(findCheapestPriceWithCoupons(n, flights, src, dst, k, coupons)).toBe(brute(n, flights, src, dst, k, coupons));
    }
  });
});
