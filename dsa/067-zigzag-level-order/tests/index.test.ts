import { describe, it, expect } from 'vitest';
import { TreeNode, NaryNode, fromArray, zigzagLevelOrder, zigzagNary } from '../src/index';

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
  const node = new TreeNode(Math.floor(rand() * 41) - 20);
  node.left = randomTree(rand, leftSize);
  node.right = randomTree(rand, n - 1 - leftSize);
  return node;
}

function randomNary(rand: () => number, n: number): NaryNode | null {
  if (n === 0) return null;
  const root = new NaryNode(Math.floor(rand() * 100));
  const all = [root];
  for (let i = 1; i < n; i++) {
    const child = new NaryNode(Math.floor(rand() * 100) - 50);
    all[Math.floor(rand() * all.length)]!.children.push(child);
    all.push(child);
  }
  return root;
}

// Brute-force reference: DFS collecting values by depth, then reverse every odd level.
function bruteZigzag(root: TreeNode | null): number[][] {
  const levels: number[][] = [];
  const dfs = (n: TreeNode | null, d: number) => {
    if (!n) return;
    (levels[d] ??= []).push(n.val);
    dfs(n.left, d + 1);
    dfs(n.right, d + 1);
  };
  dfs(root, 0);
  return levels.map((l, d) => (d % 2 ? [...l].reverse() : l));
}

function bruteNary(root: NaryNode | null): number[][] {
  const levels: number[][] = [];
  const dfs = (n: NaryNode, d: number) => {
    (levels[d] ??= []).push(n.val);
    for (const c of n.children) dfs(c, d + 1);
  };
  if (root) dfs(root, 0);
  return levels.map((l, d) => (d % 2 ? [...l].reverse() : l));
}

/** Complete binary tree with values 1..n in level order. */
function complete(n: number): TreeNode | null {
  return fromArray(Array.from({ length: n }, (_, i) => i + 1));
}

describe('L1 · zigzag level order', () => {
  it('returns [] for an empty tree and one level for a single node', () => {
    expect(zigzagLevelOrder(null)).toEqual([]);
    expect(zigzagLevelOrder(fromArray([-4]))).toEqual([[-4]]);
  });

  it('solves the standard example', () => {
    expect(zigzagLevelOrder(fromArray([3, 9, 20, null, null, 15, 7]))).toEqual([[3], [20, 9], [15, 7]]);
  });

  it('alternates direction on every level', () => {
    expect(zigzagLevelOrder(complete(15))).toEqual([[1], [3, 2], [4, 5, 6, 7], [15, 14, 13, 12, 11, 10, 9, 8]]);
  });

  it('handles gaps and lopsided trees', () => {
    expect(zigzagLevelOrder(fromArray([1, 2, 3, 4, null, null, 5]))).toEqual([[1], [3, 2], [4, 5]]);
    expect(zigzagLevelOrder(fromArray([1, 2, null, 3, null, 4]))).toEqual([[1], [2], [3], [4]]);
  });

  it('keeps duplicate values', () => {
    expect(zigzagLevelOrder(fromArray([0, 0, 0, 0, 0]))).toEqual([[0], [0, 0], [0, 0]]);
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rand = mulberry32(67);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rand, Math.floor(rand() * 40));
      expect(zigzagLevelOrder(root)).toEqual(bruteZigzag(root));
    }
  });
});

describe('L2 · O(n), any shape', () => {
  it('handles a complete tree of 300,000 nodes quickly (very wide levels)', () => {
    const root = complete(300_000);
    const start = performance.now();
    const out = zigzagLevelOrder(root);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out).toHaveLength(19);
    expect(out[1]).toEqual([3, 2]);
    expect(out[17]![0]).toBe(262_143); // odd level: rightmost first
    expect(out[18]![0]).toBe(262_144); // even level: leftmost first
  });

  it('handles a 100,000-deep chain', () => {
    const root = new TreeNode(0);
    let cur = root;
    for (let i = 1; i < 100_000; i++) {
      cur.right = new TreeNode(i);
      cur = cur.right;
    }
    const out = zigzagLevelOrder(root);
    expect(out).toHaveLength(100_000);
    expect(out[99_999]).toEqual([99_999]);
  });

  it('matches the reference on a random 50,000-node tree', () => {
    const root = randomTree(mulberry32(5), 50_000);
    expect(zigzagLevelOrder(root)).toEqual(bruteZigzag(root));
  });

  it('does not modify the tree', () => {
    const root = fromArray([1, 2, 3, 4, 5, 6, 7]);
    zigzagLevelOrder(root);
    expect(zigzagLevelOrder(root)).toEqual([[1], [3, 2], [4, 5, 6, 7]]);
    expect(root!.left!.val).toBe(2);
  });
});

describe('L3 · N-ary zigzag', () => {
  it('handles an empty tree and a single node', () => {
    expect(zigzagNary(null)).toEqual([]);
    expect(zigzagNary(new NaryNode(5))).toEqual([[5]]);
  });

  it('solves a small example', () => {
    const root = new NaryNode(1, [
      new NaryNode(2, [new NaryNode(5), new NaryNode(6)]),
      new NaryNode(3),
      new NaryNode(4, [new NaryNode(7), new NaryNode(8), new NaryNode(9)]),
    ]);
    expect(zigzagNary(root)).toEqual([[1], [4, 3, 2], [5, 6, 7, 8, 9]]);
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rand = mulberry32(6767);
    for (let t = 0; t < 300; t++) {
      const root = randomNary(rand, Math.floor(rand() * 40));
      expect(zigzagNary(root)).toEqual(bruteNary(root));
    }
  });

  it('handles a node with 200,000 children quickly', () => {
    const kids = Array.from({ length: 200_000 }, (_, i) => new NaryNode(i));
    const start = performance.now();
    const out = zigzagNary(new NaryNode(-1, kids));
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out[1]![0]).toBe(199_999);
    expect(out[1]![199_999]).toBe(0);
  });
});
