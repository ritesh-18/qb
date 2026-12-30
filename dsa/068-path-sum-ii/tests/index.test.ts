import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, pathSum, countPathSums } from '../src/index';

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

// Brute-force references.
function brutePaths(root: TreeNode | null, target: number): number[][] {
  const out: number[][] = [];
  const go = (n: TreeNode | null, path: number[]) => {
    if (!n) return;
    const p = [...path, n.val];
    if (!n.left && !n.right) {
      if (p.reduce((a, b) => a + b, 0) === target) out.push(p);
      return;
    }
    go(n.left, p);
    go(n.right, p);
  };
  go(root, []);
  return out;
}

function bruteCount(root: TreeNode | null, target: number): number {
  if (!root) return 0;
  const from = (n: TreeNode | null, sum: number): number =>
    n ? (sum + n.val === target ? 1 : 0) + from(n.left, sum + n.val) + from(n.right, sum + n.val) : 0;
  return from(root, 0) + bruteCount(root.left, target) + bruteCount(root.right, target);
}

function chain(n: number, valueAt: (i: number) => number): TreeNode {
  const root = new TreeNode(valueAt(0));
  let cur = root;
  for (let i = 1; i < n; i++) {
    cur.right = new TreeNode(valueAt(i));
    cur = cur.right;
  }
  return root;
}

const EXAMPLE = [5, 4, 8, 11, null, 13, 4, 7, 2, null, null, 5, 1];

describe('L1 · all root-to-leaf paths with a given sum', () => {
  it('solves the standard example, in left-to-right order', () => {
    expect(pathSum(fromArray(EXAMPLE), 22)).toEqual([
      [5, 4, 11, 2],
      [5, 8, 4, 5],
    ]);
  });

  it('returns [] for an empty tree, even when the target is 0', () => {
    expect(pathSum(null, 0)).toEqual([]);
  });

  it('handles a single node', () => {
    expect(pathSum(fromArray([-3]), -3)).toEqual([[-3]]);
    expect(pathSum(fromArray([-3]), 3)).toEqual([]);
  });

  it('only counts paths that end at a leaf', () => {
    // 1 → 2 sums to 3, but 2 is not a leaf.
    expect(pathSum(fromArray([1, 2, null, 3]), 3)).toEqual([]);
    expect(pathSum(fromArray([1, 2, null, 3]), 6)).toEqual([[1, 2, 3]]);
  });

  it('handles negatives, zeros and repeated values', () => {
    expect(pathSum(fromArray([0, 1, 1]), 1)).toEqual([[0, 1], [0, 1]]);
    expect(pathSum(fromArray([-2, null, -3]), -5)).toEqual([[-2, -3]]);
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rand = mulberry32(68);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rand, Math.floor(rand() * 20), -3, 3);
      const target = Math.floor(rand() * 9) - 4;
      expect(pathSum(root, target)).toEqual(brutePaths(root, target));
    }
  });
});

describe('L2 · O(n + output), no recursion', () => {
  it('returns a single 100,000-node path', () => {
    const out = pathSum(chain(100_000, () => 0), 0);
    expect(out).toHaveLength(1);
    expect(out[0]).toHaveLength(100_000);
  });

  it('returns [] for a 100,000-deep chain that does not match', () => {
    expect(pathSum(chain(100_000, () => 1), 99_999)).toEqual([]);
  });

  it('only copies the path when a leaf matches (a 200,000-node comb)', () => {
    // A right spine of 100,000 ones; each spine node except the last has a left leaf with value 0.
    // Leaf paths have sums 1, 2, ..., 100,000; only the full spine reaches 100,000.
    const n = 100_000;
    const root = new TreeNode(1);
    let cur = root;
    for (let i = 1; i < n; i++) {
      cur.left = new TreeNode(0);
      cur.right = new TreeNode(1);
      cur = cur.right;
    }
    const start = performance.now();
    const out = pathSum(root, n);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out).toHaveLength(1);
    expect(out[0]).toHaveLength(n);
  });

  it('returns every path in a complete tree of zeros', () => {
    const root = fromArray(new Array(2 ** 12 - 1).fill(0)); // 2,048 leaves
    const out = pathSum(root, 0);
    expect(out).toHaveLength(2048);
    expect(out.every((p) => p.length === 12)).toBe(true);
  });
});

describe('L3 · count downward paths with a given sum (any start, any end)', () => {
  it('solves the standard example', () => {
    expect(countPathSums(fromArray([10, 5, -3, 3, 2, null, 11, 3, -2, null, 1]), 8)).toBe(3);
    expect(countPathSums(fromArray(EXAMPLE), 22)).toBe(3);
  });

  it('handles empty, single-node and zero cases', () => {
    expect(countPathSums(null, 0)).toBe(0);
    expect(countPathSums(fromArray([5]), 5)).toBe(1);
    expect(countPathSums(fromArray([0, 0]), 0)).toBe(3); // [0], [0], [0, 0]
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rand = mulberry32(6868);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rand, Math.floor(rand() * 25), -4, 4);
      const target = Math.floor(rand() * 9) - 4;
      expect(countPathSums(root, target)).toBe(bruteCount(root, target));
    }
  });

  it('counts n(n+1)/2 paths in a 100,000-deep chain of zeros, quickly', () => {
    const start = performance.now();
    expect(countPathSums(chain(100_000, () => 0), 0)).toBe(5_000_050_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('handles large values without losing precision', () => {
    expect(countPathSums(fromArray([1e12, -1e12, 1e12]), 0)).toBe(1);
  });
});
