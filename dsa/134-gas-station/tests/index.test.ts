import { describe, it, expect } from 'vitest';
import { canCompleteCircuit, allValidStarts } from '../src/index';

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

// Brute force: simulate the trip from every start. O(n²).
function bruteValidStarts(gas: number[], cost: number[]): number[] {
  const n = gas.length;
  const out: number[] = [];
  for (let s = 0; s < n; s++) {
    let tank = 0;
    let ok = true;
    for (let k = 0; k < n; k++) {
      const i = (s + k) % n;
      tank += gas[i]! - cost[i]!;
      if (tank < 0) { ok = false; break; }
    }
    if (ok) out.push(s);
  }
  return out;
}

describe('L1 · find a starting station', () => {
  it('solves the classic examples', () => {
    expect(canCompleteCircuit([1, 2, 3, 4, 5], [3, 4, 5, 1, 2])).toBe(3);
    expect(canCompleteCircuit([2, 3, 4], [3, 4, 3])).toBe(-1);
  });

  it('returns the smallest start when several work', () => {
    expect(canCompleteCircuit([1, 1], [1, 1])).toBe(0);
    expect(canCompleteCircuit([0, 0, 0], [0, 0, 0])).toBe(0);
    expect(canCompleteCircuit([0, 2, 1], [1, 1, 1])).toBe(1);
  });

  it('handles a single station', () => {
    expect(canCompleteCircuit([5], [5])).toBe(0);
    expect(canCompleteCircuit([4], [5])).toBe(-1);
  });

  it('allows the tank to touch exactly zero', () => {
    expect(canCompleteCircuit([3, 1, 1], [1, 2, 2])).toBe(0);
  });

  it('throws a RangeError on empty or mismatched input', () => {
    expect(() => canCompleteCircuit([], [])).toThrow(RangeError);
    expect(() => canCompleteCircuit([1, 2], [1])).toThrow(RangeError);
  });
});

describe('L2 · one pass', () => {
  it('matches brute force on 500 random inputs', () => {
    const rand = mulberry32(134);
    for (let t = 0; t < 500; t++) {
      const n = 1 + Math.floor(rand() * 12);
      const gas = randomArray(rand, n, 5);
      const cost = randomArray(rand, n, 5);
      const all = bruteValidStarts(gas, cost);
      expect(canCompleteCircuit(gas, cost)).toBe(all.length > 0 ? all[0] : -1);
    }
  });

  it('handles large fuel values', () => {
    expect(canCompleteCircuit([10_000, 0, 0], [0, 5_000, 5_000])).toBe(0);
    expect(canCompleteCircuit([0, 10_000], [10_000, 0])).toBe(1);
    expect(canCompleteCircuit([0, 10_000], [10_000, 1])).toBe(-1);
  });

  it('solves a 200,000-station worst case for brute force quickly', () => {
    const n = 200_000;
    // Every start before n-1 drives almost all the way, then fails at station n-2.
    const gas = new Array<number>(n).fill(1);
    const cost = new Array<number>(n).fill(1);
    cost[n - 2] = 2;
    gas[n - 1] = 2;
    const start = performance.now();
    expect(canCompleteCircuit(gas, cost)).toBe(n - 1);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('reports -1 on a 200,000-station input quickly', () => {
    const n = 200_000;
    const gas = new Array<number>(n).fill(1);
    const cost = new Array<number>(n).fill(1);
    cost[n - 1] = 2; // one unit short in total
    const start = performance.now();
    expect(canCompleteCircuit(gas, cost)).toBe(-1);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · every valid start', () => {
  it('lists all starts when every station works', () => {
    expect(allValidStarts([1, 1], [1, 1])).toEqual([0, 1]);
    expect(allValidStarts([2, 1], [1, 1])).toEqual([0, 1]);
  });

  it('lists a subset in increasing order', () => {
    expect(allValidStarts([1, 2, 3], [2, 2, 2])).toEqual([1, 2]);
    expect(allValidStarts([1, 2, 3, 4, 5], [3, 4, 5, 1, 2])).toEqual([3]);
  });

  it('returns [] when there is not enough fuel in total', () => {
    expect(allValidStarts([2, 3, 4], [3, 4, 3])).toEqual([]);
    expect(allValidStarts([0], [1])).toEqual([]);
  });

  it('throws a RangeError on empty or mismatched input', () => {
    expect(() => allValidStarts([], [])).toThrow(RangeError);
    expect(() => allValidStarts([1], [1, 1])).toThrow(RangeError);
  });

  it('matches brute force on 500 random inputs', () => {
    const rand = mulberry32(3134);
    for (let t = 0; t < 500; t++) {
      const n = 1 + Math.floor(rand() * 12);
      // Totals close to zero make several valid starts likely.
      const gas = randomArray(rand, n, 3);
      const cost = randomArray(rand, n, 3);
      expect(allValidStarts(gas, cost)).toEqual(bruteValidStarts(gas, cost));
    }
  });

  it('runs in linear time on 200,000 stations', () => {
    const n = 200_000;
    const gas = new Array<number>(n).fill(1);
    const cost = new Array<number>(n).fill(1);
    const start = performance.now();
    const all = allValidStarts(gas, cost);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(all.length).toBe(n);
    expect(all[n - 1]).toBe(n - 1);
  });
});
