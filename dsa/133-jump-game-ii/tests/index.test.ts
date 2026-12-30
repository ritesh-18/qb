import { describe, it, expect } from 'vitest';
import { minJumps, jumpPath } from '../src/index';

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

function randomArray(rand: () => number, n: number, maxValue: number): number[] {
  return Array.from({ length: n }, () => Math.floor(rand() * (maxValue + 1)));
}

// Brute force DP: dist[j] = fewest jumps to reach j, trying every jump length.
function bruteMinJumps(nums: number[]): number {
  const n = nums.length;
  const dist = new Array<number>(n).fill(Infinity);
  dist[0] = 0;
  for (let i = 0; i < n; i++) {
    if (dist[i] === Infinity) continue;
    for (let s = 1; s <= nums[i]! && i + s < n; s++) dist[i + s] = Math.min(dist[i + s]!, dist[i]! + 1);
  }
  return dist[n - 1] === Infinity ? -1 : dist[n - 1]!;
}

function expectValidPath(nums: number[], path: number[], jumps: number): void {
  expect(path[0]).toBe(0);
  expect(path[path.length - 1]).toBe(nums.length - 1);
  expect(path.length).toBe(jumps + 1);
  for (let k = 0; k + 1 < path.length; k++) {
    const from = path[k]!;
    const step = path[k + 1]! - from;
    expect(step).toBeGreaterThanOrEqual(1);
    expect(step).toBeLessThanOrEqual(nums[from]!);
  }
}

describe('L1 · fewest jumps', () => {
  it('solves the classic examples', () => {
    expect(minJumps([2, 3, 1, 1, 4])).toBe(2);
    expect(minJumps([2, 3, 0, 1, 4])).toBe(2);
  });

  it('needs zero jumps for a single element', () => {
    expect(minJumps([0])).toBe(0);
    expect(minJumps([9])).toBe(0);
  });

  it('returns -1 when the end cannot be reached', () => {
    expect(minJumps([1, 0, 2])).toBe(-1);
    expect(minJumps([0, 1])).toBe(-1);
    expect(minJumps([3, 2, 1, 0, 4])).toBe(-1);
  });

  it('handles all-ones and one big jump', () => {
    expect(minJumps([1, 1, 1, 1, 1])).toBe(4);
    expect(minJumps([10, 0, 0, 0, 0])).toBe(1);
  });

  it('throws a RangeError on empty input', () => {
    expect(() => minJumps([])).toThrow(RangeError);
  });
});

describe('L2 · linear time', () => {
  it('matches the brute-force DP on 500 random arrays', () => {
    const rand = mulberry32(133);
    for (let t = 0; t < 500; t++) {
      const nums = randomArray(rand, 1 + Math.floor(rand() * 25), 4);
      expect(minJumps(nums)).toBe(bruteMinJumps(nums));
    }
  });

  it('greedy "always take the longest jump" is not enough', () => {
    // Jumping the full 2 lands on the 1; the better move is a 1-step to the 5.
    expect(minJumps([2, 5, 1, 1, 1, 1])).toBe(2);
  });

  it('handles 200,000 elements with huge values quickly', () => {
    const n = 200_000;
    const big = Array.from({ length: n }, (_, i) => n - i); // brute DP: about n² / 2 steps
    const ones = new Array<number>(n).fill(1);
    const start = performance.now();
    expect(minJumps(big)).toBe(1);
    expect(minJumps(ones)).toBe(n - 1);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('handles an unreachable end on 200,000 elements quickly', () => {
    const n = 200_000;
    const stuck = Array.from({ length: n }, (_, i) => (i < n / 2 ? n / 2 - i : 0));
    const start = performance.now();
    expect(minJumps(stuck)).toBe(-1);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · show the path', () => {
  it('returns a shortest path for the classic example', () => {
    expect(jumpPath([2, 3, 1, 1, 4])).toEqual([0, 1, 4]);
  });

  it('returns [0] for a single element and null when unreachable', () => {
    expect(jumpPath([0])).toEqual([0]);
    expect(jumpPath([1, 0, 2])).toBeNull();
    expect(jumpPath([0, 3])).toBeNull();
  });

  it('throws a RangeError on empty input', () => {
    expect(() => jumpPath([])).toThrow(RangeError);
  });

  it('returns a valid shortest path on 500 random arrays', () => {
    const rand = mulberry32(3133);
    for (let t = 0; t < 500; t++) {
      const nums = randomArray(rand, 1 + Math.floor(rand() * 25), 4);
      const best = bruteMinJumps(nums);
      const path = jumpPath(nums);
      if (best === -1) {
        expect(path).toBeNull();
      } else {
        expect(path).not.toBeNull();
        expectValidPath(nums, path!, best);
      }
    }
  });

  it('builds a path through 200,000 elements quickly', () => {
    const n = 200_000;
    const nums = Array.from({ length: n }, (_, i) => (i % 7) + 1);
    const start = performance.now();
    const path = jumpPath(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(path).not.toBeNull();
    expectValidPath(nums, path!, minJumps(nums));
  });
});
