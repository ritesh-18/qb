import { describe, it, expect } from 'vitest';
import { NumArray, RangeAddSum } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const randInt = (rand: () => number, lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));

// Brute-force reference: a plain array, summed with a loop on every query.
const bruteSum = (a: number[], l: number, r: number) => {
  let s = 0;
  for (let i = l; i <= r; i++) s += a[i]!;
  return s;
};

describe('L1 · point update, range sum', () => {
  it('answers the classic example', () => {
    const na = new NumArray([1, 3, 5]);
    expect(na.sumRange(0, 2)).toBe(9);
    na.update(1, 2);
    expect(na.sumRange(0, 2)).toBe(8);
    expect(na.length).toBe(3);
  });

  it('handles single-element ranges, negatives and zeros', () => {
    const na = new NumArray([-2, 0, 3, -5, 2, -1]);
    expect(na.sumRange(0, 0)).toBe(-2);
    expect(na.sumRange(2, 5)).toBe(-1);
    expect(na.sumRange(0, 5)).toBe(-3);
    na.update(3, 5);
    expect(na.sumRange(3, 3)).toBe(5);
    expect(na.sumRange(0, 5)).toBe(7);
  });

  it('works for a single element and for non-power-of-two lengths', () => {
    const one = new NumArray([42]);
    expect(one.sumRange(0, 0)).toBe(42);
    one.update(0, -1);
    expect(one.sumRange(0, 0)).toBe(-1);
    const seven = new NumArray([1, 2, 3, 4, 5, 6, 7]);
    expect(seven.sumRange(1, 6)).toBe(27);
    expect(seven.sumRange(6, 6)).toBe(7);
  });

  it('rejects out-of-range and reversed indexes with RangeError', () => {
    const na = new NumArray([1, 2, 3]);
    expect(() => na.sumRange(-1, 1)).toThrow(RangeError);
    expect(() => na.sumRange(0, 3)).toThrow(RangeError);
    expect(() => na.sumRange(2, 1)).toThrow(RangeError);
    expect(() => na.update(3, 0)).toThrow(RangeError);
    expect(() => new NumArray([]).sumRange(0, 0)).toThrow(RangeError);
  });

  it('agrees with brute force on random operations', () => {
    const rand = mulberry32(146);
    for (let trial = 0; trial < 20; trial++) {
      const n = randInt(rand, 1, 40);
      const a = Array.from({ length: n }, () => randInt(rand, -100, 100));
      const na = new NumArray(a);
      for (let op = 0; op < 200; op++) {
        if (rand() < 0.4) {
          const i = randInt(rand, 0, n - 1);
          a[i] = randInt(rand, -100, 100);
          na.update(i, a[i]!);
        } else {
          const l = randInt(rand, 0, n - 1);
          const r = randInt(rand, l, n - 1);
          expect(na.sumRange(l, r)).toBe(bruteSum(a, l, r));
        }
      }
    }
  });
});

describe('L2 · O(log n) per operation', () => {
  it('100k updates and 100k wide range sums on n = 100k finish quickly', () => {
    const rand = mulberry32(1);
    const n = 100_000;
    const a = Array.from({ length: n }, () => randInt(rand, -1000, 1000));
    const ops: [number, number, number][] = [];
    for (let i = 0; i < 200_000; i++) {
      if (i % 2 === 0) ops.push([0, randInt(rand, 0, n - 1), randInt(rand, -1000, 1000)]);
      else ops.push([1, randInt(rand, 0, n / 4), randInt(rand, (3 * n) / 4, n - 1)]);
    }
    const start = performance.now();
    const na = new NumArray(a);
    let checksum = 0;
    for (const [type, x, y] of ops) {
      if (type === 0) na.update(x, y);
      else checksum += na.sumRange(x, y);
    }
    expect(performance.now() - start).toBeLessThan(1500);
    // Spot-check the final state against brute force.
    for (const [type, x, y] of ops) if (type === 0) a[x] = y;
    expect(na.sumRange(0, n - 1)).toBe(bruteSum(a, 0, n - 1));
    expect(na.sumRange(12_345, 67_890)).toBe(bruteSum(a, 12_345, 67_890));
    expect(Number.isFinite(checksum)).toBe(true);
  });

  it('handles large values exactly (sums up to 1e14)', () => {
    const n = 100_000;
    const na = new NumArray(new Array(n).fill(1e9));
    expect(na.sumRange(0, n - 1)).toBe(1e14);
    na.update(0, -1e9);
    expect(na.sumRange(0, n - 1)).toBe(1e14 - 2e9);
  });

  it('every prefix and suffix sum is right after many updates', () => {
    const rand = mulberry32(5);
    const n = 37;
    const a = Array.from({ length: n }, (_, i) => i);
    const na = new NumArray(a);
    for (let k = 0; k < 100; k++) {
      const i = randInt(rand, 0, n - 1);
      a[i] = randInt(rand, -50, 50);
      na.update(i, a[i]!);
    }
    for (let i = 0; i < n; i++) {
      expect(na.sumRange(0, i)).toBe(bruteSum(a, 0, i));
      expect(na.sumRange(i, n - 1)).toBe(bruteSum(a, i, n - 1));
    }
  });

  it('the constructor copies the input: later changes to the array do not leak in', () => {
    const a = [1, 2, 3];
    const na = new NumArray(a);
    a[0] = 100;
    expect(na.sumRange(0, 2)).toBe(6);
  });
});

