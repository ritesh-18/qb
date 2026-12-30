import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, rightSideView, verticalOrder } from '../src/index';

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
function refRightView(root: TreeNode | null): number[] {
  const view: number[] = [];
  // Pre-order visits each depth left to right, so the LAST value written for a depth is the rightmost.
  const visit = (n: TreeNode | null, d: number): void => {
    if (!n) return;
    view[d] = n.val;
    visit(n.left, d + 1);
    visit(n.right, d + 1);
  };
  visit(root, 0);
  return view;
}
function refVertical(root: TreeNode | null): number[][] {
  const items: { col: number; row: number; seq: number; val: number }[] = [];
  const visit = (n: TreeNode | null, col: number, row: number): void => {
    if (!n) return;
    items.push({ col, row, seq: items.length, val: n.val }); // pre-order: same row comes out left to right
    visit(n.left, col - 1, row + 1);
    visit(n.right, col + 1, row + 1);
  };
  visit(root, 0, 0);
  items.sort((a, b) => a.col - b.col || a.row - b.row || a.seq - b.seq);
  const out: number[][] = [];
  let last: number | null = null;
  for (const it of items) {
    if (it.col !== last) { out.push([]); last = it.col; }
    out[out.length - 1]!.push(it.val);
  }
  return out;
}

describe('L1 · right side view', () => {
  it('the classic example', () => {
    expect(rightSideView(fromArray([1, 2, 3, null, 5, null, 4]))).toEqual([1, 3, 4]);
  });

  it('a deeper left subtree is visible below the right one', () => {
    expect(rightSideView(fromArray([1, 2, 3, 4]))).toEqual([1, 3, 4]);
    expect(rightSideView(fromArray([1, 2, 3, null, 5, null, null, 6]))).toEqual([1, 3, 5, 6]);
  });

  it('empty tree, single node, and a right chain', () => {
    expect(rightSideView(null)).toEqual([]);
    expect(rightSideView(new TreeNode(-8))).toEqual([-8]);
    expect(rightSideView(fromArray([1, null, 3]))).toEqual([1, 3]);
  });

  it('duplicates and negative values', () => {
    expect(rightSideView(fromArray([0, -1, -1, -2, -2]))).toEqual([0, -1, -2]);
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rng = mulberry32(59);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rng, randInt(rng, 0, 80), () => randInt(rng, -100, 100));
      expect(rightSideView(root)).toEqual(refRightView(root));
    }
  });
});

describe('L2 · large and deep trees', () => {
  it('a 100,000-node left chain shows every node', () => {
    const start = performance.now();
    const view = rightSideView(chain(100_000, 'left'));
    expect(performance.now() - start).toBeLessThan(1500);
    expect(view.length).toBe(100_000);
    expect(view[99_999]).toBe(100_000);
  });

  it('a perfect tree of 262,143 nodes shows its right edge', () => {
    const start = performance.now();
    const view = rightSideView(perfectTree(18));
    expect(performance.now() - start).toBeLessThan(1500);
    expect(view).toEqual(Array.from({ length: 18 }, (_, d) => 2 ** (d + 1) - 1));
  });

  it('a short right side and a deep left side: the left takes over below', () => {
    const root = new TreeNode(0, chain(80_000, 'right', (i) => -(i + 1)), new TreeNode(99));
    const view = rightSideView(root);
    expect(view.length).toBe(80_001);
    expect(view.slice(0, 3)).toEqual([0, 99, -2]);
    expect(view[80_000]).toBe(-80_000);
  });

  it('a 100,000-node random tree matches the deepest-rightmost rule', () => {
    const rng = mulberry32(5959);
    const root = randomTree(rng, 100_000, (i) => i);
    // Independent check: iterative DFS visiting right before left; the first node seen at each depth is visible.
    const expected: number[] = [];
    const stack: [TreeNode, number][] = [[root!, 0]];
    while (stack.length) {
      const [n, d] = stack.pop()!;
      if (expected.length === d) expected.push(n.val);
      if (n.left) stack.push([n.left, d + 1]);
      if (n.right) stack.push([n.right, d + 1]);
    }
    expect(rightSideView(root)).toEqual(expected);
  });
});

describe('L3 · vertical order', () => {
  it('the classic example', () => {
    expect(verticalOrder(fromArray([3, 9, 20, null, null, 15, 7]))).toEqual([[9], [3, 15], [20], [7]]);
  });

  it('nodes in the same row and column come out left to right', () => {
    expect(verticalOrder(fromArray([3, 9, 8, 4, 0, 1, 7]))).toEqual([[4], [9], [3, 0, 1], [8], [7]]);
  });

  it('top to bottom wins over subtree order inside a column', () => {
    // Columns mix nodes from both subtrees at different depths; the shallower node always comes first.
    const root = fromArray([1, 2, 3, null, 4, 5, null, null, 6, 7]);
    expect(verticalOrder(root)).toEqual(refVertical(root));
    expect(verticalOrder(fromArray([3, 9, 8, 4, 0, 1, 7, null, null, null, 2, 5]))).toEqual([[4], [9, 5], [3, 0, 1], [8, 2], [7]]);
  });

  it('empty tree and single node', () => {
    expect(verticalOrder(null)).toEqual([]);
    expect(verticalOrder(new TreeNode(1))).toEqual([[1]]);
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rng = mulberry32(590);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rng, randInt(rng, 0, 60), () => randInt(rng, -20, 20));
      expect(verticalOrder(root)).toEqual(refVertical(root));
    }
  });

  it('a 100,000-node left chain gives 100,000 columns', () => {
    const cols = verticalOrder(chain(100_000, 'left'));
    expect(cols.length).toBe(100_000);
    expect(cols[0]).toEqual([100_000]);
    expect(cols[99_999]).toEqual([1]);
  });
});
