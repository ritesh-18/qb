import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, isSameTree, flipEquiv } from '../src/index';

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

// Brute-force references (recursive, for small trees).
function refSame(a: TreeNode | null, b: TreeNode | null): boolean {
  if (!a || !b) return a === b;
  return a.val === b.val && refSame(a.left, b.left) && refSame(a.right, b.right);
}
function refFlip(a: TreeNode | null, b: TreeNode | null): boolean {
  if (!a || !b) return a === b;
  if (a.val !== b.val) return false;
  return (refFlip(a.left, b.left) && refFlip(a.right, b.right)) || (refFlip(a.left, b.right) && refFlip(a.right, b.left));
}
function clone(n: TreeNode | null): TreeNode | null {
  return n ? new TreeNode(n.val, clone(n.left), clone(n.right)) : null;
}
// A copy where each node's children are swapped with probability 1/2.
function randomFlips(rng: () => number, n: TreeNode | null): TreeNode | null {
  if (!n) return null;
  const l = randomFlips(rng, n.left);
  const r = randomFlips(rng, n.right);
  return rng() < 0.5 ? new TreeNode(n.val, l, r) : new TreeNode(n.val, r, l);
}
function allNodes(n: TreeNode | null, out: TreeNode[] = []): TreeNode[] {
  if (n) { out.push(n); allNodes(n.left, out); allNodes(n.right, out); }
  return out;
}

describe('L1 · same tree', () => {
  it('equal trees are the same', () => {
    expect(isSameTree(fromArray([1, 2, 3]), fromArray([1, 2, 3]))).toBe(true);
  });

  it('same values in different positions are not the same', () => {
    expect(isSameTree(fromArray([1, 2]), fromArray([1, null, 2]))).toBe(false);
    expect(isSameTree(fromArray([1, 2, 1]), fromArray([1, 1, 2]))).toBe(false);
  });

  it('empty trees: both empty is true, one empty is false', () => {
    expect(isSameTree(null, null)).toBe(true);
    expect(isSameTree(new TreeNode(0), null)).toBe(false);
    expect(isSameTree(null, new TreeNode(0))).toBe(false);
  });

  it('compares values exactly, including negatives and zero', () => {
    expect(isSameTree(fromArray([-1, 0, -2]), fromArray([-1, 0, -2]))).toBe(true);
    expect(isSameTree(fromArray([-1, 0, -2]), fromArray([-1, 0, 2]))).toBe(false);
  });

  it('matches a brute-force reference on 400 random pairs', () => {
    const rng = mulberry32(55);
    let trues = 0;
    for (let t = 0; t < 400; t++) {
      const a = randomTree(rng, randInt(rng, 0, 30), () => randInt(rng, 0, 3));
      let b: TreeNode | null;
      const mode = t % 3;
      if (mode === 0) b = clone(a);
      else if (mode === 1) {
        b = clone(a);
        const nodes = allNodes(b);
        if (nodes.length > 0) nodes[randInt(rng, 0, nodes.length - 1)]!.val += randInt(rng, 0, 1);
      } else b = randomTree(rng, randInt(rng, 0, 30), () => randInt(rng, 0, 3));
      const expected = refSame(a, b);
      if (expected) trues++;
      expect(isSameTree(a, b)).toBe(expected);
    }
    expect(trues).toBeGreaterThan(100);
  });
});

describe('L2 · deep trees, no recursion', () => {
  it('two identical 100,000-node chains are the same, checked quickly', () => {
    const start = performance.now();
    expect(isSameTree(chain(100_000, 'left'), chain(100_000, 'left'))).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('chains that differ only in the very last value', () => {
    const a = chain(100_000, 'right');
    const b = chain(100_000, 'right', (i) => (i === 99_999 ? -1 : i + 1));
    expect(isSameTree(a, b)).toBe(false);
  });

  it('chains that differ only in the side of the last node', () => {
    const a = chain(100_000, 'left');
    const b = chain(99_999, 'left')!;
    let bottom = b;
    while (bottom.left) bottom = bottom.left;
    bottom.right = new TreeNode(100_000);
    expect(isSameTree(a, b)).toBe(false);
  });

  it('two perfect trees of 262,143 nodes', () => {
    const a = perfectTree(18);
    const b = perfectTree(18);
    const start = performance.now();
    expect(isSameTree(a, b)).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
    let leaf = b!;
    while (leaf.right) leaf = leaf.right;
    leaf.val = 0;
    expect(isSameTree(a, b)).toBe(false);
  });
});

describe('L3 · flip equivalent', () => {
  it('the classic example is flip equivalent', () => {
    const a = fromArray([1, 2, 3, 4, 5, 6, null, null, null, 7, 8]);
    const b = fromArray([1, 3, 2, null, 6, 4, 5, null, null, null, null, 8, 7]);
    expect(flipEquiv(a, b)).toBe(true);
  });

  it('different values or shapes are not flip equivalent', () => {
    expect(flipEquiv(fromArray([1, 2, 3]), fromArray([1, 2, 4]))).toBe(false);
    expect(flipEquiv(fromArray([1, 2, 3, 4]), fromArray([1, 3, 2, null, 4]))).toBe(false);
    expect(flipEquiv(fromArray([1, 2]), fromArray([1, 2, 3]))).toBe(false);
  });

  it('empty and single-node cases', () => {
    expect(flipEquiv(null, null)).toBe(true);
    expect(flipEquiv(null, new TreeNode(1))).toBe(false);
    expect(flipEquiv(new TreeNode(1), new TreeNode(1))).toBe(true);
    expect(flipEquiv(new TreeNode(1), new TreeNode(2))).toBe(false);
  });

  it('a randomly flipped copy is equivalent; changing one value breaks it (300 random trees)', () => {
    const rng = mulberry32(550);
    for (let t = 0; t < 300; t++) {
      const a = randomTree(rng, randInt(rng, 1, 40), (i) => i);
      const b = randomFlips(rng, a);
      expect(flipEquiv(a, b)).toBe(true);
      const nodes = allNodes(b);
      nodes[randInt(rng, 0, nodes.length - 1)]!.val = -1;
      expect(flipEquiv(a, b)).toBe(refFlip(a, b));
    }
  });

  it('matches the reference on unrelated random pairs with the same values', () => {
    const rng = mulberry32(5500);
    for (let t = 0; t < 300; t++) {
      const n = randInt(rng, 0, 7);
      const a = randomTree(rng, n, (i) => i);
      const b = randomTree(rng, n, (i) => i);
      expect(flipEquiv(a, b)).toBe(refFlip(a, b));
    }
  });
});
