import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, toArray, invertTree, invertedCopy, isSymmetric } from '../src/index';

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

// Brute-force reference: a recursive mirrored copy. Fine for the small random trees below.
function refMirror(node: TreeNode | null): TreeNode | null {
  if (!node) return null;
  return new TreeNode(node.val, refMirror(node.right), refMirror(node.left));
}

describe('L1 · invert a binary tree', () => {
  it('mirrors the classic example', () => {
    const root = fromArray([4, 2, 7, 1, 3, 6, 9]);
    expect(toArray(invertTree(root))).toEqual([4, 7, 2, 9, 6, 3, 1]);
  });

  it('handles an empty tree and a single node', () => {
    expect(invertTree(null)).toBeNull();
    const one = new TreeNode(-5);
    expect(invertTree(one)).toBe(one);
    expect(toArray(one)).toEqual([-5]);
  });

  it('works in place: returns the same root object, and inverting twice restores the tree', () => {
    const root = fromArray([1, 2, null, 3, 4, null, null, 5]);
    const before = toArray(root);
    const result = invertTree(root);
    expect(result).toBe(root);
    expect(toArray(result)).toEqual([1, null, 2, 4, 3, null, 5]);
    expect(toArray(invertTree(result))).toEqual(before);
  });

  it('handles lopsided shapes, duplicates and negative values', () => {
    expect(toArray(invertTree(fromArray([0, -1, null, -1, null, -2])))).toEqual([0, null, -1, null, -1, null, -2]);
    expect(toArray(invertTree(fromArray([7, 7, 7, null, 7])))).toEqual([7, 7, 7, null, null, 7]);
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rng = mulberry32(51);
    for (let t = 0; t < 300; t++) {
      const n = randInt(rng, 0, 60);
      const root = randomTree(rng, n, () => randInt(rng, -50, 50));
      const expected = toArray(refMirror(root));
      expect(toArray(invertTree(root))).toEqual(expected);
    }
  });
});

describe('L2 · deep trees, no recursion', () => {
  it('inverts a left chain 100,000 nodes deep into a right chain, quickly', () => {
    const n = 100_000;
    const root = chain(n, 'left');
    const start = performance.now();
    invertTree(root);
    expect(performance.now() - start).toBeLessThan(1500);
    let count = 0;
    let leftChildren = 0;
    for (let cur = root; cur; cur = cur.right) {
      if (cur.left) leftChildren++;
      count++;
    }
    expect(leftChildren).toBe(0);
    expect(count).toBe(n);
  });

  it('inverts a 100,000-deep zigzag (left, right, left, ...)', () => {
    const n = 100_000;
    const root = new TreeNode(0);
    let cur = root;
    for (let i = 1; i < n; i++) {
      const next = new TreeNode(i);
      if (i % 2 === 1) cur.left = next; else cur.right = next;
      cur = next;
    }
    invertTree(root);
    let node: TreeNode | null = root;
    let wrong = 0;
    for (let i = 1; i < n && node; i++) {
      node = i % 2 === 1 ? node.right : node.left; // every turn is now the other way
      if (node?.val !== i) wrong++;
    }
    expect(wrong).toBe(0);
  });

  it('inverts a perfect tree of 262,143 nodes in time', () => {
    const root = perfectTree(18);
    const start = performance.now();
    invertTree(root);
    expect(performance.now() - start).toBeLessThan(1500);
    const arr = toArray(root);
    // In a perfect tree, inverting reverses each level.
    expect(arr.slice(0, 7)).toEqual([1, 3, 2, 7, 6, 5, 4]);
    expect(arr[arr.length - 1]).toBe(2 ** 17); // first node of the last level is now at the far right
  });

  it('inverting a large random tree twice gives back the original', () => {
    const rng = mulberry32(5151);
    const root = randomTree(rng, 50_000, (i) => i);
    const before = toArray(root);
    invertTree(invertTree(root));
    expect(toArray(root)).toEqual(before);
  });
});

describe('L3 · mirrored copy and symmetric check', () => {
  it('invertedCopy returns a new mirrored tree and leaves the input alone', () => {
    const root = fromArray([4, 2, 7, 1, 3, 6, 9]);
    const copy = invertedCopy(root);
    expect(copy).not.toBe(root);
    expect(toArray(copy)).toEqual([4, 7, 2, 9, 6, 3, 1]);
    expect(toArray(root)).toEqual([4, 2, 7, 1, 3, 6, 9]);
    expect(copy!.left).not.toBe(root!.right); // nodes are new, not shared
  });

  it('invertedCopy handles empty input and matches the reference on random trees', () => {
    expect(invertedCopy(null)).toBeNull();
    const rng = mulberry32(510);
    for (let t = 0; t < 100; t++) {
      const root = randomTree(rng, randInt(rng, 1, 40), () => randInt(rng, -9, 9));
      const before = toArray(root);
      expect(toArray(invertedCopy(root))).toEqual(toArray(refMirror(root)));
      expect(toArray(root)).toEqual(before);
    }
  });

  it('isSymmetric on the classic examples', () => {
    expect(isSymmetric(fromArray([1, 2, 2, 3, 4, 4, 3]))).toBe(true);
    expect(isSymmetric(fromArray([1, 2, 2, null, 3, null, 3]))).toBe(false);
    expect(isSymmetric(fromArray([1, 2, 2, 3, null, null, 3]))).toBe(true);
    expect(isSymmetric(fromArray([1, 2, 3]))).toBe(false);
  });

  it('isSymmetric: empty and single node are symmetric', () => {
    expect(isSymmetric(null)).toBe(true);
    expect(isSymmetric(new TreeNode(0))).toBe(true);
  });

  it('isSymmetric: a tree joined to its own mirror is symmetric; break one value and it is not', () => {
    const rng = mulberry32(5100);
    for (let t = 0; t < 100; t++) {
      const half = randomTree(rng, randInt(rng, 1, 30), () => randInt(rng, 0, 5));
      const root = new TreeNode(0, half, refMirror(half));
      expect(isSymmetric(root)).toBe(true);
      root.right!.val += 1;
      expect(isSymmetric(root)).toBe(false);
    }
  });

  it('isSymmetric copes with two mirrored chains 50,000 deep', () => {
    const root = new TreeNode(0, chain(50_000, 'left'), chain(50_000, 'right'));
    expect(isSymmetric(root)).toBe(true);
    root.right = chain(50_000, 'left');
    expect(isSymmetric(root)).toBe(false);
  });
});
