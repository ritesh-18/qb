import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, lcaBST, lcaBinaryTree } from '../src/index';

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

// Brute-force reference for any binary tree: find both root-to-node paths, return the last shared node.
function pathTo(root: TreeNode | null, v: number): TreeNode[] | null {
  if (!root) return null;
  if (root.val === v) return [root];
  const sub = pathTo(root.left, v) ?? pathTo(root.right, v);
  return sub ? [root, ...sub] : null;
}
function refLca(root: TreeNode | null, p: number, q: number): TreeNode | null {
  const a = pathTo(root, p);
  const b = pathTo(root, q);
  if (!a || !b) return null;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return a[i - 1] ?? null;
}
function bstInsert(root: TreeNode | null, v: number): TreeNode {
  const node = new TreeNode(v);
  if (!root) return node;
  let cur = root;
  for (;;) {
    if (v < cur.val) { if (!cur.left) { cur.left = node; break; } cur = cur.left; }
    else { if (!cur.right) { cur.right = node; break; } cur = cur.right; }
  }
  return root;
}
function randomBST(rng: () => number, n: number): { root: TreeNode | null; values: number[] } {
  const set = new Set<number>();
  while (set.size < n) set.add(randInt(rng, -500, 500));
  const values = [...set];
  let root: TreeNode | null = null;
  for (const v of values) root = bstInsert(root, v);
  return { root, values };
}
// A balanced BST over sorted values (recursion depth is only log n).
function balancedBST(sorted: number[], lo = 0, hi = sorted.length - 1): TreeNode | null {
  if (lo > hi) return null;
  const mid = (lo + hi) >>> 1;
  return new TreeNode(sorted[mid]!, balancedBST(sorted, lo, mid - 1), balancedBST(sorted, mid + 1, hi));
}
// True if value v is found by a BST search starting at node.
function bstReach(node: TreeNode | null, v: number): boolean {
  while (node) {
    if (v === node.val) return true;
    node = v < node.val ? node.left : node.right;
  }
  return false;
}

describe('L1 · LCA in a BST', () => {
  const classic = () => fromArray([6, 2, 8, 0, 4, 7, 9, null, null, 3, 5]);

  it('values on opposite sides meet at the split point', () => {
    expect(lcaBST(classic(), 2, 8)?.val).toBe(6);
    expect(lcaBST(classic(), 3, 5)?.val).toBe(4);
    expect(lcaBST(classic(), 0, 5)?.val).toBe(2);
  });

  it('a node is its own ancestor', () => {
    expect(lcaBST(classic(), 2, 4)?.val).toBe(2);
    expect(lcaBST(classic(), 6, 9)?.val).toBe(6);
  });

  it('argument order does not matter, and p === q returns that node', () => {
    const root = classic();
    expect(lcaBST(root, 8, 2)).toBe(lcaBST(root, 2, 8));
    expect(lcaBST(root, 7, 7)?.val).toBe(7);
  });

  it('returns the actual node object, and works with negatives', () => {
    const root = fromArray([0, -10, 10, -20, -5]);
    expect(lcaBST(root, -20, -5)).toBe(root!.left);
    expect(lcaBST(root, -5, 10)).toBe(root);
  });

  it('matches a brute-force reference on 200 random BSTs', () => {
    const rng = mulberry32(57);
    for (let t = 0; t < 200; t++) {
      const { root, values } = randomBST(rng, randInt(rng, 1, 60));
      for (let k = 0; k < 10; k++) {
        const p = values[randInt(rng, 0, values.length - 1)]!;
        const q = values[randInt(rng, 0, values.length - 1)]!;
        expect(lcaBST(root, p, q)).toBe(refLca(root, p, q));
      }
    }
  });
});

