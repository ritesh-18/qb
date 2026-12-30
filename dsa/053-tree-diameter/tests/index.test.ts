import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, diameterOfBinaryTree, diameterPath } from '../src/index';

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

// Brute-force reference: compute the height from scratch at every node. O(n^2) on a chain, fine for small trees.
function refHeight(node: TreeNode | null): number {
  return node ? 1 + Math.max(refHeight(node.left), refHeight(node.right)) : 0;
}
function refDiameter(node: TreeNode | null): number {
  if (!node) return 0;
  return Math.max(refHeight(node.left) + refHeight(node.right), refDiameter(node.left), refDiameter(node.right));
}

// Checks that `path` is a real simple path in the tree (values must be unique) with `edges` edges.
function expectValidPath(root: TreeNode | null, path: number[], edges: number): void {
  const parent = new Map<number, number>();
  const stack: TreeNode[] = root ? [root] : [];
  while (stack.length > 0) {
    const n = stack.pop()!;
    for (const c of [n.left, n.right]) {
      if (c) { parent.set(c.val, n.val); stack.push(c); }
    }
  }
  expect(path.length).toBe(edges + 1);
  expect(new Set(path).size).toBe(path.length);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    expect(parent.get(a) === b || parent.get(b) === a).toBe(true);
  }
}

describe('L1 · diameter', () => {
  it('counts edges on the longest path in the classic example', () => {
    expect(diameterOfBinaryTree(fromArray([1, 2, 3, 4, 5]))).toBe(3); // 4 → 2 → 1 → 3
  });

  it('empty tree, single node and two nodes', () => {
    expect(diameterOfBinaryTree(null)).toBe(0);
    expect(diameterOfBinaryTree(new TreeNode(9))).toBe(0);
    expect(diameterOfBinaryTree(fromArray([1, 2]))).toBe(1);
  });

  it('finds a longest path that does not pass through the root', () => {
    // Root 1 has only a left child 2. Under 2 hang two chains of 3 nodes each.
    const two = new TreeNode(2, chain(3, 'left', (i) => 10 + i), chain(3, 'right', (i) => 20 + i));
    const root = new TreeNode(1, two, null);
    expect(diameterOfBinaryTree(root)).toBe(6);
  });

  it('ignores values (negatives and duplicates)', () => {
    expect(diameterOfBinaryTree(fromArray([-1, -1, -1, -1, -1, null, -1]))).toBe(4);
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rng = mulberry32(53);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rng, randInt(rng, 0, 70), () => randInt(rng, -20, 20));
      expect(diameterOfBinaryTree(root)).toBe(refDiameter(root));
    }
  });
});

describe('L2 · O(n), deep trees', () => {
  it('a 100,000-node chain has diameter 99,999, computed quickly', () => {
    const root = chain(100_000, 'right');
    const start = performance.now();
    expect(diameterOfBinaryTree(root)).toBe(99_999);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a "V" of two 50,000-node chains joined at the root', () => {
    const root = new TreeNode(0, chain(50_000, 'left'), chain(50_000, 'right'));
    expect(diameterOfBinaryTree(root)).toBe(100_000);
  });

  it('a perfect tree of 262,143 nodes (18 levels) has diameter 34', () => {
    const root = perfectTree(18);
    const start = performance.now();
    expect(diameterOfBinaryTree(root)).toBe(34);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a deep "V" hidden below a long single path', () => {
    const v = new TreeNode(0, chain(30_000, 'left'), chain(30_000, 'right'));
    const root = chain(40_000, 'left')!;
    let bottom = root;
    while (bottom.left) bottom = bottom.left;
    bottom.left = v; // path from the root end to a V arm is 40,000 + 30,000 edges
    expect(diameterOfBinaryTree(root)).toBe(70_000);
  });
});

describe('L3 · reconstruct the path', () => {
  it('returns a valid longest path for the classic example', () => {
    const root = fromArray([1, 2, 3, 4, 5]);
    const path = diameterPath(root);
    expectValidPath(root, path, 3);
    expect([path[0], path[path.length - 1]].sort()).toContain(3);
  });

  it('empty tree gives [] and a single node gives [value]', () => {
    expect(diameterPath(null)).toEqual([]);
    expect(diameterPath(new TreeNode(-4))).toEqual([-4]);
  });

  it('returns the off-root path when it is the longest', () => {
    const two = new TreeNode(2, chain(3, 'left', (i) => 10 + i), chain(3, 'right', (i) => 20 + i));
    const root = new TreeNode(1, two, null);
    const path = diameterPath(root);
    expectValidPath(root, path, 6);
    expect([...path].sort((a, b) => a - b)).toEqual([2, 10, 11, 12, 20, 21, 22]);
  });

  it('returns a valid longest path on 200 random trees', () => {
    const rng = mulberry32(530);
    for (let t = 0; t < 200; t++) {
      const root = randomTree(rng, randInt(rng, 1, 70), (i) => i);
      expectValidPath(root, diameterPath(root), refDiameter(root));
    }
  });

  it('handles a deep "V" of two 50,000-node chains', () => {
    const root = new TreeNode(-1, chain(50_000, 'left', (i) => i), chain(50_000, 'right', (i) => 100_000 + i));
    const path = diameterPath(root);
    expect(path.length).toBe(100_001);
    expect(path[50_000]).toBe(-1);
    expect([path[0], path[100_000]].sort((a, b) => a! - b!)).toEqual([49_999, 149_999]);
  });
});
