import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, isValidBST, largestBSTSubtree } from '../src/index';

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

/** Random shape, filled in-order with increasing values (a valid BST), then maybe one value is broken. */
function randomMaybeBST(rand: () => number, n: number): TreeNode | null {
  const nodes: TreeNode[] = [];
  const shape = (size: number): TreeNode | null => {
    if (size === 0) return null;
    const leftSize = Math.floor(rand() * size);
    const node = new TreeNode(0);
    node.left = shape(leftSize);
    nodes.push(node); // in-order position
    node.right = shape(size - 1 - leftSize);
    return node;
  };
  const root = shape(n);
  let v = -20;
  for (const node of nodes) {
    v += Math.floor(rand() * 3) + 1;
    node.val = v;
  }
  if (nodes.length > 0 && rand() < 0.5) {
    nodes[Math.floor(rand() * nodes.length)]!.val = Math.floor(rand() * 60) - 30;
  }
  return root;
}

function values(node: TreeNode | null): number[] {
  return node === null ? [] : [...values(node.left), node.val, ...values(node.right)];
}

// Brute-force reference: every value on the left < node < every value on the right, at every node.
function bruteIsBST(node: TreeNode | null): boolean {
  if (node === null) return true;
  return (
    values(node.left).every((v) => v < node.val) &&
    values(node.right).every((v) => v > node.val) &&
    bruteIsBST(node.left) &&
    bruteIsBST(node.right)
  );
}

function bruteLargest(node: TreeNode | null): number {
  if (node === null) return 0;
  if (bruteIsBST(node)) return values(node).length;
  return Math.max(bruteLargest(node.left), bruteLargest(node.right));
}

function chain(n: number, side: 'left' | 'right', valueAt: (i: number) => number): TreeNode {
  const root = new TreeNode(valueAt(0));
  let cur = root;
  for (let i = 1; i < n; i++) {
    const next = new TreeNode(valueAt(i));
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

describe('L1 · validate a BST', () => {
  it('handles the empty tree and a single node', () => {
    expect(isValidBST(null)).toBe(true);
    expect(isValidBST(fromArray([42]))).toBe(true);
  });

  it('accepts a simple valid BST and rejects a simple invalid one', () => {
    expect(isValidBST(fromArray([2, 1, 3]))).toBe(true);
    expect(isValidBST(fromArray([5, 1, 4, null, null, 3, 6]))).toBe(false);
  });

  it('checks the whole subtree, not just the direct children', () => {
    // 3 sits in the right subtree of 5, so it must be greater than 5.
    expect(isValidBST(fromArray([5, 4, 6, null, null, 3, 7]))).toBe(false);
    expect(isValidBST(fromArray([10, 5, 15, null, 11]))).toBe(false);
  });

  it('rejects duplicates (the BST must be strict)', () => {
    expect(isValidBST(fromArray([2, 2, 2]))).toBe(false);
    expect(isValidBST(fromArray([1, 1]))).toBe(false);
    expect(isValidBST(fromArray([1, null, 1]))).toBe(false);
  });

  it('handles negative and extreme values without sentinel bugs', () => {
    expect(isValidBST(fromArray([0, -2147483648, 2147483647]))).toBe(true);
    expect(isValidBST(fromArray([Number.MIN_SAFE_INTEGER]))).toBe(true);
    expect(isValidBST(fromArray([Number.MIN_SAFE_INTEGER, null, Number.MAX_SAFE_INTEGER]))).toBe(true);
    expect(isValidBST(fromArray([-1, -2, 0, -3]))).toBe(true);
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rand = mulberry32(61);
    for (let t = 0; t < 300; t++) {
      const root = randomMaybeBST(rand, Math.floor(rand() * 12));
      expect(isValidBST(root)).toBe(bruteIsBST(root));
    }
  });
});

describe('L2 · O(n), no recursion', () => {
  it('handles a 100,000-deep right chain', () => {
    expect(isValidBST(chain(100_000, 'right', (i) => i))).toBe(true);
  });

  it('handles a 100,000-deep left chain', () => {
    expect(isValidBST(chain(100_000, 'left', (i) => -i))).toBe(true);
  });

  it('finds a single violation at the bottom of a deep chain', () => {
    expect(isValidBST(chain(100_000, 'right', (i) => (i === 99_999 ? 5 : i)))).toBe(false);
  });

  it('checks a balanced 300,000-node BST quickly', () => {
    const root = balanced(1, 300_000);
    const start = performance.now();
    expect(isValidBST(root)).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · largest BST subtree', () => {
  it('returns 0 for an empty tree and 1 for a single node', () => {
    expect(largestBSTSubtree(null)).toBe(0);
    expect(largestBSTSubtree(fromArray([7]))).toBe(1);
  });

  it('returns the whole size when the tree is a BST', () => {
    expect(largestBSTSubtree(fromArray([4, 2, 6, 1, 3, 5, 7]))).toBe(7);
  });

  it('finds the largest valid subtree inside an invalid tree', () => {
    expect(largestBSTSubtree(fromArray([10, 5, 15, 1, 8, null, 7]))).toBe(3);
    expect(largestBSTSubtree(fromArray([1, 1, 1]))).toBe(1);
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rand = mulberry32(6161);
    for (let t = 0; t < 300; t++) {
      const root = randomMaybeBST(rand, Math.floor(rand() * 14));
      expect(largestBSTSubtree(root)).toBe(bruteLargest(root));
    }
  });
});
