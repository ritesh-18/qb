import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, toArray, buildTree, buildTreeFromPostIn } from '../src/index';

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

/** Random shape with distinct values (a shuffled range, so negatives are included). */
function randomTree(rand: () => number, n: number): TreeNode | null {
  const vals = Array.from({ length: n }, (_, i) => i - Math.floor(n / 2));
  for (let i = vals.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [vals[i], vals[j]] = [vals[j]!, vals[i]!];
  }
  let next = 0;
  const build = (size: number): TreeNode | null => {
    if (size === 0) return null;
    const leftSize = Math.floor(rand() * size);
    const node = new TreeNode(vals[next++]!);
    node.left = build(leftSize);
    node.right = build(size - 1 - leftSize);
    return node;
  };
  return build(n);
}

// Iterative traversals, so deep trees are fine.
function preorderOf(root: TreeNode | null): number[] {
  const out: number[] = [];
  const stack: TreeNode[] = root ? [root] : [];
  while (stack.length) {
    const n = stack.pop()!;
    out.push(n.val);
    if (n.right) stack.push(n.right);
    if (n.left) stack.push(n.left);
  }
  return out;
}
function inorderOf(root: TreeNode | null): number[] {
  const out: number[] = [];
  const stack: TreeNode[] = [];
  let n = root;
  while (n || stack.length) {
    while (n) { stack.push(n); n = n.left; }
    n = stack.pop()!;
    out.push(n.val);
    n = n.right;
  }
  return out;
}
function postorderOf(root: TreeNode | null): number[] {
  // reverse of (node, right, left)
  const out: number[] = [];
  const stack: TreeNode[] = root ? [root] : [];
  while (stack.length) {
    const n = stack.pop()!;
    out.push(n.val);
    if (n.left) stack.push(n.left);
    if (n.right) stack.push(n.right);
  }
  return out.reverse();
}

/** A deep tree: each node gets one child, on a side chosen by `side(i)`. */
function deepTree(n: number, side: (i: number) => 'left' | 'right'): TreeNode {
  const root = new TreeNode(0);
  let cur = root;
  for (let i = 1; i < n; i++) {
    const next = new TreeNode(i);
    cur[side(i)] = next;
    cur = next;
  }
  return root;
}

const sameShape = (a: TreeNode | null, b: TreeNode | null) => expect(toArray(a)).toEqual(toArray(b));

describe('L1 · build from preorder and inorder', () => {
  it('returns null for empty traversals', () => {
    expect(buildTree([], [])).toBeNull();
  });

  it('builds a single node', () => {
    expect(toArray(buildTree([-5], [-5]))).toEqual([-5]);
  });

  it('builds the standard example', () => {
    const root = buildTree([3, 9, 20, 15, 7], [9, 3, 15, 20, 7]);
    expect(toArray(root)).toEqual([3, 9, 20, null, null, 15, 7]);
  });

  it('builds trees that lean only left or only right', () => {
    expect(toArray(buildTree([1, 2, 3], [3, 2, 1]))).toEqual([1, 2, null, 3]);
    expect(toArray(buildTree([1, 2, 3], [1, 2, 3]))).toEqual([1, null, 2, null, 3]);
  });

  it('throws RangeError when the lengths differ', () => {
    expect(() => buildTree([1, 2], [1])).toThrow(RangeError);
  });

  it('rebuilds 200 random trees exactly', () => {
    const rand = mulberry32(63);
    for (let t = 0; t < 200; t++) {
      const original = randomTree(rand, Math.floor(rand() * 25));
      sameShape(buildTree(preorderOf(original), inorderOf(original)), original);
    }
  });
});

describe('L2 · O(n), no recursion', () => {
  it('rebuilds a random 200,000-node tree quickly', () => {
    const original = randomTree(mulberry32(7), 200_000);
    const pre = preorderOf(original);
    const ino = inorderOf(original);
    const start = performance.now();
    const rebuilt = buildTree(pre, ino);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(preorderOf(rebuilt)).toEqual(pre);
    expect(inorderOf(rebuilt)).toEqual(ino);
  });

  it('rebuilds a 100,000-deep left chain', () => {
    const original = deepTree(100_000, () => 'left');
    sameShape(buildTree(preorderOf(original), inorderOf(original)), original);
  });

  it('rebuilds a 100,000-deep right chain', () => {
    const original = deepTree(100_000, () => 'right');
    sameShape(buildTree(preorderOf(original), inorderOf(original)), original);
  });

  it('rebuilds a 100,000-deep zigzag', () => {
    const original = deepTree(100_000, (i) => (i % 2 === 0 ? 'left' : 'right'));
    sameShape(buildTree(preorderOf(original), inorderOf(original)), original);
  });
});

describe('L3 · build from postorder and inorder', () => {
  it('handles empty and single-node input', () => {
    expect(buildTreeFromPostIn([], [])).toBeNull();
    expect(toArray(buildTreeFromPostIn([4], [4]))).toEqual([4]);
  });

  it('builds the standard example', () => {
    const root = buildTreeFromPostIn([9, 15, 7, 20, 3], [9, 3, 15, 20, 7]);
    expect(toArray(root)).toEqual([3, 9, 20, null, null, 15, 7]);
  });

  it('throws RangeError when the lengths differ', () => {
    expect(() => buildTreeFromPostIn([1], [1, 2])).toThrow(RangeError);
  });

  it('rebuilds 200 random trees exactly', () => {
    const rand = mulberry32(6363);
    for (let t = 0; t < 200; t++) {
      const original = randomTree(rand, Math.floor(rand() * 25));
      sameShape(buildTreeFromPostIn(postorderOf(original), inorderOf(original)), original);
    }
  });

  it('rebuilds a 100,000-deep zigzag', () => {
    const original = deepTree(100_000, (i) => (i % 3 === 0 ? 'left' : 'right'));
    sameShape(buildTreeFromPostIn(postorderOf(original), inorderOf(original)), original);
  });

  it('agrees with buildTree on the same tree', () => {
    const original = fromArray([1, 2, 3, 4, null, 5, 6, null, 7]);
    sameShape(buildTreeFromPostIn(postorderOf(original), inorderOf(original)), buildTree(preorderOf(original), inorderOf(original)));
  });
});
