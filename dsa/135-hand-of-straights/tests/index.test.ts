import { describe, it, expect } from 'vitest';
import { isNStraightHand, formStraights } from '../src/index';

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

// Brute force: sort, then repeatedly take the smallest card and remove its run with indexOf/splice. O(n²).
function bruteGroups(hand: number[], groupSize: number): number[][] | null {
  if (hand.length % groupSize !== 0) return null;
  const cards = [...hand].sort((a, b) => a - b);
  const groups: number[][] = [];
  while (cards.length > 0) {
    const start = cards[0]!;
    const group: number[] = [];
    for (let k = 0; k < groupSize; k++) {
      const idx = cards.indexOf(start + k);
      if (idx === -1) return null;
      cards.splice(idx, 1);
      group.push(start + k);
    }
    groups.push(group);
  }
  return groups;
}

// A random hand that is splittable about half the time.
function randomHand(rand: () => number, groupSize: number): number[] {
  const groups = Math.floor(rand() * 5);
  const hand: number[] = [];
  for (let g = 0; g < groups; g++) {
    const start = Math.floor(rand() * 8) - 4;
    for (let k = 0; k < groupSize; k++) hand.push(start + k);
  }
  if (hand.length > 0 && rand() < 0.5) {
    hand[Math.floor(rand() * hand.length)] = Math.floor(rand() * 8) - 4; // break it (maybe)
  }
  return shuffle(rand, hand);
}

describe('L1 · can the hand be split?', () => {
  it('solves the classic examples', () => {
    expect(isNStraightHand([1, 2, 3, 6, 2, 3, 4, 7, 8], 3)).toBe(true);
    expect(isNStraightHand([1, 2, 3, 4, 5], 4)).toBe(false);
  });

  it('handles duplicates', () => {
    expect(isNStraightHand([1, 1, 2, 2, 3, 3], 3)).toBe(true);
    expect(isNStraightHand([1, 1, 2, 3, 3, 4], 3)).toBe(false);
    expect(isNStraightHand([2, 2, 2, 2], 2)).toBe(false);
  });

  it('handles empty hands, groupSize 1, and negative values', () => {
    expect(isNStraightHand([], 3)).toBe(true);
    expect(isNStraightHand([5, 5, -3], 1)).toBe(true);
    expect(isNStraightHand([-2, -1, 0, 0, 1, 2], 3)).toBe(true);
  });

  it('handles values far apart and near the limits', () => {
    expect(isNStraightHand([1_000_000_000, 999_999_999, -1_000_000_000, -999_999_999], 2)).toBe(true);
    expect(isNStraightHand([1, 1_000_000_000], 2)).toBe(false);
  });

  it('throws a RangeError for an invalid groupSize', () => {
    expect(() => isNStraightHand([1, 2], 0)).toThrow(RangeError);
    expect(() => isNStraightHand([1, 2], 1.5)).toThrow(RangeError);
  });

  it('does not modify the input', () => {
    const hand = [3, 1, 2];
    isNStraightHand(hand, 3);
    expect(hand).toEqual([3, 1, 2]);
  });
});

describe('L2 · O(n log n)', () => {
  it('matches brute force on 500 random hands', () => {
    const rand = mulberry32(135);
    for (let t = 0; t < 500; t++) {
      const groupSize = 1 + Math.floor(rand() * 4);
      const hand = randomHand(rand, groupSize);
      expect(isNStraightHand(hand, groupSize)).toBe(bruteGroups(hand, groupSize) !== null);
    }
  });

  it('splits 150,000 shuffled cards quickly', () => {
    const rand = mulberry32(7);
    const n = 150_000;
    const hand = shuffle(rand, Array.from({ length: n }, (_, i) => i * 3 - 200_000));
    const start = performance.now();
    expect(isNStraightHand(hand, 3)).toBe(false); // values are 3 apart: no runs at all
    const consecutive = shuffle(rand, Array.from({ length: n }, (_, i) => i));
    expect(isNStraightHand(consecutive, 3)).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('handles many duplicates in a big hand quickly', () => {
    const rand = mulberry32(8);
    const hand: number[] = [];
    for (let copy = 0; copy < 1000; copy++) for (let v = 0; v < 150; v++) hand.push(v);
    shuffle(rand, hand);
    const start = performance.now();
    expect(isNStraightHand(hand, 50)).toBe(true);
    expect(isNStraightHand(hand, 7)).toBe(false); // 150_000 % 7 !== 0
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('fails a big hand that is one card off', () => {
    const n = 150_000;
    const hand = Array.from({ length: n }, (_, i) => i);
    hand[n - 1] = n; // the last run is 149997, 149998, 150000
    expect(isNStraightHand(hand, 3)).toBe(false);
  });
});

describe('L3 · return the groups', () => {
  it('returns groups ordered by their first value', () => {
    expect(formStraights([1, 2, 3, 6, 2, 3, 4, 7, 8], 3)).toEqual([[1, 2, 3], [2, 3, 4], [6, 7, 8]]);
  });

  it('puts equal groups next to each other', () => {
    expect(formStraights([5, 4, 3, 5, 4, 3], 3)).toEqual([[3, 4, 5], [3, 4, 5]]);
    expect(formStraights([2, 1, 3, 2], 2)).toEqual([[1, 2], [2, 3]]);
  });

  it('returns null when the hand cannot be split, and [] for an empty hand', () => {
    expect(formStraights([1, 2, 4], 3)).toBeNull();
    expect(formStraights([1, 2, 3, 4], 3)).toBeNull();
    expect(formStraights([], 2)).toEqual([]);
  });

  it('throws a RangeError for an invalid groupSize', () => {
    expect(() => formStraights([1], -1)).toThrow(RangeError);
  });

  it('matches brute force on 500 random hands', () => {
    const rand = mulberry32(3135);
    for (let t = 0; t < 500; t++) {
      const groupSize = 1 + Math.floor(rand() * 4);
      const hand = randomHand(rand, groupSize);
      expect(formStraights(hand, groupSize)).toEqual(bruteGroups(hand, groupSize));
    }
  });
});
