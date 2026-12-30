import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, levelOrder, zigzagLevelOrder } from '../src/index';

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

// Brute-force reference: DFS that drops each value into the list for its depth.
function refLevels(root: TreeNode | null): number[][] {
  const out: number[][] = [];
  const visit = (n: TreeNode | null, d: number): void => {
    if (!n) return;
    (out[d] ??= []).push(n.val);
    visit(n.left, d + 1);
    visit(n.right, d + 1);
  };
  visit(root, 0);
  return out;
}

describe('L1 · level order traversal', () => {
  it('the classic example', () => {
    expect(levelOrder(fromArray([3, 9, 20, null, null, 15, 7]))).toEqual([[3], [9, 20], [15, 7]]);
  });

  it('empty tree gives [], a single node gives [[val]]', () => {
    expect(levelOrder(null)).toEqual([]);
    expect(levelOrder(new TreeNode(-1))).toEqual([[-1]]);
  });

  it('keeps left-to-right order across different parents', () => {
    // Level 2 has a right child of the left node and a left child of the right node.
    expect(levelOrder(fromArray([1, 2, 3, null, 4, 5, null, 6, null, null, 7]))).toEqual([[1], [2, 3], [4, 5], [6, 7]]);
  });

  it('handles duplicates, negatives and large values', () => {
    const big = Number.MAX_SAFE_INTEGER;
    expect(levelOrder(fromArray([0, -big, big, 0, 0]))).toEqual([[0], [-big, big], [0, 0]]);
  });

  it('matches a brute-force reference on 300 random trees', () => {
    const rng = mulberry32(58);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rng, randInt(rng, 0, 80), () => randInt(rng, -100, 100));
      expect(levelOrder(root)).toEqual(refLevels(root));
    }
  });
});

describe('L2 · large and deep trees', () => {
  it('a 100,000-node chain gives 100,000 levels of one value each', () => {
    const root = chain(100_000, 'left');
    const start = performance.now();
    const levels = levelOrder(root);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(levels.length).toBe(100_000);
    expect(levels[0]).toEqual([1]);
    expect(levels[99_999]).toEqual([100_000]);
  });

  it('a perfect tree of 262,143 nodes has 18 levels, the last with 131,072 values', () => {
    const root = perfectTree(18);
    const start = performance.now();
    const levels = levelOrder(root);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(levels.length).toBe(18);
    expect(levels[17]!.length).toBe(131_072);
    expect(levels[17]![0]).toBe(131_072);
    expect(levels[17]![131_071]).toBe(262_143);
  });

  it('a large random tree matches level sizes computed independently', () => {
    const rng = mulberry32(5858);
    const root = randomTree(rng, 100_000, (i) => i);
    // Depth of every node via an explicit stack, so the check itself can't overflow.
    const counts: number[] = [];
    const stack: [TreeNode, number][] = [[root!, 0]];
    while (stack.length) {
      const [n, d] = stack.pop()!;
      counts[d] = (counts[d] ?? 0) + 1;
      if (n.left) stack.push([n.left, d + 1]);
      if (n.right) stack.push([n.right, d + 1]);
    }
    const start = performance.now();
    const levels = levelOrder(root);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(levels.map((l) => l.length)).toEqual(counts);
  });

  it('a "broom": a long handle and then a wide perfect tree', () => {
    const root = chain(50_000, 'right')!;
    let end = root;
    while (end.right) end = end.right;
    end.left = perfectTree(16, () => 0);
    const levels = levelOrder(root);
    expect(levels.length).toBe(50_000 + 16);
    expect(levels[49_999]).toEqual([50_000]);
    expect(levels[levels.length - 1]!.length).toBe(32_768);
  });
});

describe('L3 · zigzag level order', () => {
  it('the classic example', () => {
    expect(zigzagLevelOrder(fromArray([3, 9, 20, null, null, 15, 7]))).toEqual([[3], [20, 9], [15, 7]]);
  });

  it('reverses every other level of a perfect tree', () => {
    expect(zigzagLevelOrder(fromArray([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]))).toEqual([
      [1], [3, 2], [4, 5, 6, 7], [15, 14, 13, 12, 11, 10, 9, 8],
    ]);
  });

  it('empty and single-node trees', () => {
    expect(zigzagLevelOrder(null)).toEqual([]);
    expect(zigzagLevelOrder(new TreeNode(5))).toEqual([[5]]);
  });

  it('matches the reference (odd levels reversed) on 300 random trees', () => {
    const rng = mulberry32(580);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rng, randInt(rng, 0, 80), () => randInt(rng, -100, 100));
      const expected = refLevels(root).map((lvl, i) => (i % 2 ? [...lvl].reverse() : lvl));
      expect(zigzagLevelOrder(root)).toEqual(expected);
    }
  });

  it('a 100,000-node chain works without recursion', () => {
    const levels = zigzagLevelOrder(chain(100_000, 'right'));
    expect(levels.length).toBe(100_000);
    expect(levels[12_345]).toEqual([12_346]);
  });
});
