import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, maxPathSum, maxPathNodes } from '../src/index';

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

function randomTree(rand: () => number, n: number, lo: number, hi: number): TreeNode | null {
  if (n === 0) return null;
  const leftSize = Math.floor(rand() * n);
  const node = new TreeNode(lo + Math.floor(rand() * (hi - lo + 1)));
  node.left = randomTree(rand, leftSize, lo, hi);
  node.right = randomTree(rand, n - 1 - leftSize, lo, hi);
  return node;
}

function allNodes(root: TreeNode | null): TreeNode[] {
  const out: TreeNode[] = [];
  const stack = root ? [root] : [];
  while (stack.length) {
    const n = stack.pop()!;
    out.push(n);
    if (n.left) stack.push(n.left);
    if (n.right) stack.push(n.right);
  }
  return out;
}

function neighbours(root: TreeNode | null): Map<TreeNode, TreeNode[]> {
  const adj = new Map<TreeNode, TreeNode[]>();
  for (const n of allNodes(root)) adj.set(n, []);
  for (const n of allNodes(root)) {
    for (const c of [n.left, n.right]) {
      if (c) {
        adj.get(n)!.push(c);
        adj.get(c)!.push(n);
      }
    }
  }
  return adj;
}

// Brute-force reference: from every node, walk to every other node and keep the best path sum. O(n²).
function bruteMax(root: TreeNode | null): number {
  const adj = neighbours(root);
  let best = -Infinity;
  for (const start of adj.keys()) {
    const stack: [TreeNode, TreeNode | null, number][] = [[start, null, start.val]];
    while (stack.length) {
      const [n, from, sum] = stack.pop()!;
      best = Math.max(best, sum);
      for (const m of adj.get(n)!) if (m !== from) stack.push([m, n, sum + m.val]);
    }
  }
  return best;
}

/** Checks that `path` is a real path in the tree: no repeats, each step goes to a parent or child. Returns its sum. */
function checkPath(root: TreeNode | null, path: TreeNode[]): number {
  const adj = neighbours(root);
  expect(path.length).toBeGreaterThan(0);
  expect(new Set(path).size).toBe(path.length);
  for (let i = 0; i + 1 < path.length; i++) {
    expect(adj.get(path[i]!)?.includes(path[i + 1]!)).toBe(true);
  }
  return path.reduce((s, n) => s + n.val, 0);
}

function deepTree(n: number, valueAt: (i: number) => number, side: (i: number) => 'left' | 'right'): TreeNode {
  const root = new TreeNode(valueAt(0));
  let cur = root;
  for (let i = 1; i < n; i++) {
    const next = new TreeNode(valueAt(i));
    cur[side(i)] = next;
    cur = next;
  }
  return root;
}

describe('L1 · maximum path sum', () => {
  it('handles a single node, including a negative one', () => {
    expect(maxPathSum(fromArray([7]))).toBe(7);
    expect(maxPathSum(fromArray([-3]))).toBe(-3);
  });

  it('solves the standard examples', () => {
    expect(maxPathSum(fromArray([1, 2, 3]))).toBe(6);
    expect(maxPathSum(fromArray([-10, 9, 20, null, null, 15, 7]))).toBe(42);
  });

  it('returns the largest single value when every value is negative', () => {
    expect(maxPathSum(fromArray([-2, -1, -3]))).toBe(-1);
    expect(maxPathSum(fromArray([-5, -5, -5, -5, -5]))).toBe(-5);
  });

  it('does not let a path fork (a path can bend only once)', () => {
    // Best is 5 → 2 → 1 → 3 = 11. Taking 4, 2, 5 and also 1 → 3 (sum 15) would be a fork, not a path.
    expect(maxPathSum(fromArray([1, 2, 3, 4, 5]))).toBe(11);
    expect(maxPathSum(fromArray([10, 2, 10, 20, 1, null, -25, null, null, null, null, 3, 4]))).toBe(42);
  });

  it('handles large values', () => {
    expect(maxPathSum(fromArray([1e9, 1e9, -1e9, 1e9]))).toBe(3e9);
  });

  it('throws RangeError for an empty tree', () => {
    expect(() => maxPathSum(null)).toThrow(RangeError);
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rand = mulberry32(64);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rand, 1 + Math.floor(rand() * 15), -20, 20);
      expect(maxPathSum(root)).toBe(bruteMax(root));
    }
  });
});

describe('L2 · O(n), no recursion', () => {
  it('handles a 100,000-deep chain of ones', () => {
    expect(maxPathSum(deepTree(100_000, () => 1, () => 'left'))).toBe(100_000);
  });

  it('handles a 100,000-deep zigzag with mixed signs', () => {
    // Values 2, -1, 2, -1, ... The best path runs from the first 2 to the last 2:
    // 50,000 twos and 49,999 minus-ones.
    const n = 100_000;
    const root = deepTree(n, (i) => (i % 2 === 0 ? 2 : -1), (i) => (i % 2 === 0 ? 'left' : 'right'));
    expect(maxPathSum(root)).toBe(50_001);
  });

  it('handles a 100,000-deep chain where only the middle is worth taking', () => {
    const root = deepTree(100_000, (i) => (i >= 40_000 && i < 40_010 ? 100 : -1), () => 'right');
    expect(maxPathSum(root)).toBe(1000);
  });

  it('solves a random 200,000-node tree quickly', () => {
    const root = randomTree(mulberry32(5), 200_000, -1000, 1000);
    const start = performance.now();
    const result = maxPathSum(root);
    expect(performance.now() - start).toBeLessThan(1500);
    // Sanity checks: at least as good as the best single node, and at most the sum of all positives.
    const vals = allNodes(root).map((n) => n.val);
    expect(result).toBeGreaterThanOrEqual(vals.reduce((a, b) => Math.max(a, b), -Infinity));
    expect(result).toBeLessThanOrEqual(vals.filter((v) => v > 0).reduce((a, b) => a + b, 0));
  });
});

describe('L3 · return the path itself', () => {
  it('returns the single node for a one-node tree', () => {
    const root = fromArray([-8]);
    expect(maxPathNodes(root)).toEqual([root]);
  });

  it('returns 15 → 20 → 7 (in either direction) for the standard example', () => {
    const root = fromArray([-10, 9, 20, null, null, 15, 7]);
    const vals = maxPathNodes(root).map((n) => n.val);
    expect([[15, 20, 7], [7, 20, 15]]).toContainEqual(vals);
  });

  it('returns the best single node when everything is negative', () => {
    const root = fromArray([-2, -1, -3]);
    expect(maxPathNodes(root).map((n) => n.val)).toEqual([-1]);
  });

  it('throws RangeError for an empty tree', () => {
    expect(() => maxPathNodes(null)).toThrow(RangeError);
  });

  it('returns a valid path with the best sum on 300 random trees', () => {
    const rand = mulberry32(6464);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rand, 1 + Math.floor(rand() * 15), -20, 20);
      expect(checkPath(root, maxPathNodes(root))).toBe(bruteMax(root));
    }
  });

  it('returns the whole 100,000-node chain when every value is positive', () => {
    const root = deepTree(100_000, () => 1, (i) => (i % 2 === 0 ? 'left' : 'right'));
    expect(maxPathNodes(root)).toHaveLength(100_000);
  });
});
