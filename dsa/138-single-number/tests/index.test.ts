import { describe, it, expect } from 'vitest';
import { singleNumber, singleNumberII, singleNumberIII } from '../src/index';

const INT_MIN = -(2 ** 31);
const INT_MAX = 2 ** 31 - 1;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(rand: () => number, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

function randomInt32(rand: () => number, small: boolean): number {
  return small ? Math.floor(rand() * 21) - 10 : Math.floor(rand() * 2 ** 32) - 2 ** 31;
}

// Builds a shuffled array where `singles` appear once and `distinct` other values appear `times` times.
function build(rand: () => number, singles: number, distinct: number, times: number, small: boolean): number[] {
  const used = new Set<number>();
  const pick = () => {
    let v = randomInt32(rand, small && used.size < 15);
    while (used.has(v)) v = randomInt32(rand, false);
    used.add(v);
    return v;
  };
  const out: number[] = [];
  for (let s = 0; s < singles; s++) out.push(pick());
  for (let d = 0; d < distinct; d++) {
    const v = pick();
    for (let k = 0; k < times; k++) out.push(v);
  }
  return shuffle(rand, out);
}

// Brute force: count with a Map and return the values seen exactly once, sorted.
function bruteSingles(nums: number[]): number[] {
  const counts = new Map<number, number>();
  for (const x of nums) counts.set(x, (counts.get(x) ?? 0) + 1);
  return [...counts].filter(([, c]) => c === 1).map(([v]) => v).sort((a, b) => a - b);
}

describe('L1 · everything else appears twice', () => {
  it('solves the classic examples', () => {
    expect(singleNumber([2, 2, 1])).toBe(1);
    expect(singleNumber([4, 1, 2, 1, 2])).toBe(4);
  });

  it('handles a single element, zero and negatives', () => {
    expect(singleNumber([-7])).toBe(-7);
    expect(singleNumber([3, 0, 3])).toBe(0);
    expect(singleNumber([-1, -2, -1])).toBe(-2);
  });

  it('handles the 32-bit extremes', () => {
    expect(singleNumber([INT_MAX, INT_MIN, INT_MAX])).toBe(INT_MIN);
    expect(singleNumber([INT_MIN, INT_MAX, INT_MIN])).toBe(INT_MAX);
  });

  it('throws a RangeError on empty input', () => {
    expect(() => singleNumber([])).toThrow(RangeError);
  });

  it('matches brute force on 300 random arrays', () => {
    const rand = mulberry32(138);
    for (let t = 0; t < 300; t++) {
      const nums = build(rand, 1, Math.floor(rand() * 8), 2, t % 2 === 0);
      expect(singleNumber(nums)).toBe(bruteSingles(nums)[0]);
    }
  });
});

describe('L2 · everything else appears three times', () => {
  it('solves the classic examples', () => {
    expect(singleNumberII([2, 2, 3, 2])).toBe(3);
    expect(singleNumberII([0, 1, 0, 1, 0, 1, 99])).toBe(99);
  });

  it('returns negative numbers as signed values', () => {
    expect(singleNumberII([-2, -2, 1, 1, -3, 1, -2])).toBe(-3);
    expect(singleNumberII([5, 5, 5, -5])).toBe(-5);
  });

  it('handles the 32-bit extremes and a single element', () => {
    expect(singleNumberII([INT_MIN, INT_MAX, INT_MIN, INT_MIN])).toBe(INT_MAX);
    expect(singleNumberII([INT_MAX, INT_MIN, INT_MAX, INT_MAX])).toBe(INT_MIN);
    expect(singleNumberII([42])).toBe(42);
  });

  it('throws a RangeError on empty input', () => {
    expect(() => singleNumberII([])).toThrow(RangeError);
  });

  it('matches brute force on 300 random arrays', () => {
    const rand = mulberry32(2138);
    for (let t = 0; t < 300; t++) {
      const nums = build(rand, 1, Math.floor(rand() * 8), 3, t % 2 === 0);
      expect(singleNumberII(nums)).toBe(bruteSingles(nums)[0]);
    }
  });

  it('handles 300,000 numbers quickly', () => {
    const rand = mulberry32(99);
    const nums = build(rand, 1, 100_000 - 1, 3, false);
    const start = performance.now();
    const got = singleNumberII(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toBe(bruteSingles(nums)[0]);
  });
});

describe('L3 · two numbers appear once', () => {
  it('solves the classic example, smallest first', () => {
    expect(singleNumberIII([1, 2, 1, 3, 2, 5])).toEqual([3, 5]);
    expect(singleNumberIII([5, 2, 1, 3, 2, 1])).toEqual([3, 5]);
  });

  it('handles a two-element array, zero and negatives', () => {
    expect(singleNumberIII([-1, 0])).toEqual([-1, 0]);
    expect(singleNumberIII([0, -1])).toEqual([-1, 0]);
    expect(singleNumberIII([-4, 7, -9, 7])).toEqual([-9, -4]);
  });

  it('handles the 32-bit extremes as the two singles', () => {
    expect(singleNumberIII([INT_MAX, 6, INT_MIN, 6])).toEqual([INT_MIN, INT_MAX]);
    expect(singleNumberIII([INT_MIN, 0])).toEqual([INT_MIN, 0]);
  });

  it('throws a RangeError for fewer than two numbers', () => {
    expect(() => singleNumberIII([])).toThrow(RangeError);
    expect(() => singleNumberIII([3])).toThrow(RangeError);
  });

  it('matches brute force on 300 random arrays', () => {
    const rand = mulberry32(3138);
    for (let t = 0; t < 300; t++) {
      const nums = build(rand, 2, Math.floor(rand() * 8), 2, t % 2 === 0);
      expect(singleNumberIII(nums)).toEqual(bruteSingles(nums));
    }
  });
});
