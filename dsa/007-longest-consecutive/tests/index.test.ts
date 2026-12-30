import { describe, it, expect } from 'vitest';
import { longestConsecutive, longestConsecutiveRun, ConsecutiveTracker } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randInt = (rng: () => number, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
function shuffle<T>(rng: () => number, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

// Brute-force reference: sort distinct values and scan. Returns the run (smallest start on ties).
function bruteRun(nums: number[]): number[] {
  const v = [...new Set(nums)].sort((a, b) => a - b);
  let best: number[] = [];
  let cur: number[] = [];
  for (const x of v) {
    cur = cur.length && cur[cur.length - 1]! + 1 === x ? [...cur, x] : [x];
    if (cur.length > best.length) best = cur;
  }
  return best;
}

describe('L1 · length of the longest run', () => {
  it('solves the examples', () => {
    expect(longestConsecutive([100, 4, 200, 1, 3, 2])).toBe(4);
    expect(longestConsecutive([0, 3, 7, 2, 5, 8, 4, 6, 0, 1])).toBe(9);
  });

  it('counts duplicates once', () => {
    expect(longestConsecutive([1, 2, 0, 1])).toBe(3);
    expect(longestConsecutive([5, 5, 5])).toBe(1);
  });

  it('handles empty and single-element arrays', () => {
    expect(longestConsecutive([])).toBe(0);
    expect(longestConsecutive([42])).toBe(1);
  });

  it('handles negatives, runs across zero and extreme values', () => {
    expect(longestConsecutive([-2, -1, 0, 1, 10])).toBe(4);
    expect(longestConsecutive([-1_000_000_000, 1_000_000_000, 999_999_999])).toBe(2);
  });

  it('agrees with brute force on random arrays', () => {
    const rng = mulberry32(71);
    for (let t = 0; t < 300; t++) {
      const nums = Array.from({ length: randInt(rng, 0, 20) }, () => randInt(rng, -15, 15));
      expect(longestConsecutive(nums)).toBe(bruteRun(nums).length);
    }
  });
});

describe('L2 · O(n)', () => {
  it('handles a shuffled run of 200k quickly', () => {
    const nums = shuffle(mulberry32(72), Array.from({ length: 200_000 }, (_, i) => i - 100_000));
    const start = performance.now();
    expect(longestConsecutive(nums)).toBe(200_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('is not slowed down by 100k duplicates of the run start', () => {
    const nums = Array.from({ length: 100_000 }, (_, i) => i + 1);
    for (let i = 0; i < 100_000; i++) nums.push(1);
    const start = performance.now();
    expect(longestConsecutive(nums)).toBe(100_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('handles 200k values with no two consecutive', () => {
    const nums = Array.from({ length: 200_000 }, (_, i) => i * 2);
    const start = performance.now();
    expect(longestConsecutive(nums)).toBe(1);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('agrees with brute force on random wide-range arrays', () => {
    const rng = mulberry32(73);
    for (let t = 0; t < 200; t++) {
      const base = randInt(rng, -1_000_000_000, 999_999_000);
      const nums = Array.from({ length: randInt(rng, 0, 40) }, () => base + randInt(rng, 0, 60));
      expect(longestConsecutive(nums)).toBe(bruteRun(nums).length);
    }
  });
});

describe('L3 · return the run, and streaming', () => {
  it('longestConsecutiveRun returns the values in order', () => {
    expect(longestConsecutiveRun([100, 4, 200, 1, 3, 2])).toEqual([1, 2, 3, 4]);
    expect(longestConsecutiveRun([])).toEqual([]);
    expect(longestConsecutiveRun([7, 7])).toEqual([7]);
  });

  it('longestConsecutiveRun picks the smallest start on ties', () => {
    expect(longestConsecutiveRun([10, 11, 1, 2])).toEqual([1, 2]);
    expect(longestConsecutiveRun([5, -3, 9])).toEqual([-3]);
    const rng = mulberry32(74);
    for (let t = 0; t < 200; t++) {
      const nums = Array.from({ length: randInt(rng, 0, 20) }, () => randInt(rng, -15, 15));
      expect(longestConsecutiveRun(nums)).toEqual(bruteRun(nums));
    }
  });

  it('ConsecutiveTracker merges runs from both sides and ignores duplicates', () => {
    const t = new ConsecutiveTracker();
    expect(t.longest()).toBe(0);
    t.add(5);
    t.add(7);
    expect(t.longest()).toBe(1);
    t.add(6);
    expect(t.longest()).toBe(3);
    t.add(6);
    expect(t.longest()).toBe(3);
    t.add(3);
    t.add(4);
    expect(t.longest()).toBe(5);
  });

  it('ConsecutiveTracker agrees with brute force after every add', () => {
    const rng = mulberry32(75);
    for (let round = 0; round < 30; round++) {
      const t = new ConsecutiveTracker();
      const seen: number[] = [];
      for (let i = 0; i < 25; i++) {
        const x = randInt(rng, -12, 12);
        t.add(x);
        seen.push(x);
        expect(t.longest()).toBe(bruteRun(seen).length);
      }
    }
  });

  it('ConsecutiveTracker handles 200k adds quickly', () => {
    const nums = shuffle(mulberry32(76), Array.from({ length: 200_000 }, (_, i) => i));
    const t = new ConsecutiveTracker();
    const start = performance.now();
    for (const x of nums) t.add(x);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(t.longest()).toBe(200_000);
  });
});
