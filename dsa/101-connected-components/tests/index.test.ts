import { describe, it, expect } from 'vitest';
import { countComponents, UnionFind, componentsAfterEach, type Edge } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute-force reference: flood fill with an explicit stack over an adjacency matrix.
function bruteCount(n: number, edges: Edge[]): number {
  const adj: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  for (const [a, b] of edges) { adj[a]![b] = true; adj[b]![a] = true; }
  const seen = new Array<boolean>(n).fill(false);
  let count = 0;
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    count++;
    const stack = [s];
    seen[s] = true;
    while (stack.length) {
      const u = stack.pop()!;
      for (let v = 0; v < n; v++) if (adj[u]![v] && !seen[v]) { seen[v] = true; stack.push(v); }
    }
  }
  return count;
}

function randomEdges(rand: () => number, n: number, m: number): Edge[] {
  const edges: Edge[] = [];
  for (let i = 0; i < m; i++) edges.push([Math.floor(rand() * n), Math.floor(rand() * n)]);
  return edges;
}

describe('L1 · count components', () => {
  it('counts the components in a small graph', () => {
    expect(countComponents(5, [[0, 1], [1, 2], [3, 4]])).toBe(2);
    expect(countComponents(5, [[0, 1], [1, 2], [2, 3], [3, 4]])).toBe(1);
  });

  it('handles no nodes, no edges and isolated nodes', () => {
    expect(countComponents(0, [])).toBe(0);
    expect(countComponents(1, [])).toBe(1);
    expect(countComponents(4, [])).toBe(4);
  });

  it('ignores duplicate edges, reversed duplicates and self-loops', () => {
    expect(countComponents(4, [[0, 1], [1, 0], [0, 1], [2, 2]])).toBe(3);
  });

  it('throws RangeError for a negative n or an out-of-range node', () => {
    expect(() => countComponents(-1, [])).toThrow(RangeError);
    expect(() => countComponents(3, [[0, 3]])).toThrow(RangeError);
    expect(() => countComponents(3, [[-1, 0]])).toThrow(RangeError);
  });

  it('matches a brute-force flood fill on 200 random graphs', () => {
    const rand = mulberry32(101);
    for (let t = 0; t < 200; t++) {
      const n = 1 + Math.floor(rand() * 30);
      const edges = randomEdges(rand, n, Math.floor(rand() * n * 1.2));
      expect(countComponents(n, edges)).toBe(bruteCount(n, edges));
    }
  });
});

describe('L2 · union-find, no recursion, near O(1) operations', () => {
  it('UnionFind tracks find, union, connected and count', () => {
    const uf = new UnionFind(6);
    expect(uf.count).toBe(6);
    expect(uf.union(0, 1)).toBe(true);
    expect(uf.union(1, 2)).toBe(true);
    expect(uf.union(0, 2)).toBe(false); // already joined
    expect(uf.connected(0, 2)).toBe(true);
    expect(uf.connected(0, 3)).toBe(false);
    expect(uf.find(2)).toBe(uf.find(0));
    expect(uf.count).toBe(4);
  });

  it('UnionFind rejects bad input with RangeError', () => {
    expect(() => new UnionFind(-2)).toThrow(RangeError);
    const uf = new UnionFind(3);
    expect(() => uf.find(3)).toThrow(RangeError);
    expect(() => uf.union(0, 1.5)).toThrow(RangeError);
  });

  it('handles a 200,000-node path graph (recursive DFS would overflow the stack)', () => {
    const n = 200_000;
    const edges: Edge[] = [];
    for (let i = 0; i + 1 < n; i++) edges.push([i, i + 1]);
    expect(countComponents(n, edges)).toBe(1);
  });

  it('survives the worst case for naive union: 200k unions onto node 0, then 200k queries', () => {
    const n = 200_000;
    const start = performance.now();
    const uf = new UnionFind(n);
    for (let i = 1; i < n; i++) uf.union(0, i);
    let joined = 0;
    for (let i = 0; i < n; i++) if (uf.connected(i, n - 1 - i)) joined++;
    expect(performance.now() - start).toBeLessThan(1500);
    expect(joined).toBe(n);
    expect(uf.count).toBe(1);
  });

  it('300k random unions on 100k nodes finish quickly and agree with a second run', () => {
    const rand = mulberry32(7);
    const n = 100_000;
    const edges = randomEdges(rand, n, 300_000);
    const start = performance.now();
    const a = countComponents(n, edges);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(countComponents(n, [...edges].reverse())).toBe(a);
  });
});

describe('L3 · component count after each edge (stream)', () => {
  it('reports the count after every edge', () => {
    expect(componentsAfterEach(5, [[0, 1], [2, 3], [1, 0], [1, 2], [4, 4], [3, 4]])).toEqual([4, 3, 3, 2, 2, 1]);
  });

  it('returns an empty list for no edges', () => {
    expect(componentsAfterEach(3, [])).toEqual([]);
  });

  it('never increases and ends at the batch answer', () => {
    const rand = mulberry32(55);
    for (let t = 0; t < 50; t++) {
      const n = 1 + Math.floor(rand() * 40);
      const edges = randomEdges(rand, n, 1 + Math.floor(rand() * 60));
      const counts = componentsAfterEach(n, edges);
      expect(counts).toHaveLength(edges.length);
      for (let i = 1; i < counts.length; i++) expect(counts[i]!).toBeLessThanOrEqual(counts[i - 1]!);
      expect(counts[counts.length - 1]).toBe(bruteCount(n, edges));
    }
  });

  it('matches brute force on every prefix of a random stream', () => {
    const rand = mulberry32(3);
    const n = 25;
    const edges = randomEdges(rand, n, 40);
    const expected = edges.map((_, i) => bruteCount(n, edges.slice(0, i + 1)));
    expect(componentsAfterEach(n, edges)).toEqual(expected);
  });

  it('throws RangeError on an out-of-range node in the stream', () => {
    expect(() => componentsAfterEach(2, [[0, 1], [1, 2]])).toThrow(RangeError);
  });
});
