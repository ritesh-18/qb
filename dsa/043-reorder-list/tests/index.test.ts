import { describe, it, expect } from 'vitest';
import { ListNode, fromArray, toArray, reorderList, unreorderList } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute-force reference on arrays: take from the front and the back alternately.
function refReorder<T>(a: T[]): T[] {
  const out: T[] = [];
  let i = 0;
  let j = a.length - 1;
  while (i <= j) {
    out.push(a[i++]!);
    if (i <= j) out.push(a[j--]!);
  }
  return out;
}

function nodesOf(head: ListNode | null): ListNode[] {
  const out: ListNode[] = [];
  for (let n = head; n; n = n.next) out.push(n);
  return out;
}
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const randomArray = (rnd: () => number, len: number, maxAbs: number) =>
  Array.from({ length: len }, () => Math.floor(rnd() * (2 * maxAbs + 1)) - maxAbs);

function reordered(values: number[]): number[] {
  const head = fromArray(values);
  reorderList(head);
  return toArray(head);
}

describe('L1 · reorder front, back, front, back', () => {
  it('handles odd and even lengths', () => {
    expect(reordered([1, 2, 3, 4])).toEqual([1, 4, 2, 3]);
    expect(reordered([1, 2, 3, 4, 5])).toEqual([1, 5, 2, 4, 3]);
  });

  it('empty, one and two nodes are unchanged', () => {
    expect(() => reorderList(null)).not.toThrow();
    expect(reordered([8])).toEqual([8]);
    expect(reordered([1, 2])).toEqual([1, 2]);
    expect(reordered([1, 2, 3])).toEqual([1, 3, 2]);
  });

  it('works with duplicates and negative values', () => {
    expect(reordered([-1, -1, 0, 0, -1])).toEqual([-1, -1, -1, 0, 0]);
    expect(reordered([5, 5, 5, 5])).toEqual([5, 5, 5, 5]);
  });

  it('matches the array reference on 400 random lists', () => {
    const rnd = mulberry32(43);
    for (let t = 0; t < 400; t++) {
      const a = randomArray(rnd, Math.floor(rnd() * 30), 1_000_000);
      expect(reordered(a)).toEqual(refReorder(a));
    }
  });
});

describe('L2 · relink nodes in place, O(1) space', () => {
  it('moves nodes, not values', () => {
    const head = fromArray([1, 2, 3, 4, 5, 6]);
    const original = nodesOf(head);
    reorderList(head);
    expect(nodesOf(head)).toEqual(refReorder(original));
  });

  it('the last node ends the list (no cycle left behind)', () => {
    for (const n of [3, 4, 7, 8]) {
      const head = fromArray(range(n));
      reorderList(head);
      const nodes = nodesOf(head);
      expect(nodes.length).toBe(n);
      expect(nodes[n - 1]!.next).toBeNull();
    }
  });

  it('keeps every node exactly once on random lists', () => {
    const rnd = mulberry32(4343);
    for (let t = 0; t < 100; t++) {
      const head = fromArray(randomArray(rnd, Math.floor(rnd() * 50), 5));
      const before = nodesOf(head);
      reorderList(head);
      expect(nodesOf(head)).toEqual(refReorder(before));
    }
  });

  it('reorders 300,001 nodes quickly without recursion', () => {
    const a = range(300_001);
    const head = fromArray(a);
    const start = performance.now();
    reorderList(head);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(toArray(head)).toEqual(refReorder(a));
  });
});

describe('L3 · undo the reorder', () => {
  it('restores the original order for odd and even lengths', () => {
    let head = fromArray([1, 5, 2, 4, 3]);
    unreorderList(head);
    expect(toArray(head)).toEqual([1, 2, 3, 4, 5]);
    head = fromArray([1, 4, 2, 3]);
    unreorderList(head);
    expect(toArray(head)).toEqual([1, 2, 3, 4]);
  });

  it('empty, one, two and three nodes', () => {
    expect(() => unreorderList(null)).not.toThrow();
    for (const [input, expected] of [[[7], [7]], [[1, 2], [1, 2]], [[1, 3, 2], [1, 2, 3]]] as const) {
      const head = fromArray([...input]);
      unreorderList(head);
      expect(toArray(head)).toEqual(expected);
    }
  });

  it('round-trips random lists and returns the exact original nodes', () => {
    const rnd = mulberry32(434343);
    for (let t = 0; t < 300; t++) {
      const head = fromArray(randomArray(rnd, Math.floor(rnd() * 40), 9));
      const original = nodesOf(head);
      reorderList(head);
      unreorderList(head);
      expect(nodesOf(head)).toEqual(original);
      expect(original.length === 0 || original[original.length - 1]!.next === null).toBe(true);
    }
  });

  it('undoes a reorder of 300,000 nodes quickly', () => {
    const a = range(300_000);
    const head = fromArray(refReorder(a));
    const start = performance.now();
    unreorderList(head);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(toArray(head)).toEqual(a);
  });
});
