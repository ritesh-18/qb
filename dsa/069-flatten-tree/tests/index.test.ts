import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, flatten, treeToDoublyList } from '../src/index';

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

function randomTree(rand: () => number, n: number): TreeNode | null {
  if (n === 0) return null;
  const leftSize = Math.floor(rand() * n);
  const node = new TreeNode(Math.floor(rand() * 21) - 10);
  node.left = randomTree(rand, leftSize);
  node.right = randomTree(rand, n - 1 - leftSize);
  return node;
}

/** Reference: preorder list of node objects (iterative, works on deep trees). */
function preorderNodes(root: TreeNode | null): TreeNode[] {
  const out: TreeNode[] = [];
  const stack = root ? [root] : [];
  while (stack.length) {
    const n = stack.pop()!;
    out.push(n);
    if (n.right) stack.push(n.right);
    if (n.left) stack.push(n.left);
  }
  return out;
}

function inorderNodes(root: TreeNode | null): TreeNode[] {
  const out: TreeNode[] = [];
  const stack: TreeNode[] = [];
  let n = root;
  while (n || stack.length) {
    while (n) { stack.push(n); n = n.left; }
    n = stack.pop()!;
    out.push(n);
    n = n.right;
  }
  return out;
}

/** Checks the flattened list: same node objects, in preorder, every left pointer null. */
function expectFlattened(root: TreeNode | null, expected: TreeNode[]): void {
  const got: TreeNode[] = [];
  let leftsNull = true;
  for (let n = root; n; n = n.right) {
    if (n.left !== null) leftsNull = false;
    got.push(n);
    if (got.length > expected.length) break; // guard against cycles
  }
  expect(leftsNull).toBe(true);
  expect(got.length).toBe(expected.length);
  expect(got.every((n, i) => n === expected[i])).toBe(true);
}

/** Checks a circular doubly linked list against the expected node order. */
function expectCircular(head: TreeNode | null, expected: TreeNode[]): void {
  expect(head).toBe(expected[0]);
  let n = head!;
  let ok = true;
  for (let i = 0; i < expected.length && ok; i++) {
    if (n !== expected[i] || n.right?.left !== n) ok = false;
    else n = n.right!;
  }
  expect(ok).toBe(true);
  expect(n).toBe(head); // back to the start
}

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

function randomBST(rand: () => number, vals: number[], lo = 0, hi = vals.length - 1): TreeNode | null {
  if (lo > hi) return null;
  const mid = lo + Math.floor(rand() * (hi - lo + 1));
  return new TreeNode(vals[mid]!, randomBST(rand, vals, lo, mid - 1), randomBST(rand, vals, mid + 1, hi));
}

describe('L1 · flatten to a linked list in preorder', () => {
  it('flattens the standard example', () => {
    const root = fromArray([1, 2, 5, 3, 4, null, 6]);
    const expected = preorderNodes(root);
    flatten(root);
    expectFlattened(root, expected);
    expect(expected.map((n) => n.val)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('accepts an empty tree and a single node', () => {
    expect(() => flatten(null)).not.toThrow();
    const one = fromArray([0]);
    flatten(one);
    expect(one!.left).toBeNull();
    expect(one!.right).toBeNull();
  });

  it('reuses the original nodes (no copies)', () => {
    const root = fromArray([1, 2, 3]);
    const left = root!.left;
    flatten(root);
    expect(root!.right).toBe(left);
  });

  it('handles left-only and right-only trees', () => {
    const l = fromArray([1, 2, null, 3]);
    flatten(l);
    expect([l!.val, l!.right!.val, l!.right!.right!.val]).toEqual([1, 2, 3]);
    expect(l!.left).toBeNull();
    const r = fromArray([1, null, 2, null, 3]);
    const expected = preorderNodes(r);
    flatten(r);
    expectFlattened(r, expected);
  });

  it('matches the preorder of 300 random trees', () => {
    const rand = mulberry32(69);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rand, Math.floor(rand() * 30));
      const expected = preorderNodes(root);
      flatten(root);
      expectFlattened(root, expected);
    }
  });
});

describe('L2 · O(1) extra space, deep trees', () => {
  it('flattens a 100,000-deep left chain', () => {
    const root = deepTree(100_000, () => 'left');
    const expected = preorderNodes(root);
    flatten(root);
    expectFlattened(root, expected);
  });

  it('flattens a 100,000-deep zigzag', () => {
    const root = deepTree(100_000, (i) => (i % 2 ? 'left' : 'right'));
    const expected = preorderNodes(root);
    flatten(root);
    expectFlattened(root, expected);
  });

  it('flattens a random 300,000-node tree quickly', () => {
    const root = randomTree(mulberry32(11), 300_000);
    const expected = preorderNodes(root);
    const start = performance.now();
    flatten(root);
    expect(performance.now() - start).toBeLessThan(1500);
    expectFlattened(root, expected);
  });

  it('is idempotent: flattening a flat list changes nothing', () => {
    const root = fromArray([1, 2, 5, 3, 4, null, 6]);
    flatten(root);
    const expected = preorderNodes(root);
    flatten(root);
    expectFlattened(root, expected);
  });
});

describe('L3 · BST to sorted circular doubly linked list', () => {
  it('returns null for an empty tree', () => {
    expect(treeToDoublyList(null)).toBeNull();
  });

  it('links a single node to itself', () => {
    const one = fromArray([7])!;
    expect(treeToDoublyList(one)).toBe(one);
    expect(one.left).toBe(one);
    expect(one.right).toBe(one);
  });

  it('converts the standard example', () => {
    const root = fromArray([4, 2, 5, 1, 3]);
    const expected = inorderNodes(root);
    expectCircular(treeToDoublyList(root), expected);
    expect(expected.map((n) => n.val)).toEqual([1, 2, 3, 4, 5]);
  });

  it('converts 300 random BSTs', () => {
    const rand = mulberry32(6969);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rand() * 30);
      const set = new Set<number>();
      while (set.size < n) set.add(Math.floor(rand() * 200) - 100);
      const root = randomBST(rand, [...set].sort((a, b) => a - b));
      const expected = inorderNodes(root);
      expectCircular(treeToDoublyList(root), expected);
    }
  });

  it('converts a 100,000-deep BST (a left chain)', () => {
    const root = deepTree(100_000, () => 'left');
    // values must decrease going left for a BST
    for (let n: TreeNode | null = root, v = 0; n; n = n.left, v--) n.val = v;
    const expected = inorderNodes(root);
    expectCircular(treeToDoublyList(root), expected);
  });
});
