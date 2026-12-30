import { describe, it, expect } from 'vitest';
import { validTree, UnionFind, findRedundantConnection } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute-force reference: a tree is connected and has no cycle. Check both with a plain DFS.
function bruteValidTree(n: number, edges: [number, number][]): boolean {
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of edges) {
    adj[a]!.push(b);
    adj[b]!.push(a);
  }
  const seen = new Set<number>([0]);
  const stack: [number, number][] = [[0, -1]];
  let cycle = false;
  while (stack.length) {
    const [u, from] = stack.pop()!;
    let skippedParentEdge = false;
    for (const v of adj[u]!) {
      if (v === from && !skippedParentEdge) {
        skippedParentEdge = true; // the edge we came in on (once; a duplicate edge is a cycle)
        continue;
      }
      if (seen.has(v)) cycle = true;
      else {
        seen.add(v);
        stack.push([v, u]);
      }
    }
  }
  return !cycle && seen.size === n;
}

// A random tree on n nodes (each node i > 0 attaches to an earlier node), with relabelled nodes.
function randomTree(rand: () => number, n: number): [number, number][] {
  const label = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [label[i], label[j]] = [label[j]!, label[i]!];
  }
  const edges: [number, number][] = [];
  for (let i = 1; i < n; i++) edges.push([label[i]!, label[Math.floor(rand() * i)]!]);
  return edges;
}

describe('L1 · is it a valid tree?', () => {
  it('solves the two classic examples', () => {
    expect(validTree(5, [[0, 1], [0, 2], [0, 3], [1, 4]])).toBe(true);
    expect(validTree(5, [[0, 1], [1, 2], [2, 3], [1, 3], [1, 4]])).toBe(false);
  });

  it('a single node with no edges is a tree', () => {
    expect(validTree(1, [])).toBe(true);
  });

  it('the right number of edges is not enough: a cycle plus an isolated node', () => {
    expect(validTree(4, [[0, 1], [1, 2], [2, 0]])).toBe(false);
  });

  it('disconnected forests, self-loops and duplicate edges are not trees', () => {
    expect(validTree(4, [[0, 1], [2, 3]])).toBe(false);
    expect(validTree(2, [[0, 0]])).toBe(false);
    expect(validTree(3, [[0, 1], [1, 0]])).toBe(false);
  });

  it('rejects bad input', () => {
    expect(() => validTree(0, [])).toThrow(RangeError);
    expect(() => validTree(3, [[0, 3], [0, 1]])).toThrow(RangeError);
  });

  it('matches a brute-force DFS on 400 random graphs', () => {
    const rand = mulberry32(100);
    for (let t = 0; t < 400; t++) {
      const n = 1 + Math.floor(rand() * 9);
      let edges: [number, number][];
      if (rand() < 0.5) {
        edges = randomTree(rand, n);
        if (rand() < 0.5 && edges.length > 0) edges.splice(Math.floor(rand() * edges.length), 1);
        if (rand() < 0.5) edges.push([Math.floor(rand() * n), Math.floor(rand() * n)]);
      } else {
        edges = Array.from({ length: Math.floor(rand() * (n + 1)) }, (): [number, number] => [
          Math.floor(rand() * n),
          Math.floor(rand() * n),
        ]);
      }
      expect(validTree(n, edges)).toBe(bruteValidTree(n, edges));
    }
  });
});

