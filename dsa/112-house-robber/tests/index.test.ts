import { describe, it, expect } from 'vitest';
import { rob, robWithPlan } from '../src/index';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomHouses(r: () => number, n: number, max: number): number[] {
  return Array.from({ length: n }, () => Math.floor(r() * (max + 1)));
}

// Brute force: try every subset of houses with no two neighbours.
function bruteRob(nums: number[]): number {
  let best = 0;
  for (let mask = 0; mask < 1 << nums.length; mask++) {
    if (mask & (mask >> 1)) continue;
    let sum = 0;
    for (let i = 0; i < nums.length; i++) if (mask & (1 << i)) sum += nums[i]!;
    best = Math.max(best, sum);
  }
  return best;
}

describe('L1 · rob a street of houses', () => {
  it('solves the small examples', () => {
    expect(rob([1, 2, 3, 1])).toBe(4);
    expect(rob([2, 7, 9, 3, 1])).toBe(12);
    expect(rob([2, 1, 1, 2])).toBe(4);
  });

  it('handles empty, one and two houses', () => {
    expect(rob([])).toBe(0);
    expect(rob([5])).toBe(5);
    expect(rob([5, 9])).toBe(9);
    expect(rob([0, 0, 0])).toBe(0);
  });

  it('handles all-equal houses', () => {
    expect(rob([4, 4, 4, 4, 4])).toBe(12);
    expect(rob([4, 4, 4, 4])).toBe(8);
  });

  it('rejects negative amounts', () => {
    expect(() => rob([1, -2, 3])).toThrow(RangeError);
  });
});

describe('L2 · linear time, constant space', () => {
  it('matches brute force on random streets', () => {
    const r = rng(112);
    for (let i = 0; i < 300; i++) {
      const nums = randomHouses(r, Math.floor(r() * 15), 50);
      expect(rob(nums)).toBe(bruteRob(nums));
    }
  });

  it('handles large values', () => {
    expect(rob([1e9, 1, 1e9, 1, 1e9])).toBe(3e9);
  });

  it('300,000 houses finish quickly', () => {
    const r = rng(2);
    const nums = randomHouses(r, 300_000, 1000);
    const start = performance.now();
    const total = rob(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(total).toBeGreaterThan(0);
  });

  it('alternating big and small values picks every other house', () => {
    const nums = Array.from({ length: 100_000 }, (_, i) => (i % 2 === 0 ? 10 : 1));
    expect(rob(nums)).toBe(500_000);
  });
});

describe('L3 · return which houses to rob', () => {
  function checkPlan(nums: number[]) {
    const plan = robWithPlan(nums);
    expect(plan.total).toBe(bruteRob(nums));
    let sum = 0;
    for (let k = 0; k < plan.houses.length; k++) {
      const h = plan.houses[k]!;
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(nums.length);
      if (k > 0) expect(h - plan.houses[k - 1]!).toBeGreaterThanOrEqual(2);
      sum += nums[h]!;
    }
    expect(sum).toBe(plan.total);
  }

  it('returns a valid plan for the examples', () => {
    expect(robWithPlan([2, 7, 9, 3, 1])).toEqual({ total: 12, houses: [0, 2, 4] });
    checkPlan([1, 2, 3, 1]);
  });

  it('handles empty and single-house streets', () => {
    expect(robWithPlan([])).toEqual({ total: 0, houses: [] });
    expect(robWithPlan([7])).toEqual({ total: 7, houses: [0] });
  });

  it('returns valid, optimal plans on random streets', () => {
    const r = rng(99);
    for (let i = 0; i < 200; i++) checkPlan(randomHouses(r, Math.floor(r() * 14), 20));
  });

  it('houses are in increasing order and never adjacent', () => {
    const plan = robWithPlan([5, 1, 1, 5, 1, 1, 5]);
    expect(plan.total).toBe(15);
    expect(plan.houses).toEqual([0, 3, 6]);
  });
});
