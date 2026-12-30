import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, goodNodes, goodNodesWithK } from '../src/index';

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

// Brute-force reference: keep the whole path and scan it at every node. O(n * h).
function refGoodWithK(root: TreeNode | null, k: number): number {
  const path: number[] = [];
  let count = 0;
  const visit = (n: TreeNode | null): void => {
    if (!n) return;
    if (path.filter((v) => v > n.val).length <= k) count++;
    path.push(n.val);
    visit(n.left);
    visit(n.right);
    path.pop();
  };
  visit(root);
  return count;
}

describe('L1 · count good nodes', () => {
  it('the classic examples', () => {
    expect(goodNodes(fromArray([3, 1, 4, 3, null, 1, 5]))).toBe(4); // 3, 4, 3 (left-left), 5
    expect(goodNodes(fromArray([3, 3, null, 4, 2]))).toBe(3); // 3, 3, 4
  });

  it('empty tree is 0, a single node is 1', () => {
    expect(goodNodes(null)).toBe(0);
    expect(goodNodes(new TreeNode(-10_000))).toBe(1);
  });

  it('equal values count as good (>=, not >)', () => {
    expect(goodNodes(fromArray([5, 5, 5, 5, 5]))).toBe(5);
  });

  it('works with negative values', () => {
    expect(goodNodes(fromArray([-1, -2, 0, -1, -3, -5, 1]))).toBe(4); // -1 (root), -1 (under -2), 0 and 1
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rng = mulberry32(60);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rng, randInt(rng, 0, 80), () => randInt(rng, -10, 10));
      expect(goodNodes(root)).toBe(refGoodWithK(root, 0));
    }
  });
});

describe('L2 · O(n), deep trees', () => {
  it('an increasing 100,000-node chain: every node is good', () => {
    const root = chain(100_000, 'left', (i) => i);
    const start = performance.now();
    expect(goodNodes(root)).toBe(100_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a decreasing 100,000-node chain: only the root is good', () => {
    expect(goodNodes(chain(100_000, 'right', (i) => -i))).toBe(1);
  });

  it('a perfect tree of 262,143 nodes with values equal to their depth', () => {
    const root = perfectTree(18, (i) => Math.floor(Math.log2(i + 1)));
    const start = performance.now();
    expect(goodNodes(root)).toBe(262_143);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a large maximum near the top hides everything below it', () => {
    const root = new TreeNode(0, new TreeNode(Number.MAX_SAFE_INTEGER, chain(50_000, 'left', (i) => i)), chain(50_000, 'right', (i) => i));
    expect(goodNodes(root)).toBe(1 + 1 + 50_000);
  });
});

describe('L3 · good with up to k greater ancestors', () => {
  it('k = 0 is the original problem', () => {
    expect(goodNodesWithK(fromArray([3, 1, 4, 3, null, 1, 5]), 0)).toBe(4);
  });

  it('a hand-checked example with k = 1', () => {
    // Root 3: good. Its left child 1: one greater ancestor (3), good with k = 1.
    // The 3 below that: no greater ancestors, good. 4: good. 5: good.
    // The 1 under 4: two greater ancestors (3 and 4), not good. Total 5.
    expect(goodNodesWithK(fromArray([3, 1, 4, 3, null, 1, 5]), 1)).toBe(5);
  });

  it('rejects a negative or fractional k', () => {
    expect(() => goodNodesWithK(fromArray([1]), -1)).toThrow(RangeError);
    expect(() => goodNodesWithK(fromArray([1]), 0.5)).toThrow(RangeError);
  });

  it('empty tree is 0; a large k makes every node good', () => {
    expect(goodNodesWithK(null, 3)).toBe(0);
    expect(goodNodesWithK(fromArray([9, 8, 7, 6, 5, 4, 3]), 100)).toBe(7);
  });

  it('a decreasing chain: node i has i greater ancestors', () => {
    const root = chain(2_000, 'left', (i) => -i);
    expect(goodNodesWithK(root, 5)).toBe(6);
    expect(goodNodesWithK(root, 1_999)).toBe(2_000);
  });

  it('matches a brute-force reference on 300 random trees and k from 0 to 4', () => {
    const rng = mulberry32(600);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rng, randInt(rng, 0, 60), () => randInt(rng, -6, 6));
      const k = randInt(rng, 0, 4);
      expect(goodNodesWithK(root, k)).toBe(refGoodWithK(root, k));
    }
  });

  it('O(n log n): a decreasing 100,000-node chain with k = 50,000', () => {
    const root = chain(100_000, 'right', (i) => -i);
    const start = performance.now();
    expect(goodNodesWithK(root, 50_000)).toBe(50_001);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
