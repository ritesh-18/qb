import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, kthSmallest, OrderStatisticTree } from '../src/index';

// ── test helpers ──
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

/** Builds a BST by inserting values in the given order (no balancing). */
function bstFrom(vals: number[]): TreeNode | null {
  let root: TreeNode | null = null;
  for (const v of vals) {
    const node = new TreeNode(v);
    if (root === null) { root = node; continue; }
    let cur: TreeNode = root;
    for (;;) {
      if (v < cur.val) { if (cur.left) cur = cur.left; else { cur.left = node; break; } }
      else { if (cur.right) cur = cur.right; else { cur.right = node; break; } }
    }
  }
  return root;
}

/** A chain where every node hangs on one side. Built directly, in O(n). */
function chain(vals: number[], side: 'left' | 'right'): TreeNode {
  const root = new TreeNode(vals[0]!);
  let cur = root;
  for (let i = 1; i < vals.length; i++) {
    const next = new TreeNode(vals[i]!);
    cur[side] = next;
    cur = next;
  }
  return root;
}

function balanced(lo: number, hi: number): TreeNode | null {
  if (lo > hi) return null;
  const mid = (lo + hi) >> 1;
  return new TreeNode(mid, balanced(lo, mid - 1), balanced(mid + 1, hi));
}

function distinctRandom(rand: () => number, n: number, range: number): number[] {
  const set = new Set<number>();
  while (set.size < n) set.add(Math.floor(rand() * range) - Math.floor(range / 2));
  return [...set];
}

describe('L1 · kth smallest in a BST', () => {
  it('works on a single node', () => {
    expect(kthSmallest(fromArray([7]), 1)).toBe(7);
  });

  it('works on the small examples', () => {
    const a = fromArray([3, 1, 4, null, 2]);
    expect([1, 2, 3, 4].map((k) => kthSmallest(a, k))).toEqual([1, 2, 3, 4]);
    expect(kthSmallest(fromArray([5, 3, 6, 2, 4, null, null, 1]), 3)).toBe(3);
  });

  it('handles negative and large values', () => {
    const root = fromArray([0, -1_000_000_000, Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER]);
    expect(kthSmallest(root, 1)).toBe(Number.MIN_SAFE_INTEGER);
    expect(kthSmallest(root, 4)).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('throws RangeError for k out of range or not an integer', () => {
    const root = fromArray([2, 1, 3]);
    expect(() => kthSmallest(root, 0)).toThrow(RangeError);
    expect(() => kthSmallest(root, 4)).toThrow(RangeError);
    expect(() => kthSmallest(root, 1.5)).toThrow(RangeError);
    expect(() => kthSmallest(null, 1)).toThrow(RangeError);
  });

  it('matches the sorted values on 100 random BSTs', () => {
    const rand = mulberry32(62);
    for (let t = 0; t < 100; t++) {
      const vals = distinctRandom(rand, 1 + Math.floor(rand() * 30), 200);
      const root = bstFrom(vals);
      const sorted = [...vals].sort((x, y) => x - y);
      for (let k = 1; k <= sorted.length; k++) expect(kthSmallest(root, k)).toBe(sorted[k - 1]);
    }
  });
});

describe('L2 · O(h + k), no recursion', () => {
  it('answers 20,000 small-k queries on a 200,000-node tree quickly (stops early)', () => {
    const root = balanced(1, 200_000);
    const start = performance.now();
    let sum = 0;
    for (let q = 0; q < 20_000; q++) sum += kthSmallest(root, (q % 50) + 1);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(sum).toBe(400 * (50 * 51) / 2);
  });

  it('handles a 100,000-deep left chain with k = 1', () => {
    const vals = Array.from({ length: 100_000 }, (_, i) => 100_000 - i); // descending → left chain
    expect(kthSmallest(chain(vals, 'left'), 1)).toBe(1);
  });

  it('handles a 100,000-deep left chain with k = n', () => {
    const vals = Array.from({ length: 100_000 }, (_, i) => 100_000 - i);
    expect(kthSmallest(chain(vals, 'left'), 100_000)).toBe(100_000);
  });

  it('handles a 100,000-deep right chain', () => {
    const vals = Array.from({ length: 100_000 }, (_, i) => i);
    const root = chain(vals, 'right');
    expect(kthSmallest(root, 1)).toBe(0);
    expect(kthSmallest(root, 77_777)).toBe(77_776);
  });
});

describe('L3 · order-statistic tree (inserts and deletes)', () => {
  it('inserts, ignores duplicates and tracks size', () => {
    const t = new OrderStatisticTree();
    expect(t.size).toBe(0);
    expect(t.insert(5)).toBe(true);
    expect(t.insert(3)).toBe(true);
    expect(t.insert(5)).toBe(false);
    expect(t.size).toBe(2);
    expect(t.kthSmallest(1)).toBe(3);
    expect(t.kthSmallest(2)).toBe(5);
  });

  it('deletes leaves, single-child nodes and two-child nodes', () => {
    const t = new OrderStatisticTree([50, 30, 70, 20, 40, 60, 80, 65]);
    expect(t.delete(20)).toBe(true); // leaf
    expect(t.delete(60)).toBe(true); // one child
    expect(t.delete(50)).toBe(true); // two children (the root)
    expect(t.delete(999)).toBe(false);
    expect(t.size).toBe(5);
    expect([1, 2, 3, 4, 5].map((k) => t.kthSmallest(k))).toEqual([30, 40, 65, 70, 80]);
  });

  it('throws RangeError for k out of range', () => {
    const t = new OrderStatisticTree([1, 2, 3]);
    expect(() => t.kthSmallest(0)).toThrow(RangeError);
    expect(() => t.kthSmallest(4)).toThrow(RangeError);
    expect(() => new OrderStatisticTree().kthSmallest(1)).toThrow(RangeError);
  });

  it('matches a sorted-array reference under 2,000 random operations', () => {
    const rand = mulberry32(6262);
    const t = new OrderStatisticTree();
    const ref = new Set<number>();
    for (let i = 0; i < 2_000; i++) {
      const v = Math.floor(rand() * 300) - 150;
      const op = rand();
      if (op < 0.5) {
        expect(t.insert(v)).toBe(!ref.has(v));
        ref.add(v);
      } else if (op < 0.8) {
        expect(t.delete(v)).toBe(ref.has(v));
        ref.delete(v);
      } else if (ref.size > 0) {
        const sorted = [...ref].sort((x, y) => x - y);
        const k = 1 + Math.floor(rand() * sorted.length);
        expect(t.kthSmallest(k)).toBe(sorted[k - 1]);
      }
      expect(t.size).toBe(ref.size);
    }
  });

  it('handles 50,000 random inserts and 50,000 queries quickly', () => {
    const rand = mulberry32(99);
    const t = new OrderStatisticTree();
    const start = performance.now();
    for (let i = 0; i < 50_000; i++) t.insert(Math.floor(rand() * 1e9));
    let ok = true;
    let prev = -Infinity;
    for (let k = 1; k <= t.size; k++) {
      const v = t.kthSmallest(k);
      if (v <= prev) ok = false;
      prev = v;
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(ok).toBe(true);
  });
});
