import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, verticalOrder, verticalTraversal } from '../src/index';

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

interface Item { col: number; row: number; pos: number; val: number }

/** Every node with its column, row and left-to-right position inside its row. */
function items(root: TreeNode | null): Item[] {
  const out: Item[] = [];
  let level: { n: TreeNode; col: number }[] = root ? [{ n: root, col: 0 }] : [];
  for (let row = 0; level.length; row++) {
    const next: typeof level = [];
    level.forEach(({ n, col }, pos) => {
      out.push({ col, row, pos, val: n.val });
      if (n.left) next.push({ n: n.left, col: col - 1 });
      if (n.right) next.push({ n: n.right, col: col + 1 });
    });
    level = next;
  }
  return out;
}

// Brute-force references: sort everything with the rule, then group by column.
function group(sorted: Item[]): number[][] {
  const out: number[][] = [];
  let last: number | null = null;
  for (const it of sorted) {
    if (it.col !== last) out.push([]);
    out[out.length - 1]!.push(it.val);
    last = it.col;
  }
  return out;
}
const bruteVertical = (root: TreeNode | null) =>
  group(items(root).sort((a, b) => a.col - b.col || a.row - b.row || a.pos - b.pos));
const bruteTraversal = (root: TreeNode | null) =>
  group(items(root).sort((a, b) => a.col - b.col || a.row - b.row || a.val - b.val));

/** A right spine of n nodes, each with a left child: about 2n nodes, n + 1 columns, n deep. */
function comb(n: number): TreeNode {
  const root = new TreeNode(0);
  let cur = root;
  for (let i = 1; i < n; i++) {
    cur.left = new TreeNode(-i);
    cur.right = new TreeNode(i);
    cur = cur.right;
  }
  return root;
}

describe('L1 · vertical order (BFS order inside a column)', () => {
  it('returns [] for an empty tree and [[v]] for a single node', () => {
    expect(verticalOrder(null)).toEqual([]);
    expect(verticalOrder(fromArray([-1]))).toEqual([[-1]]);
  });

  it('solves the standard example', () => {
    expect(verticalOrder(fromArray([3, 9, 20, null, null, 15, 7]))).toEqual([[9], [3, 15], [20], [7]]);
  });

  it('keeps left-to-right order for nodes in the same row and column', () => {
    //        3
    //      /   \
    //     9     8
    //    / \   / \
    //   4   0 1   7       0 and 1 share row 2 and column 0: 0 comes first (it is further left)
    expect(verticalOrder(fromArray([3, 9, 8, 4, 0, 1, 7]))).toEqual([[4], [9], [3, 0, 1], [8], [7]]);
  });

  it('orders by row, not by DFS visit order', () => {
    // 4 sits deep in the LEFT subtree but lands in column 1 with 5; 5 is higher, so it comes first.
    const root = fromArray([1, 2, 5, null, 3, null, null, null, 4]);
    expect(verticalOrder(root)).toEqual([[2], [1, 3], [5, 4]]);
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rand = mulberry32(70);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rand, Math.floor(rand() * 30));
      expect(verticalOrder(root)).toEqual(bruteVertical(root));
    }
  });
});

describe('L2 · O(n), deep and wide trees', () => {
  it('handles a 100,000-deep comb with 100,001 columns quickly', () => {
    const start = performance.now();
    const out = verticalOrder(comb(100_000));
    expect(performance.now() - start).toBeLessThan(1500);
    // Spine node i is in column i; its left neighbour -(i+1) hangs off spine node i, in column i - 1.
    // Columns run from -1 to 99,999.
    expect(out).toHaveLength(100_001);
    expect(out[0]).toEqual([-1]);
    expect(out[1]).toEqual([0, -2]);
    expect(out[100_000]).toEqual([99_999]);
  });

  it('handles a 100,000-deep left chain', () => {
    const root = new TreeNode(0);
    let cur = root;
    for (let i = 1; i < 100_000; i++) {
      cur.left = new TreeNode(i);
      cur = cur.left;
    }
    const out = verticalOrder(root);
    expect(out).toHaveLength(100_000);
    expect(out[0]).toEqual([99_999]);
    expect(out[99_999]).toEqual([0]);
  });

  it('handles a complete tree of 200,000 nodes quickly', () => {
    const root = fromArray(Array.from({ length: 200_000 }, (_, i) => i));
    const start = performance.now();
    const out = verticalOrder(root);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out.reduce((s, col) => s + col.length, 0)).toBe(200_000);
  });

  it('matches the reference on a random 20,000-node tree', () => {
    const root = randomTree(mulberry32(3), 20_000);
    expect(verticalOrder(root)).toEqual(bruteVertical(root));
  });
});

describe('L3 · vertical traversal (ties sorted by value)', () => {
  it('returns [] for an empty tree', () => {
    expect(verticalTraversal(null)).toEqual([]);
  });

  it('sorts nodes that share a row and column by value', () => {
    // 6 and 5 share row 2, column 0. BFS order is 6, 5; sorted order is 5, 6.
    expect(verticalTraversal(fromArray([1, 2, 3, 4, 6, 5, 7]))).toEqual([[4], [2], [1, 5, 6], [3], [7]]);
  });

  it('keeps row order before value order', () => {
    // Column 0 holds 1 (row 0) and then 0 (row 2): row wins even though 0 < 1.
    expect(verticalTraversal(fromArray([1, 2, 3, null, 0]))).toEqual([[2], [1, 0], [3]]);
  });

  it('handles negative values and duplicates', () => {
    expect(verticalTraversal(fromArray([0, -5, -5, null, -1, -2]))).toEqual([[-5], [0, -2, -1], [-5]]);
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rand = mulberry32(7070);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rand, Math.floor(rand() * 30));
      expect(verticalTraversal(root)).toEqual(bruteTraversal(root));
    }
  });

  it('handles a 100,000-deep comb', () => {
    const out = verticalTraversal(comb(100_000));
    expect(out).toHaveLength(100_001);
    // Column 50,000 holds 50,000 (row 50,000) and -50,002 (row 50,002): row order beats value order.
    expect(out[50_001]).toEqual([50_000, -50_002]);
  });
});