describe('L2 · O(h) per query', () => {
  it('answers 200,000 queries on a 200,001-node balanced BST quickly', () => {
    const sorted = Array.from({ length: 200_001 }, (_, i) => i * 3 - 300_000);
    const root = balancedBST(sorted);
    const rng = mulberry32(570);
    const queries: [number, number][] = [];
    for (let i = 0; i < 200_000; i++) {
      queries.push([sorted[randInt(rng, 0, sorted.length - 1)]!, sorted[randInt(rng, 0, sorted.length - 1)]!]);
    }
    const start = performance.now();
    const answers = queries.map(([p, q]) => lcaBST(root, p, q));
    expect(performance.now() - start).toBeLessThan(1500);
    // Check: the answer lies between p and q, and both are below it.
    for (let i = 0; i < 2000; i++) {
      const [p, q] = queries[i]!;
      const a = answers[i]!;
      expect(a.val).toBeGreaterThanOrEqual(Math.min(p, q));
      expect(a.val).toBeLessThanOrEqual(Math.max(p, q));
      expect(bstReach(a, p) && bstReach(a, q)).toBe(true);
    }
  });

  it('handles a 100,000-node BST chain (sorted inserts) without recursion', () => {
    const root = chain(100_000, 'right'); // 1 → 2 → ... → 100,000 is a valid BST
    let deep = root!;
    while (deep.right!.right) deep = deep.right!;
    expect(lcaBST(root, 99_999, 100_000)).toBe(deep);
    expect(lcaBST(root, 1, 100_000)).toBe(root);
  });

  it('handles a 100,000-node left chain (descending inserts)', () => {
    const root = chain(100_000, 'left', (i) => 100_000 - i); // 100,000 → 99,999 → ... → 1
    expect(lcaBST(root, 1, 2)?.val).toBe(2);
    expect(lcaBST(root, 50_000, 3)?.val).toBe(50_000);
  });

  it('works on large values near the safe-integer limits', () => {
    const big = Number.MAX_SAFE_INTEGER;
    const root = fromArray([0, -big, big, null, -1, 1]);
    expect(lcaBST(root, -1, 1)).toBe(root);
    expect(lcaBST(root, -big, -1)?.val).toBe(-big);
  });
});

describe('L3 · LCA in an ordinary binary tree', () => {
  const classic = () => fromArray([3, 5, 1, 6, 2, 0, 8, null, null, 7, 4]);

  it('the classic examples', () => {
    expect(lcaBinaryTree(classic(), 5, 1)?.val).toBe(3);
    expect(lcaBinaryTree(classic(), 5, 4)?.val).toBe(5);
    expect(lcaBinaryTree(classic(), 7, 8)?.val).toBe(3);
    expect(lcaBinaryTree(classic(), 6, 4)?.val).toBe(5);
  });

  it('returns null when a value is missing', () => {
    expect(lcaBinaryTree(classic(), 5, 10)).toBeNull();
    expect(lcaBinaryTree(classic(), 10, 11)).toBeNull();
    expect(lcaBinaryTree(null, 1, 1)).toBeNull();
  });

  it('p === q returns that node; a single node is its own LCA', () => {
    const root = classic();
    expect(lcaBinaryTree(root, 7, 7)?.val).toBe(7);
    const one = new TreeNode(-3);
    expect(lcaBinaryTree(one, -3, -3)).toBe(one);
  });

  it('matches a brute-force reference on 200 random trees, including missing values', () => {
    const rng = mulberry32(5700);
    for (let t = 0; t < 200; t++) {
      const n = randInt(rng, 1, 60);
      const root = randomTree(rng, n, (i) => i * 7 - 100); // unique values, not a BST
      for (let k = 0; k < 10; k++) {
        const p = randInt(rng, 0, n) * 7 - 100; // index n is missing on purpose sometimes
        const q = randInt(rng, 0, n) * 7 - 100;
        expect(lcaBinaryTree(root, p, q)).toBe(refLca(root, p, q));
      }
    }
  });

  it('handles a deep zigzag tree of 100,000 nodes', () => {
    const root = new TreeNode(0);
    let cur = root;
    let mid: TreeNode = root;
    for (let i = 1; i < 100_000; i++) {
      const next = new TreeNode(i);
      if (i % 2) cur.left = next; else cur.right = next;
      cur = next;
      if (i === 50_000) mid = cur;
      if (i === 50_000) cur.right = new TreeNode(-1); // a side leaf hanging off node 50,000
    }
    expect(lcaBinaryTree(root, -1, 99_999)).toBe(mid);
  });
});
