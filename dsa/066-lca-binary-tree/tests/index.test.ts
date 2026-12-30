import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, lowestCommonAncestor, LCAIndex, lcaOfNodes } from '../src/index';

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
  const node = new TreeNode(Math.floor(rand() * 5)); // repeated values on purpose
  node.left = randomTree(rand, leftSize);
  node.right = randomTree(rand, n - 1 - leftSize);
  return node;
}

function allNodes(root: TreeNode | null): TreeNode[] {
  const out: TreeNode[] = [];
  const queue = root ? [root] : [];
  for (let h = 0; h < queue.length; h++) {
    const n = queue[h]!;
    out.push(n);
    if (n.left) queue.push(n.left);
    if (n.right) queue.push(n.right);
  }
  return out;
}

const byVal = (root: TreeNode | null, val: number) => allNodes(root).find((n) => n.val === val)!;

// Brute-force reference: list each node's ancestors (itself first), find the first shared one.
function bruteLca(root: TreeNode | null, targets: TreeNode[]): TreeNode | null {
  const parent = new Map<TreeNode, TreeNode | null>();
  for (const n of allNodes(root)) {
    if (!parent.has(n)) parent.set(n, null);
    if (n.left) parent.set(n.left, n);
    if (n.right) parent.set(n.right, n);
  }
  if (targets.length === 0 || targets.some((t) => !parent.has(t))) return null;
  const chain = (n: TreeNode) => {
    const out: TreeNode[] = [];
    for (let c: TreeNode | null = n; c; c = parent.get(c) ?? null) out.push(c);
    return out;
  };
  const shared = targets.map((t) => new Set(chain(t)));
  return chain(targets[0]!).find((a) => shared.every((s) => s.has(a))) ?? null;
}

function chain(n: number): { root: TreeNode; nodes: TreeNode[] } {
  const nodes = [new TreeNode(0)];
  for (let i = 1; i < n; i++) {
    const next = new TreeNode(i);
    if (i % 2) nodes[i - 1]!.left = next;
    else nodes[i - 1]!.right = next;
    nodes.push(next);
  }
  return { root: nodes[0]!, nodes };
}

const EXAMPLE = [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4];

describe('L1 · lowest common ancestor', () => {
  it('finds the split point of two nodes on different sides', () => {
    const root = fromArray(EXAMPLE);
    expect(lowestCommonAncestor(root, byVal(root, 5), byVal(root, 1))).toBe(root);
    expect(lowestCommonAncestor(root, byVal(root, 7), byVal(root, 4))).toBe(byVal(root, 2));
  });

  it('returns the ancestor itself when one node is below the other', () => {
    const root = fromArray(EXAMPLE);
    expect(lowestCommonAncestor(root, byVal(root, 5), byVal(root, 4))).toBe(byVal(root, 5));
    expect(lowestCommonAncestor(root, byVal(root, 8), byVal(root, 3))).toBe(root);
  });

  it('returns the node when p and q are the same node', () => {
    const root = fromArray(EXAMPLE);
    const six = byVal(root, 6);
    expect(lowestCommonAncestor(root, six, six)).toBe(six);
  });

  it('compares nodes by reference, not by value', () => {
    const root = fromArray([1, 1, 1, 1, 1]); // every value equal
    const [, a, b, c, d] = allNodes(root);
    expect(lowestCommonAncestor(root, c!, d!)).toBe(a);
    expect(lowestCommonAncestor(root, d!, b!)).toBe(root);
  });

  it('matches a brute-force reference on 300 random pairs', () => {
    const rand = mulberry32(66);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rand, 1 + Math.floor(rand() * 20));
      const nodes = allNodes(root);
      const p = nodes[Math.floor(rand() * nodes.length)]!;
      const q = nodes[Math.floor(rand() * nodes.length)]!;
      expect(lowestCommonAncestor(root, p, q)).toBe(bruteLca(root, [p, q]));
    }
  });
});