describe('L3 · range add with lazy propagation', () => {
  it('adds to a range and sums ranges', () => {
    const t = new RangeAddSum([1, 2, 3, 4, 5]);
    t.addRange(1, 3, 10);
    expect(t.sumRange(0, 4)).toBe(45);
    expect(t.sumRange(1, 1)).toBe(12);
    expect(t.get(4)).toBe(5);
    t.addRange(0, 4, -1);
    expect(t.sumRange(0, 1)).toBe(11);
  });

  it('overlapping adds stack correctly', () => {
    const t = new RangeAddSum(new Array(8).fill(0));
    t.addRange(0, 5, 1);
    t.addRange(3, 7, 2);
    t.addRange(4, 4, 100);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((i) => t.get(i))).toEqual([1, 1, 1, 3, 103, 3, 2, 2]);
    expect(t.sumRange(2, 6)).toBe(112);
  });

  it('validates ranges with RangeError', () => {
    const t = new RangeAddSum([1, 2]);
    expect(() => t.addRange(1, 0, 5)).toThrow(RangeError);
    expect(() => t.addRange(0, 2, 5)).toThrow(RangeError);
    expect(() => t.sumRange(-1, 0)).toThrow(RangeError);
    expect(() => t.get(2)).toThrow(RangeError);
  });

  it('agrees with brute force on random adds and sums', () => {
    const rand = mulberry32(77);
    for (let trial = 0; trial < 20; trial++) {
      const n = randInt(rand, 1, 30);
      const a = Array.from({ length: n }, () => randInt(rand, -20, 20));
      const t = new RangeAddSum(a);
      for (let op = 0; op < 200; op++) {
        const l = randInt(rand, 0, n - 1);
        const r = randInt(rand, l, n - 1);
        if (rand() < 0.5) {
          const d = randInt(rand, -10, 10);
          for (let i = l; i <= r; i++) a[i]! += d;
          t.addRange(l, r, d);
        } else {
          expect(t.sumRange(l, r)).toBe(bruteSum(a, l, r));
        }
      }
    }
  });

  it('100k wide range adds and 100k wide range sums on n = 100k finish quickly', () => {
    const rand = mulberry32(9);
    const n = 100_000;
    const ops: [number, number, number, number][] = [];
    for (let i = 0; i < 200_000; i++) {
      ops.push([i % 2, randInt(rand, 0, n / 4), randInt(rand, (3 * n) / 4, n - 1), randInt(rand, -5, 5)]);
    }
    const start = performance.now();
    const t = new RangeAddSum(new Array(n).fill(0));
    for (const [type, l, r, d] of ops) {
      if (type === 0) t.addRange(l, r, d);
      else t.sumRange(l, r);
    }
    expect(performance.now() - start).toBeLessThan(1500);
    // Rebuild the expected array with a difference array (O(n + ops)) and compare.
    const diff = new Array(n + 1).fill(0);
    for (const [type, l, r, d] of ops) if (type === 0) { diff[l] += d; diff[r + 1] -= d; }
    let running = 0;
    let total = 0;
    for (let i = 0; i < n; i++) { running += diff[i]; total += running; }
    expect(t.sumRange(0, n - 1)).toBe(total);
  });
});
