import { describe, it, expect } from 'vitest';
import { ListNode, fromArray, toArray, mergeTwoLists, sortList } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute-force reference: concatenate and sort.
const refMerge = (a: number[], b: number[]) => [...a, ...b].sort((x, y) => x - y);

function nodesOf(head: ListNode | null): ListNode[] {
  const out: ListNode[] = [];
  for (let n = head; n; n = n.next) out.push(n);
  return out;
}
const randomArray = (rnd: () => number, len: number, maxAbs: number) =>
  Array.from({ length: len }, () => Math.floor(rnd() * (2 * maxAbs + 1)) - maxAbs);
const sorted = (a: number[]) => [...a].sort((x, y) => x - y);

describe('L1 · merge two sorted lists', () => {
  it('merges two interleaving lists', () => {
    expect(toArray(mergeTwoLists(fromArray([1, 2, 4]), fromArray([1, 3, 4])))).toEqual([1, 1, 2, 3, 4, 4]);
  });

  it('handles empty inputs', () => {
    expect(mergeTwoLists(null, null)).toBeNull();
    expect(toArray(mergeTwoLists(null, fromArray([0])))).toEqual([0]);
    expect(toArray(mergeTwoLists(fromArray([-5, 5]), null))).toEqual([-5, 5]);
  });

  it('handles one list entirely before the other, and negative values', () => {
    expect(toArray(mergeTwoLists(fromArray([-9, -8, -7]), fromArray([1, 2])))).toEqual([-9, -8, -7, 1, 2]);
    expect(toArray(mergeTwoLists(fromArray([10, 20]), fromArray([-3, -2, -1])))).toEqual([-3, -2, -1, 10, 20]);
  });

  it('matches the concatenate-and-sort reference on 400 random cases', () => {
    const rnd = mulberry32(42);
    for (let t = 0; t < 400; t++) {
      const a = sorted(randomArray(rnd, Math.floor(rnd() * 15), 20));
      const b = sorted(randomArray(rnd, Math.floor(rnd() * 15), 20));
      expect(toArray(mergeTwoLists(fromArray(a), fromArray(b)))).toEqual(refMerge(a, b));
    }
  });
});

describe('L2 · reuse nodes, stable, iterative', () => {
  it('reuses every input node exactly once', () => {
    const a = fromArray([1, 3, 5, 7]);
    const b = fromArray([2, 4, 6]);
    const all = new Set([...nodesOf(a), ...nodesOf(b)]);
    const merged = nodesOf(mergeTwoLists(a, b));
    expect(merged.length).toBe(7);
    expect(new Set(merged).size).toBe(7);
    for (const n of merged) expect(all.has(n)).toBe(true);
  });

  it('puts nodes from the first list first when values are equal', () => {
    const a = fromArray([1, 2, 2]);
    const b = fromArray([2, 3]);
    const [a1, a2, a3] = nodesOf(a);
    const [b1, b2] = nodesOf(b);
    expect(nodesOf(mergeTwoLists(a, b))).toEqual([a1, a2, a3, b1, b2]);
  });

  it('all-equal values keep both lists in order', () => {
    const a = fromArray([7, 7, 7]);
    const b = fromArray([7, 7]);
    const expected = [...nodesOf(a), ...nodesOf(b)];
    expect(nodesOf(mergeTwoLists(a, b))).toEqual(expected);
  });

  it('merges 200,000 + 200,000 nodes quickly without overflowing the stack', () => {
    const evens = Array.from({ length: 200_000 }, (_, i) => 2 * i);
    const odds = Array.from({ length: 200_000 }, (_, i) => 2 * i + 1);
    const a = fromArray(evens);
    const b = fromArray(odds);
    const start = performance.now();
    const merged = mergeTwoLists(a, b);
    expect(performance.now() - start).toBeLessThan(1500);
    const out = toArray(merged);
    expect(out.length).toBe(400_000);
    expect(out[0]).toBe(0);
    expect(out[399_999]).toBe(399_999);
    expect(out.every((v, i) => v === i)).toBe(true);
  });
});

describe('L3 · sort a linked list', () => {
  it('sorts small lists', () => {
    expect(toArray(sortList(fromArray([4, 2, 1, 3])))).toEqual([1, 2, 3, 4]);
    expect(toArray(sortList(fromArray([-1, 5, 3, 4, 0])))).toEqual([-1, 0, 3, 4, 5]);
  });

  it('handles empty, one node, already sorted, reversed and all equal', () => {
    expect(sortList(null)).toBeNull();
    expect(toArray(sortList(fromArray([9])))).toEqual([9]);
    expect(toArray(sortList(fromArray([1, 2, 3])))).toEqual([1, 2, 3]);
    expect(toArray(sortList(fromArray([3, 2, 1])))).toEqual([1, 2, 3]);
    expect(toArray(sortList(fromArray([4, 4, 4, 4])))).toEqual([4, 4, 4, 4]);
  });

  it('is stable and reuses nodes', () => {
    const rnd = mulberry32(4242);
    for (let t = 0; t < 100; t++) {
      const head = fromArray(randomArray(rnd, Math.floor(rnd() * 40), 3));
      const before = nodesOf(head);
      const after = nodesOf(sortList(head));
      expect(new Set(after)).toEqual(new Set(before));
      // Equal values must keep their original relative order.
      const expected = [...before].sort((x, y) => x.val - y.val); // Array.prototype.sort is stable
      expect(after).toEqual(expected);
    }
  });

  it('matches the reference on random lists with large values', () => {
    const rnd = mulberry32(424242);
    for (let t = 0; t < 200; t++) {
      const a = randomArray(rnd, Math.floor(rnd() * 60), 2_000_000_000);
      expect(toArray(sortList(fromArray(a)))).toEqual(sorted(a));
    }
  });

  it('sorts 200,000 random nodes in O(n log n)', () => {
    const rnd = mulberry32(7);
    const a = randomArray(rnd, 200_000, 1_000_000);
    const head = fromArray(a);
    const start = performance.now();
    const result = sortList(head);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(toArray(result)).toEqual(sorted(a));
  });
});