describe('L2 · many queries (binary lifting)', () => {
  it('answers the example queries', () => {
    const root = fromArray(EXAMPLE);
    const idx = new LCAIndex(root);
    expect(idx.query(byVal(root, 6), byVal(root, 4))).toBe(byVal(root, 5));
    expect(idx.query(byVal(root, 0), byVal(root, 8))).toBe(byVal(root, 1));
    expect(idx.query(byVal(root, 7), byVal(root, 7))).toBe(byVal(root, 7));
  });

  it('returns null when a node is not in the tree (same value, different node)', () => {
    const root = fromArray(EXAMPLE);
    const idx = new LCAIndex(root);
    expect(idx.query(byVal(root, 5), new TreeNode(4))).toBeNull();
    expect(new LCAIndex(null).query(root!, root!)).toBeNull();
  });

  it('matches a brute-force reference on random trees', () => {
    const rand = mulberry32(6602);
    for (let t = 0; t < 50; t++) {
      const root = randomTree(rand, 1 + Math.floor(rand() * 60));
      const nodes = allNodes(root);
      const idx = new LCAIndex(root);
      for (let k = 0; k < 20; k++) {
        const p = nodes[Math.floor(rand() * nodes.length)]!;
        const q = nodes[Math.floor(rand() * nodes.length)]!;
        expect(idx.query(p, q)).toBe(bruteLca(root, [p, q]));
      }
    }
  });

  it('handles a 100,000-deep tree', () => {
    const { root, nodes } = chain(100_000);
    const idx = new LCAIndex(root);
    expect(idx.query(nodes[99_999]!, nodes[123]!)).toBe(nodes[123]);
    expect(idx.query(nodes[50_000]!, nodes[99_998]!)).toBe(nodes[50_000]);
  });

  it('answers 50,000 queries on a 100,000-node tree quickly', () => {
    const rand = mulberry32(42);
    const root = randomTree(rand, 100_000);
    const nodes = allNodes(root);
    const start = performance.now();
    const idx = new LCAIndex(root);
    let rootHits = 0;
    for (let k = 0; k < 50_000; k++) {
      const p = nodes[Math.floor(rand() * nodes.length)]!;
      const q = nodes[Math.floor(rand() * nodes.length)]!;
      if (idx.query(p, q) === root) rootHits++;
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(rootHits).toBeGreaterThan(0);
    expect(idx.query(nodes[0]!, nodes[nodes.length - 1]!)).toBe(bruteLca(root, [nodes[0]!, nodes[nodes.length - 1]!]));
  });
});

describe('L3 · LCA of many nodes, some possibly missing', () => {
  it('returns null for an empty list or an empty tree', () => {
    const root = fromArray(EXAMPLE);
    expect(lcaOfNodes(root, [])).toBeNull();
    expect(lcaOfNodes(null, [new TreeNode(1)])).toBeNull();
  });

  it('returns the node itself for a single node', () => {
    const root = fromArray(EXAMPLE);
    expect(lcaOfNodes(root, [byVal(root, 7)])).toBe(byVal(root, 7));
  });

  it('finds the LCA of three or more nodes, ignoring repeats in the list', () => {
    const root = fromArray(EXAMPLE);
    expect(lcaOfNodes(root, [byVal(root, 7), byVal(root, 6), byVal(root, 4)])).toBe(byVal(root, 5));
    expect(lcaOfNodes(root, [byVal(root, 7), byVal(root, 4), byVal(root, 7)])).toBe(byVal(root, 2));
    expect(lcaOfNodes(root, [byVal(root, 6), byVal(root, 0), byVal(root, 8)])).toBe(root);
  });

  it('returns null when any node is not in the tree', () => {
    const root = fromArray(EXAMPLE);
    expect(lcaOfNodes(root, [byVal(root, 7), new TreeNode(4)])).toBeNull();
  });

  it('matches a brute-force reference on 300 random sets', () => {
    const rand = mulberry32(6603);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rand, 1 + Math.floor(rand() * 20));
      const nodes = allNodes(root);
      const k = 1 + Math.floor(rand() * 4);
      const picks = Array.from({ length: k }, () => nodes[Math.floor(rand() * nodes.length)]!);
      if (rand() < 0.2) picks.push(new TreeNode(0)); // sometimes a stranger
      expect(lcaOfNodes(root, picks)).toBe(bruteLca(root, picks));
    }
  });

  it('handles a 100,000-deep tree', () => {
    const { root, nodes } = chain(100_000);
    expect(lcaOfNodes(root, [nodes[99_999]!, nodes[70_000]!, nodes[80_000]!])).toBe(nodes[70_000]);
  });
});
