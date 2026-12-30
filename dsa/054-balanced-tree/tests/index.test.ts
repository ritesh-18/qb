import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, isBalanced, balanceBST } from '../src/index';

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

// Brute-force reference: top-down, recomputing heights at every node.
function refHeight(node: TreeNode | null): number {
  return node ? 1 + Math.max(refHeight(node.left), refHeight(node.right)) : 0;
}
function refBalanced(node: TreeNode | null): boolean {
  if (!node) return true;
  return Math.abs(refHeight(node.left) - refHeight(node.right)) <= 1 && refBalanced(node.left) && refBalanced(node.right);
}

// A random height-balanced shape of exactly height h (an AVL-style tree).
function randomBalanced(rng: () => number, h: number): TreeNode | null {
  if (h <= 0) return null;
  if (h === 1) return new TreeNode(randInt(rng, -5, 5));
  const pick = randInt(rng, 0, 2);
  const lh = pick === 2 ? h - 2 : h - 1;
  const rh = pick === 1 ? h - 2 : h - 1;
  return new TreeNode(randInt(rng, -5, 5), randomBalanced(rng, lh), randomBalanced(rng, rh));
}

// The sparsest balanced tree of height h: left has height h-1, right has height h-2.
function fibonacciTree(h: number): TreeNode | null {
  if (h <= 0) return null;
  return new TreeNode(h, fibonacciTree(h - 1), fibonacciTree(h - 2));
}

function inorder(root: TreeNode | null): number[] {
  const out: number[] = [];
  const stack: TreeNode[] = [];
  let cur = root;
  while (cur || stack.length) {
    while (cur) { stack.push(cur); cur = cur.left; }
    const n = stack.pop()!;
    out.push(n.val);
    cur = n.right;
  }
  return out;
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

describe('L1 · is the tree height-balanced?', () => {
  it('classic examples', () => {
    expect(isBalanced(fromArray([3, 9, 20, null, null, 15, 7]))).toBe(true);
    expect(isBalanced(fromArray([1, 2, 2, 3, 3, null, null, 4, 4]))).toBe(false);
  });

  it('empty tree and single node are balanced', () => {
    expect(isBalanced(null)).toBe(true);
    expect(isBalanced(new TreeNode(0))).toBe(true);
  });

  it('checks every node, not just the root', () => {
    // Both sides of the root have height 3, but each is a chain, so nodes below the root are out of balance.
    const root = new TreeNode(0, chain(3, 'left'), chain(3, 'right'));
    expect(isBalanced(root)).toBe(false);
  });

  it('a difference of exactly 1 is allowed, 2 is not', () => {
    expect(isBalanced(fromArray([1, 2, null]))).toBe(true);
    expect(isBalanced(fromArray([1, 2, null, 3]))).toBe(false);
  });

  it('matches a brute-force reference on 400 random trees', () => {
    const rng = mulberry32(54);
    let trues = 0;
    for (let t = 0; t < 400; t++) {
      let root: TreeNode | null;
      if (t % 2 === 0) {
        root = randomTree(rng, randInt(rng, 0, 12), () => randInt(rng, -5, 5));
      } else {
        root = randomBalanced(rng, randInt(rng, 1, 7));
        // Sometimes hang a short chain off a random leaf, which may or may not break the balance.
        if (rng() < 0.5) {
          let cur = root!;
          while (cur.left || cur.right) cur = (rng() < 0.5 ? cur.left : cur.right) ?? cur.left ?? cur.right!;
          cur.left = chain(randInt(rng, 1, 2), 'left');
        }
      }
      const expected = refBalanced(root);
      if (expected) trues++;
      expect(isBalanced(root)).toBe(expected);
    }
    expect(trues).toBeGreaterThan(50); // the generator produces both answers
  });
});

describe('L2 · O(n), deep trees', () => {
  it('a 100,000-node chain is not balanced (and no stack overflow)', () => {
    const start = performance.now();
    expect(isBalanced(chain(100_000, 'left'))).toBe(false);
    expect(isBalanced(chain(100_000, 'right'))).toBe(false);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a perfect tree of 262,143 nodes is balanced, checked quickly', () => {
    const root = perfectTree(18);
    const start = performance.now();
    expect(isBalanced(root)).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('the sparsest balanced tree (Fibonacci tree, height 22) is balanced', () => {
    expect(isBalanced(fibonacciTree(22))).toBe(true);
  });

  it('one extra node deep inside a big perfect tree breaks the balance', () => {
    const root = perfectTree(17)!;
    let leaf = root;
    while (leaf.left) leaf = leaf.left;
    leaf.left = chain(2, 'right');
    expect(isBalanced(root)).toBe(false);
  });
});

describe('L3 · balance a BST', () => {
  it('rebalances a small skewed BST', () => {
    const root = fromArray([1, null, 2, null, 3, null, 4]);
    const balanced = balanceBST(root);
    expect(inorder(balanced)).toEqual([1, 2, 3, 4]);
    expect(refBalanced(balanced)).toBe(true);
    expect(refHeight(balanced)).toBe(3);
  });

  it('empty tree stays empty, a single node stays a single node', () => {
    expect(balanceBST(null)).toBeNull();
    const one = balanceBST(new TreeNode(42));
    expect(inorder(one)).toEqual([42]);
    expect(refHeight(one)).toBe(1);
  });

  it('keeps the values, keeps the BST order and reaches the minimum height on 200 random BSTs', () => {
    const rng = mulberry32(540);
    for (let t = 0; t < 200; t++) {
      const n = randInt(rng, 1, 120);
      const values = new Set<number>();
      while (values.size < n) values.add(randInt(rng, -1000, 1000));
      let root: TreeNode | null = null;
      for (const v of values) root = bstInsert(root, v);
      const result = balanceBST(root);
      expect(inorder(result)).toEqual([...values].sort((a, b) => a - b));
      expect(refBalanced(result)).toBe(true);
      expect(refHeight(result)).toBe(Math.ceil(Math.log2(n + 1)));
    }
  });

  it('balances a 100,000-node chain (sorted inserts) to height 17', () => {
    const root = chain(100_000, 'right', (i) => i * 2);
    const start = performance.now();
    const result = balanceBST(root);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(refBalanced(result)).toBe(true);
    const vals = inorder(result);
    expect(vals.length).toBe(100_000);
    expect(vals[0]).toBe(0);
    expect(vals[99_999]).toBe(199_998);
    expect(refHeight(result)).toBe(17);
  });
});
