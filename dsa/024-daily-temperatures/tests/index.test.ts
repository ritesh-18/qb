import { describe, it, expect } from 'vitest';
import { dailyTemperatures, StockSpanner } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute force: for every day, scan forward. O(n²).
function bruteDaily(temps: number[]): number[] {
  return temps.map((t, i) => {
    for (let j = i + 1; j < temps.length; j++) if (temps[j]! > t) return j - i;
    return 0;
  });
}

// Brute force span: walk backwards while prices are <= today.
function bruteSpans(prices: number[]): number[] {
  return prices.map((p, i) => {
    let s = 0;
    for (let j = i; j >= 0 && prices[j]! <= p; j--) s++;
    return s;
  });
}

describe('L1 · days until a warmer day', () => {
  it('solves the standard example', () => {
    expect(dailyTemperatures([73, 74, 75, 71, 69, 72, 76, 73])).toEqual([1, 1, 4, 2, 1, 1, 0, 0]);
  });

  it('handles increasing and decreasing runs', () => {
    expect(dailyTemperatures([30, 40, 50, 60])).toEqual([1, 1, 1, 0]);
    expect(dailyTemperatures([60, 50, 40, 30])).toEqual([0, 0, 0, 0]);
  });

  it('needs strictly warmer: equal temperatures do not count', () => {
    expect(dailyTemperatures([70, 70, 70])).toEqual([0, 0, 0]);
    expect(dailyTemperatures([70, 70, 71])).toEqual([2, 1, 0]);
  });

  it('handles empty input, one day and negative temperatures', () => {
    expect(dailyTemperatures([])).toEqual([]);
    expect(dailyTemperatures([5])).toEqual([0]);
    expect(dailyTemperatures([-10, -20, -5, -30])).toEqual([2, 1, 0, 0]);
  });
});

describe('L2 · O(n) with a monotonic stack', () => {
  it('matches a brute-force reference on 300 random arrays', () => {
    const rnd = mulberry32(24);
    for (let t = 0; t < 300; t++) {
      const n = Math.floor(rnd() * 40);
      const temps = Array.from({ length: n }, () => Math.floor(rnd() * 15) - 5);
      expect(dailyTemperatures(temps)).toEqual(bruteDaily(temps));
    }
  });

  it('200,000 strictly decreasing days (worst case for scanning) run quickly', () => {
    const n = 200_000;
    const temps = Array.from({ length: n }, (_, i) => n - i);
    const start = performance.now();
    const out = dailyTemperatures(temps);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out.every((x) => x === 0)).toBe(true);
  });

  it('200,000 equal days then one warmer day run quickly', () => {
    const n = 200_000;
    const temps = new Array<number>(n).fill(50);
    temps.push(51);
    const start = performance.now();
    const out = dailyTemperatures(temps);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out[0]).toBe(n);
    expect(out[n - 1]).toBe(1);
    expect(out[n]).toBe(0);
  });

  it('handles very large values', () => {
    expect(dailyTemperatures([1e15, -1e15, 1e15 + 2])).toEqual([2, 1, 0]);
  });
});

describe('L3 · StockSpanner (online)', () => {
  it('solves the standard example', () => {
    const s = new StockSpanner();
    const out = [100, 80, 60, 70, 60, 75, 85].map((p) => s.next(p));
    expect(out).toEqual([1, 1, 1, 2, 1, 4, 6]);
  });

  it('counts equal prices in the span', () => {
    const s = new StockSpanner();
    expect([5, 5, 5, 5].map((p) => s.next(p))).toEqual([1, 2, 3, 4]);
  });

  it('separate instances do not share state', () => {
    const a = new StockSpanner();
    const b = new StockSpanner();
    a.next(10);
    a.next(20);
    expect(b.next(15)).toBe(1);
  });

  it('matches a brute-force reference on random streams', () => {
    const rnd = mulberry32(2403);
    for (let t = 0; t < 100; t++) {
      const n = 1 + Math.floor(rnd() * 50);
      const prices = Array.from({ length: n }, () => Math.floor(rnd() * 20));
      const s = new StockSpanner();
      expect(prices.map((p) => s.next(p))).toEqual(bruteSpans(prices));
    }
  });

  it('200,000 rising prices run quickly (amortised O(1))', () => {
    const s = new StockSpanner();
    const start = performance.now();
    let last = 0;
    for (let i = 0; i < 200_000; i++) last = s.next(i);
    expect(last).toBe(200_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
