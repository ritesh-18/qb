import { describe, it, expect } from 'vitest';
import { lastStoneWeight, lastStoneWeightII } from '../src/index';

// Seeded random number generator (mulberry32), so every run is the same.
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
const randInt = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

// Brute-force reference for L1: sort the pile every turn.
function bruteSimulate(stones: number[]): number {
  const pile = [...stones];
  while (pile.length > 1) {
    pile.sort((a, b) => b - a);
    const y = pile.shift()!;
    const x = pile.shift()!;
    if (y !== x) pile.push(y - x);
  }
  return pile[0] ?? 0;
}

// Brute-force reference for L3: try every +/- sign for every stone.
function bruteChoose(stones: number[]): number {
  let best = Infinity;
  const n = stones.length;
  for (let mask = 0; mask < 1 << n; mask++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += mask & (1 << i) ? stones[i]! : -stones[i]!;
    best = Math.min(best, Math.abs(sum));
  }
  return n === 0 ? 0 : best;
}

describe('L1 · simulate the smashing', () => {
  it('matches the worked example', () => {
    expect(lastStoneWeight([2, 7, 4, 1, 8, 1])).toBe(1);
  });

  it('handles empty and single-stone piles', () => {
    expect(lastStoneWeight([])).toBe(0);
    expect(lastStoneWeight([9])).toBe(9);
  });

  it('equal stones destroy each other', () => {
    expect(lastStoneWeight([5, 5])).toBe(0);
    expect(lastStoneWeight([3, 3, 3, 3])).toBe(0);
    expect(lastStoneWeight([3, 3, 3])).toBe(3);
  });

  it('a difference goes back on the pile and is smashed again', () => {
    // 10,4 → 6; 6,3 → 3; 3,1 → 2
    expect(lastStoneWeight([10, 4, 3, 1])).toBe(2);
  });

  it('rejects weights that are not positive integers', () => {
    expect(() => lastStoneWeight([3, 0])).toThrow(RangeError);
    expect(() => lastStoneWeight([3, -1])).toThrow(RangeError);
    expect(() => lastStoneWeight([2.5])).toThrow(RangeError);
  });

  it('does not change the caller\'s array', () => {
    const stones = [2, 7, 4, 1, 8, 1];
    lastStoneWeight(stones);
    expect(stones).toEqual([2, 7, 4, 1, 8, 1]);
  });
});

describe('L2 · O(n log n) on big piles', () => {
  it('matches the sort-every-turn reference on random piles', () => {
    const r = rng(72);
    for (let trial = 0; trial < 200; trial++) {
      const stones = Array.from({ length: randInt(r, 0, 25) }, () => randInt(r, 1, 50));
      expect(lastStoneWeight(stones)).toBe(bruteSimulate(stones));
    }
  });

  it('handles weights up to 1e9', () => {
    expect(lastStoneWeight([1e9, 1, 1e9 - 2])).toBe(1);
    expect(lastStoneWeight([1e9, 1e9, 1e9])).toBe(1e9);
  });

  it('200,000 random stones finish well under 1.5 s', () => {
    const r = rng(720);
    const stones = Array.from({ length: 200_000 }, () => randInt(r, 1, 1e9));
    const start = performance.now();
    const result = lastStoneWeight(stones);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(result).toBeGreaterThanOrEqual(0);
    expect(result).toBeLessThanOrEqual(1e9);
  });

  it('200,000 stones with a known answer finish well under 1.5 s', () => {
    // 100,000 pairs of equal stones all cancel, plus one stone of 7.
    const stones: number[] = [7];
    for (let i = 1; i <= 100_000; i++) stones.push(i * 1000, i * 1000);
    const start = performance.now();
    expect(lastStoneWeight(stones)).toBe(7);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · Last Stone Weight II (you choose the pairs)', () => {
  it('matches the worked examples', () => {
    expect(lastStoneWeightII([2, 7, 4, 1, 8, 1])).toBe(1);
    expect(lastStoneWeightII([31, 26, 33, 21, 40])).toBe(5);
  });

  it('handles empty, single and paired piles', () => {
    expect(lastStoneWeightII([])).toBe(0);
    expect(lastStoneWeightII([42])).toBe(42);
    expect(lastStoneWeightII([6, 6])).toBe(0);
    expect(lastStoneWeightII([1, 2])).toBe(1);
  });

  it('can beat the greedy L1 strategy', () => {
    // Greedy smashes 3,3 then 2,2 and is left with 2.
    // Choosing well ({3,3} against {2,2,2}) leaves nothing.
    const tricky = [3, 3, 2, 2, 2];
    expect(lastStoneWeight(tricky)).toBe(2);
    expect(lastStoneWeightII(tricky)).toBe(0); // {3,3} vs {2,2,2}
  });

  it('matches a try-every-sign brute force on random piles', () => {
    const r = rng(7200);
    for (let trial = 0; trial < 60; trial++) {
      const stones = Array.from({ length: randInt(r, 1, 14) }, () => randInt(r, 1, 100));
      expect(lastStoneWeightII(stones)).toBe(bruteChoose(stones));
    }
  });

  it('handles the maximum size: 30 stones of weight 100', () => {
    expect(lastStoneWeightII(Array(30).fill(100))).toBe(0);
    expect(lastStoneWeightII(Array(29).fill(100))).toBe(100);
  });

  it('rejects invalid weights', () => {
    expect(() => lastStoneWeightII([4, 0])).toThrow(RangeError);
  });
});
