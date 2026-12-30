import { describe, it, expect } from 'vitest';
import { TreeNode, fromArray, toArray, serialize, deserialize, serializeBST, deserializeBST } from '../src/index';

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

function randomTree(rand: () => number, n: number, lo: number, hi: number): TreeNode | null {
  if (n === 0) return null;
  const leftSize = Math.floor(rand() * n);
  const node = new TreeNode(lo + Math.floor(rand() * (hi - lo + 1)));
  node.left = randomTree(rand, leftSize, lo, hi);
  node.right = randomTree(rand, n - 1 - leftSize, lo, hi);
  return node;
}

function bstFromSorted(vals: number[], lo = 0, hi = vals.length - 1, rand = mulberry32(1)): TreeNode | null {
  if (lo > hi) return null;
  const mid = lo + Math.floor(rand() * (hi - lo + 1)); // random root → random shape
  return new TreeNode(vals[mid]!, bstFromSorted(vals, lo, mid - 1, rand), bstFromSorted(vals, mid + 1, hi, rand));
}

function deepTree(n: number, side: (i: number) => 'left' | 'right', valueAt: (i: number) => number = (i) => i): TreeNode {
  const root = new TreeNode(valueAt(0));
  let cur = root;
  for (let i = 1; i < n; i++) {
    const next = new TreeNode(valueAt(i));
    cur[side(i)] = next;
    cur = next;
  }
  return root;
}

const roundTrip = (root: TreeNode | null) => deserialize(serialize(root));

describe('L1 · serialize and deserialize any binary tree', () => {
  it('round-trips the empty tree and a single node', () => {
    expect(typeof serialize(null)).toBe('string');
    expect(roundTrip(null)).toBeNull();
    expect(toArray(roundTrip(fromArray([0])))).toEqual([0]);
  });

  it('round-trips the standard example', () => {
    const shape = [1, 2, 3, null, null, 4, 5];
    expect(toArray(roundTrip(fromArray(shape)))).toEqual(shape);
  });

  it('keeps negative and extreme values exactly', () => {
    const shape = [Number.MIN_SAFE_INTEGER, -1, Number.MAX_SAFE_INTEGER, null, -1_000_000_007, 0];
    expect(toArray(roundTrip(fromArray(shape)))).toEqual(shape);
  });

  it('keeps the shape when all values are equal', () => {
    const shape = [7, 7, null, 7, null, null, 7];
    expect(toArray(roundTrip(fromArray(shape)))).toEqual(shape);
  });

  it('builds a new tree rather than returning the original nodes', () => {
    const root = fromArray([1, 2, 3]);
    const copy = roundTrip(root);
    expect(copy).not.toBe(root);
    expect(copy?.left).not.toBe(root?.left);
  });

  it('round-trips 300 random trees', () => {
    const rand = mulberry32(65);
    for (let t = 0; t < 300; t++) {
      const root = randomTree(rand, Math.floor(rand() * 30), -1000, 1000);
      expect(toArray(roundTrip(root))).toEqual(toArray(root));
    }
  });
});

describe('L2 · O(n), no recursion', () => {
  it('round-trips a random 200,000-node tree quickly', () => {
    const root = randomTree(mulberry32(9), 200_000, -1e9, 1e9);
    const start = performance.now();
    const copy = roundTrip(root);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(toArray(copy)).toEqual(toArray(root));
  });

  it('round-trips a 100,000-deep left chain', () => {
    const root = deepTree(100_000, () => 'left');
    expect(toArray(roundTrip(root))).toEqual(toArray(root));
  });

  it('round-trips a 100,000-deep zigzag', () => {
    const root = deepTree(100_000, (i) => (i % 2 ? 'right' : 'left'), (i) => -i - 1);
    expect(toArray(roundTrip(root))).toEqual(toArray(root));
  });

  it('produces output that grows linearly with the tree', () => {
    const root = deepTree(100_000, () => 'right', () => 1);
    expect(serialize(root).length).toBeLessThan(100_000 * 12);
  });
});

describe('L3 · compact BST format', () => {
  it('uses preorder values with no null markers', () => {
    expect(serializeBST(fromArray([5, 3, 8, 1, 4]))).toBe('5,3,1,4,8');
    expect(serializeBST(fromArray([0, -5, 5]))).toBe('0,-5,5');
    expect(serializeBST(null)).toBe('');
  });

  it('rebuilds the exact tree from the compact string', () => {
    expect(deserializeBST('')).toBeNull();
    expect(toArray(deserializeBST('5,3,1,4,8'))).toEqual([5, 3, 8, 1, 4]);
    expect(toArray(deserializeBST('10,20,15,30'))).toEqual([10, null, 20, 15, 30]);
  });

  it('round-trips 300 random BSTs', () => {
    const rand = mulberry32(6565);
    for (let t = 0; t < 300; t++) {
      const n = Math.floor(rand() * 30);
      const set = new Set<number>();
      while (set.size < n) set.add(Math.floor(rand() * 2000) - 1000);
      const root = bstFromSorted([...set].sort((a, b) => a - b), 0, n - 1, rand);
      expect(toArray(deserializeBST(serializeBST(root)))).toEqual(toArray(root));
    }
  });

  it('round-trips 100,000-deep BSTs (sorted and reverse-sorted chains)', () => {
    const right = deepTree(100_000, () => 'right', (i) => i);
    const left = deepTree(100_000, () => 'left', (i) => -i - 1);
    expect(toArray(deserializeBST(serializeBST(right)))).toEqual(toArray(right));
    expect(toArray(deserializeBST(serializeBST(left)))).toEqual(toArray(left));
  });

  it('rebuilds a 200,000-node BST quickly', () => {
    const vals = Array.from({ length: 200_000 }, (_, i) => i * 3 - 300_000);
    const root = bstFromSorted(vals, 0, vals.length - 1, mulberry32(3));
    const data = serializeBST(root);
    const start = performance.now();
    const copy = deserializeBST(data);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(serializeBST(copy)).toBe(data);
  });
});
