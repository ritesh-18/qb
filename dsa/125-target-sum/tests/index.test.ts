import { describe, it, expect } from 'vitest';
import { findTargetSumWays, targetSumWaysMod, listExpressions, MOD } from '../src/index';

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

// Brute force: every sign mask. Returns the matching expressions, sorted.
function bruteExpressions(nums: number[], target: number): string[] {
  const out: string[] = [];
  for (let mask = 0; mask < 1 << nums.length; mask++) {
    let sum = 0;
    let expr = '';
    nums.forEach((x, i) => {
      const minus = (mask >> i) & 1;
      sum += minus ? -x : x;
      expr += (minus ? '-' : '+') + x;
    });
    if (sum === target) out.push(expr);
  }
  return out.sort();
}

function randomNums(rand: () => number, n: number, max: number): number[] {
  return Array.from({ length: n }, () => Math.floor(rand() * (max + 1)));
}

describe('L1 · count sign assignments', () => {
  it('solves the classic example', () => {
    expect(findTargetSumWays([1, 1, 1, 1, 1], 3)).toBe(5);
    expect(findTargetSumWays([1], 1)).toBe(1);
    expect(findTargetSumWays([1], 2)).toBe(0);
  });

  it('empty input reaches only 0', () => {
    expect(findTargetSumWays([], 0)).toBe(1);
    expect(findTargetSumWays([], 3)).toBe(0);
  });

  it('each zero doubles the count', () => {
    expect(findTargetSumWays([0, 0, 0], 0)).toBe(8);
    expect(findTargetSumWays([0, 0, 1], 1)).toBe(4);
  });

  it('handles negative targets, unreachable targets and parity', () => {
    expect(findTargetSumWays([2, 3, 5], -10)).toBe(1);
    expect(findTargetSumWays([2, 3, 5], 11)).toBe(0); // bigger than the total
    expect(findTargetSumWays([2, 3, 5], 1)).toBe(0); // wrong parity
    expect(findTargetSumWays([2, 3, 5], 0)).toBe(2);
  });

  it('matches brute force on random inputs', () => {
    const rand = rng(125);
    for (let i = 0; i < 150; i++) {
      const nums = randomNums(rand, Math.floor(rand() * 11), 6);
      const target = Math.floor(rand() * 21) - 10;
      expect(findTargetSumWays(nums, target)).toBe(bruteExpressions(nums, target).length);
    }
  });

  it('rejects negative or fractional numbers', () => {
    expect(() => findTargetSumWays([1, -2], 1)).toThrow(RangeError);
    expect(() => findTargetSumWays([1.5], 1)).toThrow(RangeError);
    expect(() => findTargetSumWays([1], 0.5)).toThrow(RangeError);
  });
});

describe('L2 · modulo, 1000 numbers', () => {
  it('agrees with L1 when the answer is small', () => {
    const rand = rng(3);
    for (let i = 0; i < 80; i++) {
      const nums = randomNums(rand, Math.floor(rand() * 15), 9);
      const target = Math.floor(rand() * 31) - 15;
      expect(targetSumWaysMod(nums, target)).toBe(findTargetSumWays(nums, target));
    }
  });

  it('sixty zeros give 2^60 mod p', () => {
    let expected = 1;
    for (let i = 0; i < 60; i++) expected = (expected * 2) % MOD;
    expect(targetSumWaysMod(new Array(60).fill(0), 0)).toBe(expected);
  });

  it('1000 ones with target 0 equals C(1000, 500) mod p', () => {
    // Pascal's rule, modulo p, as an independent check.
    let row = [1];
    for (let n = 1; n <= 1000; n++) {
      const next = new Array<number>(n + 1).fill(1);
      for (let k = 1; k < n; k++) next[k] = (row[k - 1]! + row[k]!) % MOD;
      row = next;
    }
    expect(targetSumWaysMod(new Array(1000).fill(1), 0)).toBe(row[500]);
  });

  it('1000 numbers up to 40 in well under 1.5 s', () => {
    const nums = randomNums(rng(8), 1000, 40);
    const start = performance.now();
    const a = targetSumWaysMod(nums, 100);
    const b = targetSumWaysMod(nums, -100);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(a).toBe(b); // flipping every sign maps one set of answers onto the other
    expect(a).toBeLessThan(MOD);
  });
});

describe('L3 · list every expression', () => {
  it('lists the classic example in sorted order', () => {
    expect(listExpressions([1, 1, 1, 1, 1], 3)).toEqual([
      '+1+1+1+1-1',
      '+1+1+1-1+1',
      '+1+1-1+1+1',
      '+1-1+1+1+1',
      '-1+1+1+1+1',
    ]);
  });

  it('empty input gives one empty expression for target 0', () => {
    expect(listExpressions([], 0)).toEqual(['']);
    expect(listExpressions([], 1)).toEqual([]);
  });

  it('zeros produce both signs', () => {
    expect(listExpressions([0, 2], 2)).toEqual(['+0+2', '-0+2']);
  });

  it('matches brute force exactly, including order', () => {
    const rand = rng(51);
    for (let i = 0; i < 100; i++) {
      const nums = randomNums(rand, Math.floor(rand() * 10), 12);
      const target = Math.floor(rand() * 21) - 10;
      expect(listExpressions(nums, target)).toEqual(bruteExpressions(nums, target));
    }
  });

  it('prunes dead branches: 22 numbers where only one expression works', () => {
    const nums = [1000, ...new Array(21).fill(1)];
    const start = performance.now();
    const out = listExpressions(nums, 1021);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out).toEqual(['+1000' + '+1'.repeat(21)]);
  });
});
