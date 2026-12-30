import { describe, it, expect } from 'vitest';
import { ListNode, fromArray, toArray, reverseKGroup, reverseKGroupFromEnd } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute-force references on plain arrays.
function refFromHead(a: number[], k: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < a.length; i += k) {
    const g = a.slice(i, i + k);
    out.push(...(g.length === k ? g.reverse() : g));
  }
  return out;
}
function refFromEnd(a: number[], k: number): number[] {
  const r = a.length % k;
  return [...a.slice(0, r), ...refFromHead(a.slice(r), k)];
}

function nodesOf(head: ListNode | null): ListNode[] {
  const out: ListNode[] = [];
  for (let n = head; n; n = n.next) out.push(n);
  return out;
}
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('L1 · reverse in groups of k from the head', () => {
  it('reverses pairs and leaves the leftover node alone', () => {
    expect(toArray(reverseKGroup(fromArray([1, 2, 3, 4, 5]), 2))).toEqual([2, 1, 4, 3, 5]);
    expect(toArray(reverseKGroup(fromArray([1, 2, 3, 4, 5]), 3))).toEqual([3, 2, 1, 4, 5]);
  });

  it('k = 1 and k larger than the list change nothing; k = length reverses all', () => {
    expect(toArray(reverseKGroup(fromArray([1, 2, 3]), 1))).toEqual([1, 2, 3]);
    expect(toArray(reverseKGroup(fromArray([1, 2, 3]), 4))).toEqual([1, 2, 3]);
    expect(toArray(reverseKGroup(fromArray([1, 2, 3]), 3))).toEqual([3, 2, 1]);
  });

  it('handles an empty list and a single node', () => {
    expect(reverseKGroup(null, 2)).toBeNull();
    expect(toArray(reverseKGroup(fromArray([42]), 2))).toEqual([42]);
  });

  it('rejects k that is not a positive integer', () => {
    expect(() => reverseKGroup(fromArray([1, 2]), 0)).toThrow(RangeError);
    expect(() => reverseKGroup(fromArray([1, 2]), -2)).toThrow(RangeError);
    expect(() => reverseKGroup(fromArray([1, 2]), 1.5)).toThrow(RangeError);
  });

  it('matches an array-based reference on 400 random cases', () => {
    const rnd = mulberry32(50);
    for (let t = 0; t < 400; t++) {
      const a = Array.from({ length: Math.floor(rnd() * 25) }, () => Math.floor(rnd() * 21) - 10);
      const k = 1 + Math.floor(rnd() * 8);
      expect(toArray(reverseKGroup(fromArray(a), k))).toEqual(refFromHead(a, k));
    }
  });
});

describe('L2 · relink nodes, O(1) space, no recursion', () => {
  it('moves nodes, not values', () => {
    const head = fromArray([1, 2, 3, 4, 5, 6, 7]);
    const original = nodesOf(head);
    const result = reverseKGroup(head, 3);
    const after = nodesOf(result);
    // Each node keeps its own value, and the order of the nodes themselves changes.
    expect(after).toEqual([2, 1, 0, 5, 4, 3, 6].map((i) => original[i]));
    expect(after.every((n, i) => n.val === [3, 2, 1, 6, 5, 4, 7][i])).toBe(true);
  });

  it('handles 200,000 nodes with k = 2 quickly (deep recursion would overflow)', () => {
    const a = range(200_000);
    const head = fromArray(a);
    const start = performance.now();
    const result = reverseKGroup(head, 2);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(toArray(result)).toEqual(refFromHead(a, 2));
  });

  it('handles 200,000 nodes with k = 1000 quickly', () => {
    const a = range(200_123);
    const start = performance.now();
    const result = reverseKGroup(fromArray(a), 1000);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(toArray(result)).toEqual(refFromHead(a, 1000));
  });

  it('keeps every node exactly once (no lost or duplicated nodes)', () => {
    const head = fromArray(range(1001));
    const before = new Set(nodesOf(head));
    const after = nodesOf(reverseKGroup(head, 7));
    expect(after.length).toBe(1001);
    expect(new Set(after).size).toBe(1001);
    for (const n of after) expect(before.has(n)).toBe(true);
  });
});

describe('L3 · groups counted from the tail', () => {
  it('leaves the short group at the front', () => {
    expect(toArray(reverseKGroupFromEnd(fromArray([1, 2, 3, 4, 5]), 2))).toEqual([1, 3, 2, 5, 4]);
    expect(toArray(reverseKGroupFromEnd(fromArray([1, 2, 3, 4, 5]), 3))).toEqual([1, 2, 5, 4, 3]);
  });

  it('is the same as L1 when the length is a multiple of k', () => {
    expect(toArray(reverseKGroupFromEnd(fromArray([1, 2, 3, 4, 5, 6]), 3))).toEqual([3, 2, 1, 6, 5, 4]);
  });

  it('edge cases: empty, k = 1, k larger than the list, invalid k', () => {
    expect(reverseKGroupFromEnd(null, 3)).toBeNull();
    expect(toArray(reverseKGroupFromEnd(fromArray([1, 2, 3]), 1))).toEqual([1, 2, 3]);
    expect(toArray(reverseKGroupFromEnd(fromArray([1, 2, 3]), 5))).toEqual([1, 2, 3]);
    expect(() => reverseKGroupFromEnd(fromArray([1]), 0)).toThrow(RangeError);
  });

  it('matches an array-based reference on random cases and reuses nodes', () => {
    const rnd = mulberry32(5050);
    for (let t = 0; t < 300; t++) {
      const a = Array.from({ length: Math.floor(rnd() * 25) }, () => Math.floor(rnd() * 21) - 10);
      const k = 1 + Math.floor(rnd() * 8);
      const head = fromArray(a);
      const before = new Set(nodesOf(head));
      const result = reverseKGroupFromEnd(head, k);
      expect(toArray(result)).toEqual(refFromEnd(a, k));
      for (const n of nodesOf(result)) expect(before.has(n)).toBe(true);
    }
  });

  it('handles 200,000 nodes quickly', () => {
    const a = range(200_001);
    const start = performance.now();
    const result = reverseKGroupFromEnd(fromArray(a), 4);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(toArray(result)).toEqual(refFromEnd(a, 4));
  });
});
