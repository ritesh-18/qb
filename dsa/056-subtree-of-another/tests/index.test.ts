import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, isSubtree, findDuplicateSubtrees } from '../src/index';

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
function refIsSubtree(root: TreeNode | null, sub: TreeNode | null): boolean {
  if (!sub) return true;
  if (!root) return false;
  return refSame(root, sub) || refIsSubtree(root.left, sub) || refIsSubtree(root.right, sub);
}
function key(n: TreeNode | null): string {
  return n ? `(${n.val} ${key(n.left)} ${key(n.right)})` : '#';
}
function refDuplicates(root: TreeNode | null): string[] {
  const count = new Map<string, number>();
  const visit = (n: TreeNode | null): void => {
    if (!n) return;
    const k = key(n);
    count.set(k, (count.get(k) ?? 0) + 1);
    visit(n.left);
    visit(n.right);
  };
  visit(root);
  return [...count].filter(([, c]) => c >= 2).map(([k]) => k).sort();
}
function clone(n: TreeNode | null): TreeNode | null {
  return n ? new TreeNode(n.val, clone(n.left), clone(n.right)) : null;
}
function allNodes(n: TreeNode | null, out: TreeNode[] = []): TreeNode[] {
  if (n) { out.push(n); allNodes(n.left, out); allNodes(n.right, out); }
  return out;
}

describe('L1 · subtree of another tree', () => {
  it('finds a matching subtree', () => {
    expect(isSubtree(fromArray([3, 4, 5, 1, 2]), fromArray([4, 1, 2]))).toBe(true);
  });

  it('a match must include ALL descendants of the node', () => {
    expect(isSubtree(fromArray([3, 4, 5, 1, 2, null, null, null, null, 0]), fromArray([4, 1, 2]))).toBe(false);
  });

  it('does not confuse values that share digits (12 is not 2)', () => {
    expect(isSubtree(fromArray([12]), fromArray([2]))).toBe(false);
    expect(isSubtree(fromArray([1, 2, 3]), fromArray([2, 3]))).toBe(false);
    expect(isSubtree(fromArray([-1, -1]), fromArray([-1]))).toBe(true);
  });

  it('empty and whole-tree cases', () => {
    expect(isSubtree(fromArray([1, 2, 3]), fromArray([1, 2, 3]))).toBe(true);
    expect(isSubtree(fromArray([1, 2, 3]), null)).toBe(true);
    expect(isSubtree(null, null)).toBe(true);
    expect(isSubtree(null, new TreeNode(1))).toBe(false);
  });

  it('matches a brute-force reference on 400 random pairs', () => {
    const rng = mulberry32(56);
    let trues = 0;
    for (let t = 0; t < 400; t++) {
      const root = randomTree(rng, randInt(rng, 1, 40), () => randInt(rng, 0, 2));
      const nodes = allNodes(root);
      let sub: TreeNode | null;
      if (t % 2 === 0) {
        sub = clone(nodes[randInt(rng, 0, nodes.length - 1)]!);
        // Sometimes damage the copy: change a value or add a leaf.
        if (rng() < 0.5) {
          const target = allNodes(sub)[0]!;
          if (rng() < 0.5) target.val += 1; else if (!target.left) target.left = new TreeNode(0);
        }
      } else {
        sub = randomTree(rng, randInt(rng, 1, 4), () => randInt(rng, 0, 2));
      }
      const expected = refIsSubtree(root, sub);
      if (expected) trues++;
      expect(isSubtree(root, sub)).toBe(expected);
    }
    expect(trues).toBeGreaterThan(80);
  });
});

describe('L2 · O(n + m), deep trees', () => {
  it('a 50,000-node chain of 1s ending in 2 is not inside a 100,000-node chain of 1s', () => {
    const root = chain(100_000, 'left', () => 1);
    const sub = chain(50_000, 'left', (i) => (i === 49_999 ? 2 : 1));
    const start = performance.now();
    expect(isSubtree(root, sub)).toBe(false);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('the same pattern IS found when the big chain also ends in 2', () => {
    const root = chain(100_000, 'left', (i) => (i === 99_999 ? 2 : 1));
    const sub = chain(50_000, 'left', (i) => (i === 49_999 ? 2 : 1));
    const start = performance.now();
    expect(isSubtree(root, sub)).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a chain that matches except for the side of the bottom node', () => {
    const root = chain(100_000, 'right', () => 7);
    const sub = chain(30_000, 'right', () => 7)!;
    let bottom = sub;
    while (bottom.right) bottom = bottom.right;
    bottom.left = new TreeNode(7);
    expect(isSubtree(root, sub)).toBe(false);
  });

  it('finds a 10-level perfect subtree in an 18-level perfect tree of zeros', () => {
    const root = perfectTree(18, () => 0);
    const start = performance.now();
    expect(isSubtree(root, perfectTree(10, () => 0))).toBe(true);
    expect(isSubtree(root, perfectTree(19, () => 0))).toBe(false);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · find duplicate subtrees', () => {
  const shapes = (nodes: TreeNode[]): string[] => nodes.map(key).sort();

  it('the classic example', () => {
    const root = fromArray([1, 2, 3, 4, null, 2, 4, null, null, 4]);
    expect(shapes(findDuplicateSubtrees(root))).toEqual([key(fromArray([2, 4])), key(fromArray([4]))].sort());
  });

  it('returns one node per duplicated shape, even if it appears many times', () => {
    const root = perfectTree(3, () => 0); // four leaves 0, two [0, 0, 0] subtrees
    const result = findDuplicateSubtrees(root);
    expect(result.length).toBe(2);
    expect(shapes(result)).toEqual([key(fromArray([0])), key(fromArray([0, 0, 0]))].sort());
  });

  it('no duplicates, empty tree and single node give []', () => {
    expect(findDuplicateSubtrees(fromArray([1, 2, 3]))).toEqual([]);
    expect(findDuplicateSubtrees(null)).toEqual([]);
    expect(findDuplicateSubtrees(new TreeNode(5))).toEqual([]);
  });

  it('same values in different shapes are different subtrees', () => {
    const root = new TreeNode(0, fromArray([1, 2]), fromArray([1, null, 2]));
    expect(shapes(findDuplicateSubtrees(root))).toEqual([key(fromArray([2]))]);
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rng = mulberry32(560);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rng, randInt(rng, 0, 50), () => randInt(rng, 0, 2));
      expect(shapes(findDuplicateSubtrees(root))).toEqual(refDuplicates(root));
    }
  });
});