describe('L2 · union-find', () => {
  it('tracks sets, sizes and components', () => {
    const uf = new UnionFind(6);
    expect(uf.components).toBe(6);
    expect(uf.union(0, 1)).toBe(true);
    expect(uf.union(1, 2)).toBe(true);
    expect(uf.union(0, 2)).toBe(false);
    expect(uf.union(3, 4)).toBe(true);
    expect(uf.connected(0, 2)).toBe(true);
    expect(uf.connected(2, 3)).toBe(false);
    expect(uf.components).toBe(3);
    expect(uf.componentSize(1)).toBe(3);
    expect(uf.componentSize(5)).toBe(1);
    expect(uf.find(0)).toBe(uf.find(2));
  });

  it('a union of an element with itself changes nothing', () => {
    const uf = new UnionFind(2);
    expect(uf.union(1, 1)).toBe(false);
    expect(uf.components).toBe(2);
  });

  it('rejects elements outside the range', () => {
    const uf = new UnionFind(3);
    expect(() => uf.find(3)).toThrow(RangeError);
    expect(() => uf.union(-1, 0)).toThrow(RangeError);
    expect(() => uf.connected(0, 1.5)).toThrow(RangeError);
  });

  it('stays fast on long chains: 200,000 unions and 400,000 finds', () => {
    const n = 200_000;
    const uf = new UnionFind(n);
    const start = performance.now();
    for (let i = 0; i + 1 < n; i++) uf.union(i, i + 1);
    for (let i = 0; i + 1 < n; i += 2) uf.union(i + 1, i); // already joined
    for (let k = 0; k < 200_000; k++) uf.find(0);
    for (let k = 0; k < 200_000; k++) uf.find(n - 1 - (k % n));
    expect(performance.now() - start).toBeLessThan(1500);
    expect(uf.components).toBe(1);
    expect(uf.componentSize(12345)).toBe(n);
  });

  it('validTree handles a 200,000-node path quickly', () => {
    const n = 200_000;
    const edges: [number, number][] = Array.from({ length: n - 1 }, (_, i): [number, number] => [i, i + 1]);
    const start = performance.now();
    expect(validTree(n, edges)).toBe(true);
    edges[n - 2] = [0, n - 2]; // replace the last edge with one that closes a cycle
    expect(validTree(n, edges)).toBe(false);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · find the redundant connection', () => {
  it('solves the two classic examples', () => {
    expect(findRedundantConnection([[1, 2], [1, 3], [2, 3]])).toEqual([2, 3]);
    expect(findRedundantConnection([[1, 2], [2, 3], [3, 4], [1, 4], [1, 5]])).toEqual([1, 4]);
  });

  it('returns the cycle edge that appears last, not the first edge in the cycle', () => {
    expect(findRedundantConnection([[2, 3], [1, 2], [1, 3], [3, 4]])).toEqual([1, 3]);
  });

  it('handles a self-loop and a duplicate edge', () => {
    expect(findRedundantConnection([[1, 2], [2, 2]])).toEqual([2, 2]);
    expect(findRedundantConnection([[1, 2], [1, 2]])).toEqual([1, 2]);
  });

  it('rejects empty input and nodes outside 1..n', () => {
    expect(() => findRedundantConnection([])).toThrow(RangeError);
    expect(() => findRedundantConnection([[1, 2], [0, 1]])).toThrow(RangeError);
  });

  it('matches "remove each edge, last first, and check for a tree" on random inputs', () => {
    const rand = mulberry32(3100);
    for (let t = 0; t < 200; t++) {
      const n = 2 + Math.floor(rand() * 9);
      const tree = randomTree(rand, n);
      const edges: [number, number][] = tree.map(([a, b]) => [a + 1, b + 1]);
      edges.push([1 + Math.floor(rand() * n), 1 + Math.floor(rand() * n)]);
      for (let i = edges.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [edges[i], edges[j]] = [edges[j]!, edges[i]!];
      }
      let expected: [number, number] | undefined;
      for (let i = edges.length - 1; i >= 0 && !expected; i--) {
        const rest = edges.filter((_, k) => k !== i).map(([a, b]): [number, number] => [a - 1, b - 1]);
        if (bruteValidTree(n, rest)) expected = edges[i];
      }
      expect(findRedundantConnection(edges)).toEqual(expected);
    }
  });

  it('finds the extra edge among 200,000 quickly', () => {
    const rand = mulberry32(4100);
    const n = 200_000;
    const edges: [number, number][] = randomTree(rand, n).map(([a, b]): [number, number] => [a + 1, b + 1]);
    edges.push([1, n]);
    const start = performance.now();
    const extra = findRedundantConnection(edges);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(edges).toContainEqual(extra);
  });
});
