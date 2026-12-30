import { describe, it, expect } from 'vitest';
import { productExceptSelf, constructProductMatrix } from '../src/index';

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

/** -0 + 0 === +0, so this treats -0 and 0 as equal. */
const norm = (xs: number[]) => xs.map((x) => x + 0);

// Brute-force references
function bruteProduct(nums: number[]): number[] {
  return nums.map((_, i) => nums.reduce((p, x, j) => (j === i ? p : p * x), 1));
}
function bruteMatrix(grid: number[][]): number[][] {
  const flat = grid.flat().map(BigInt);
  const cols = grid[0]!.length;
  return grid.map((row, r) =>
    row.map((_, c) => {
      const skip = r * cols + c;
      let p = 1n;
      flat.forEach((v, i) => { if (i !== skip) p = (p * v) % 12345n; });
      return Number(p);
    }),
  );
}

describe('L1 · product of everything else', () => {
  it('solves the basic example', () => {
    expect(norm(productExceptSelf([1, 2, 3, 4]))).toEqual([24, 12, 8, 6]);
    expect(norm(productExceptSelf([2, 3]))).toEqual([3, 2]);
  });

  it('handles one zero: only the zero position is non-zero', () => {
    expect(norm(productExceptSelf([-1, 1, 0, -3, 3]))).toEqual([0, 0, 9, 0, 0]);
    expect(norm(productExceptSelf([0, 4, 5]))).toEqual([20, 0, 0]);
  });

  it('handles two zeros: everything is zero', () => {
    expect(norm(productExceptSelf([0, 2, 0, 3]))).toEqual([0, 0, 0, 0]);
  });

  it('handles empty, single, negatives and all-equal arrays', () => {
    expect(productExceptSelf([])).toEqual([]);
    expect(productExceptSelf([5])).toEqual([1]);
    expect(norm(productExceptSelf([-2, -3, -4]))).toEqual([12, 8, 6]);
    expect(norm(productExceptSelf([7, 7, 7]))).toEqual([49, 49, 49]);
  });

  it('does not modify the input', () => {
    const nums = [3, 0, 2];
    productExceptSelf(nums);
    expect(nums).toEqual([3, 0, 2]);
  });
});

describe('L2 · O(n) time, O(1) extra space', () => {
  it('agrees with brute force on random arrays with zeros and negatives', () => {
    const rng = mulberry32(61);
    for (let t = 0; t < 300; t++) {
      const nums = Array.from({ length: randInt(rng, 0, 12) }, () => randInt(rng, -5, 5));
      expect(norm(productExceptSelf(nums))).toEqual(norm(bruteProduct(nums)));
    }
  });

  it('handles 100k values quickly (O(n²) would time out)', () => {
    const rng = mulberry32(62);
    const nums: number[] = Array.from({ length: 100_000 }, () => (rng() < 0.5 ? -1 : 1));
    const total = nums.reduce((p, x) => p * x, 1);
    const start = performance.now();
    const out = productExceptSelf(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    // with only ±1, the product of the others is total / nums[i] = total * nums[i]
    for (let i = 0; i < nums.length; i += 997) expect(out[i]).toBe(total * nums[i]!);
  });

  it('handles 100k values with a single zero in the middle', () => {
    const nums = new Array<number>(100_000).fill(1);
    nums[50_000] = 0;
    const start = performance.now();
    const out = productExceptSelf(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out[50_000]).toBe(1);
    expect(out[0]! + 0).toBe(0);
    expect(out[99_999]! + 0).toBe(0);
  });

  it('keeps large exact products', () => {
    expect(norm(productExceptSelf([1000, 1000, 1000, 1000, 1000]))).toEqual(new Array(5).fill(1e12));
    expect(norm(productExceptSelf([-1e6, 1e6, 3]))).toEqual([3e6, -3e6, -1e12]);
  });
});

describe('L3 · 2D product matrix modulo 12345', () => {
  it('solves the small examples', () => {
    expect(constructProductMatrix([[1, 2], [3, 4]])).toEqual([[24, 12], [8, 6]]);
    expect(constructProductMatrix([[12345], [2], [1]])).toEqual([[2], [0], [0]]);
  });

  it('handles a single cell and a single row', () => {
    expect(constructProductMatrix([[7]])).toEqual([[1]]);
    expect(constructProductMatrix([[2, 3, 4]])).toEqual([[12, 8, 6]]);
  });

  it('stays exact with values up to 1e9', () => {
    const grid = [[1_000_000_000, 999_999_999], [123_456_789, 987_654_321]];
    expect(constructProductMatrix(grid)).toEqual(bruteMatrix(grid));
  });

  it('agrees with a BigInt brute force on random grids', () => {
    const rng = mulberry32(63);
    for (let t = 0; t < 100; t++) {
      const rows = randInt(rng, 1, 5);
      const cols = randInt(rng, 1, 5);
      const grid = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => (rng() < 0.2 ? 12345 * randInt(rng, 1, 3) : randInt(rng, 1, 1_000_000_000))),
      );
      expect(constructProductMatrix(grid)).toEqual(bruteMatrix(grid));
    }
  });

  it('handles a 300 x 300 grid quickly', () => {
    const rng = mulberry32(64);
    const grid = Array.from({ length: 300 }, () => Array.from({ length: 300 }, () => randInt(rng, 1, 1_000_000_000)));
    const start = performance.now();
    const out = constructProductMatrix(grid);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out).toHaveLength(300);
    expect(out[299]).toHaveLength(300);
    expect(out.every((row) => row.every((v) => Number.isInteger(v) && v >= 0 && v < 12345))).toBe(true);
    // spot-check a few cells against a direct product of all other cells
    const flat = grid.flat();
    for (const [r, c] of [[0, 0], [150, 77], [299, 299]] as const) {
      let p = 1;
      flat.forEach((v, i) => { if (i !== r * 300 + c) p = (p * (v % 12345)) % 12345; });
      expect(out[r]![c]).toBe(p);
    }
  });
});
