import { describe, it, expect } from 'vitest';
import { robCircle, robTree, fromArray, TreeNode } from '../src/index';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute force for the circle: every subset with no two neighbours, where 0 and n-1 are neighbours.
function bruteCircle(nums: number[]): number {
  const n = nums.length;
  let best = 0;
  for (let mask = 0; mask < 1 << n; mask++) {
    if (mask & (mask >> 1)) continue;
    if (n > 1 && mask & 1 && mask & (1 << (n - 1))) continue;
    let sum = 0;
    for (let i = 0; i < n; i++) if (mask & (1 << i)) sum += nums[i]!;
    best = Math.max(best, sum);
  }
  return best;
}

// Brute force for a tree: list nodes with parent links, then try every subset.
function bruteTree(root: TreeNode | null): number {
  const nodes: TreeNode[] = [];
  const parent: number[] = [];
  const walk = (node: TreeNode | null, p: number) => {
    if (!node) return;
    const id = nodes.length;
    nodes.push(node);
    parent.push(p);
    walk(node.left, id);
    walk(node.right, id);
  };
  walk(root, -1);
  let best = 0;
  for (let mask = 0; mask < 1 << nodes.length; mask++) {
    let ok = true;
    let sum = 0;
    for (let i = 0; i < nodes.length && ok; i++) {
      if (!(mask & (1 << i))) continue;
      const p = parent[i]!;
      if (p >= 0 && mask & (1 << p)) ok = false;
      sum += nodes[i]!.val;
    }
    if (ok) best = Math.max(best, sum);
  }
  return best;
}

describe('L1 · houses in a circle', () => {
  it('solves the small examples', () => {
    expect(robCircle([2, 3, 2])).toBe(3);
    expect(robCircle([1, 2, 3, 1])).toBe(4);
    expect(robCircle([1, 2, 3])).toBe(3);
  });

  it('handles empty, one and two houses', () => {
    expect(robCircle([])).toBe(0);
    expect(robCircle([7])).toBe(7);
    expect(robCircle([7, 3])).toBe(7);
  });

  it('the first and last house are neighbours', () => {
    // A straight street would give 5 + 5 = 10; in a circle that's not allowed.
    expect(robCircle([5, 1, 1, 5])).toBe(6);
    expect(robCircle([4, 4, 4, 4, 4])).toBe(8);
  });

  it('rejects negative amounts', () => {
    expect(() => robCircle([3, -1])).toThrow(RangeError);
  });
});

describe('L2 · linear time, constant space', () => {
  it('matches brute force on random circles', () => {
    const r = rng(113);
    for (let i = 0; i < 300; i++) {
      const n = Math.floor(r() * 15);
      const nums = Array.from({ length: n }, () => Math.floor(r() * 40));
      expect(robCircle(nums)).toBe(bruteCircle(nums));
    }
  });

  it('handles large values', () => {
    expect(robCircle([1e9, 1, 1e9, 1, 1e9])).toBe(2e9);
    expect(robCircle([1e9, 1e9, 1e9, 1e9])).toBe(2e9);
  });

  it('300,000 houses finish quickly', () => {
    const r = rng(5);
    const nums = Array.from({ length: 300_000 }, () => Math.floor(r() * 1000));
    const start = performance.now();
    const total = robCircle(nums);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(total).toBeGreaterThan(0);
  });

  it('an even-length alternating circle takes one full half', () => {
    const nums = Array.from({ length: 100_000 }, (_, i) => (i % 2 === 0 ? 3 : 2));
    expect(robCircle(nums)).toBe(150_000);
  });
});

describe('L3 · houses in a binary tree', () => {
  it('solves the small examples', () => {
    expect(robTree(fromArray([3, 2, 3, null, 3, null, 1]))).toBe(7);
    expect(robTree(fromArray([3, 4, 5, 1, 3, null, 1]))).toBe(9);
  });

  it('handles an empty tree and a single node', () => {
    expect(robTree(null)).toBe(0);
    expect(robTree(fromArray([10]))).toBe(10);
  });

  it('skipping two levels can beat alternating levels', () => {
    // A chain 1-2-3-100: the best is 2 + 100, which are not on alternating levels from the root.
    expect(robTree(fromArray([1, 2, null, 3, null, 100]))).toBe(102);
    expect(robTree(fromArray([2, 1, 3, null, 4]))).toBe(7);
  });

  it('matches brute force on random trees', () => {
    const r = rng(31);
    for (let i = 0; i < 150; i++) {
      const size = 1 + Math.floor(r() * 12);
      const values: (number | null)[] = [];
      let real = 0;
      while (real < size) {
        if (values.length > 0 && r() < 0.25) values.push(null);
        else {
          values.push(Math.floor(r() * 30));
          real++;
        }
      }
      const root = fromArray(values);
      expect(robTree(root)).toBe(bruteTree(root));
    }
  });

  it('handles a deep chain and a 100,000-node tree quickly', () => {
    let chain: TreeNode | null = null;
    for (let i = 0; i < 5000; i++) chain = new TreeNode(1, chain, null);
    expect(robTree(chain)).toBe(2500);

    const big = fromArray(Array.from({ length: 100_000 }, (_, i) => i % 7));
    const start = performance.now();
    const total = robTree(big);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(total).toBeGreaterThan(0);
  });
});
