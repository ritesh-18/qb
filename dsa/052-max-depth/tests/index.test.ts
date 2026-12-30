import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, maxDepth, minDepth } from '../src/index';

// Seeded random numbers, so every run sees the same "random" trees.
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

function randInt(rng: () => number, lo: number, hi: number): number {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

// A random shape with n nodes: each new node walks down from the root, turning left or
// right at random, and takes the first empty slot it finds. valueOf(i) gives node i its value.
function randomTree(rng: () => number, n: number, valueOf: (i: number) => number): TreeNode | null {
  if (n <= 0) return null;
  const root = new TreeNode(valueOf(0));
  for (let i = 1; i < n; i++) {
    let cur = root;
    for (;;) {
      if (rng() < 0.5) {
        if (!cur.left) { cur.left = new TreeNode(valueOf(i)); break; }
        cur = cur.left;
      } else {
        if (!cur.right) { cur.right = new TreeNode(valueOf(i)); break; }
        cur = cur.right;
      }
    }
  }
  return root;
}

// n nodes in a line, each hanging off the given side of the one before. Node i gets valueOf(i).
function chain(n: number, side: 'left' | 'right' = 'left', valueOf: (i: number) => number = (i) => i + 1): TreeNode | null {
  if (n <= 0) return null;
  const root = new TreeNode(valueOf(0));
  let cur = root;
  for (let i = 1; i < n; i++) {
    const next = new TreeNode(valueOf(i));
    if (side === 'left') cur.left = next; else cur.right = next;
    cur = next;
  }
  return root;
}

// A perfect tree with the given number of levels (2^levels - 1 nodes), values 1, 2, 3... in level order.
function perfectTree(levels: number, valueOf: (i: number) => number = (i) => i + 1): TreeNode | null {
  return fromArray(Array.from({ length: 2 ** levels - 1 }, (_, i) => valueOf(i)));
}

// Brute-force references (recursive, fine for small trees).
function refMax(node: TreeNode | null): number {
  return node ? 1 + Math.max(refMax(node.left), refMax(node.right)) : 0;
}
function refMin(node: TreeNode | null): number {
  if (!node) return 0;
  if (!node.left) return 1 + refMin(node.right);
  if (!node.right) return 1 + refMin(node.left);
  return 1 + Math.min(refMin(node.left), refMin(node.right));
}

describe('L1 · maximum depth', () => {
  it('counts the nodes on the longest root-to-leaf path', () => {
    expect(maxDepth(fromArray([3, 9, 20, null, null, 15, 7]))).toBe(3);
    expect(maxDepth(fromArray([1, null, 2]))).toBe(2);
  });

  it('returns 0 for an empty tree and 1 for a single node', () => {
    expect(maxDepth(null)).toBe(0);
    expect(maxDepth(new TreeNode(-7))).toBe(1);
  });

  it('finds the deepest leaf even when it is not on the leftmost path', () => {
    // 1 → right 3 → left 4 → right 5
    expect(maxDepth(fromArray([1, 2, 3, null, null, 4, null, null, 5]))).toBe(4);
  });

  it('ignores values: duplicates and negatives do not matter', () => {
    expect(maxDepth(fromArray([0, 0, 0, 0, null, null, 0]))).toBe(3);
    expect(maxDepth(fromArray([-1, -2, -3, -4]))).toBe(3);
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rng = mulberry32(52);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rng, randInt(rng, 0, 80), () => randInt(rng, -100, 100));
      expect(maxDepth(root)).toBe(refMax(root));
    }
  });
});

describe('L2 · deep trees, no recursion', () => {
  it('measures a 100,000-node left chain quickly', () => {
    const root = chain(100_000, 'left');
    const start = performance.now();
    expect(maxDepth(root)).toBe(100_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('measures a 100,000-node right chain', () => {
    expect(maxDepth(chain(100_000, 'right'))).toBe(100_000);
  });

  it('measures a perfect tree of 262,143 nodes', () => {
    const root = perfectTree(18);
    const start = performance.now();
    expect(maxDepth(root)).toBe(18);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('finds a deep chain hanging off one leaf of a bushy tree', () => {
    const root = perfectTree(10);
    let leaf = root!;
    while (leaf.right) leaf = leaf.right;
    leaf.left = chain(60_000, 'right');
    expect(maxDepth(root)).toBe(10 + 60_000);
  });
});

describe('L3 · minimum depth', () => {
  it('counts the nodes on the shortest path to a leaf', () => {
    expect(minDepth(fromArray([3, 9, 20, null, null, 15, 7]))).toBe(2);
    expect(minDepth(fromArray([1, 2, 3, 4, 5, 6, 7]))).toBe(3);
  });

  it('a node with one child is not a leaf', () => {
    expect(minDepth(fromArray([2, null, 3, null, 4, null, 5, null, 6]))).toBe(5);
    expect(minDepth(fromArray([1, 2]))).toBe(2);
  });

  it('returns 0 for an empty tree and 1 for a single node', () => {
    expect(minDepth(null)).toBe(0);
    expect(minDepth(new TreeNode(0))).toBe(1);
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rng = mulberry32(520);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rng, randInt(rng, 0, 80), () => randInt(rng, -100, 100));
      expect(minDepth(root)).toBe(refMin(root));
    }
  });

  it('stops early: a shallow leaf next to a 100,000-node chain', () => {
    const root = new TreeNode(0, new TreeNode(1), chain(100_000, 'right'));
    const start = performance.now();
    expect(minDepth(root)).toBe(2);
    expect(performance.now() - start).toBeLessThan(500);
  });
});
