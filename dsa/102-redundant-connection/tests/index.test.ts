import { describe, it, expect } from 'vitest';
import { findRedundantConnection, findRedundantDirectedConnection, type Edge } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(rand: () => number, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

// Random tree on 1..n as [parent, child] edges, rooted at a random node.
function randomTree(rand: () => number, n: number): { edges: Edge[]; root: number } {
  const order = shuffle(rand, Array.from({ length: n }, (_, i) => i + 1));
  const edges: Edge[] = [];
  for (let i = 1; i < n; i++) edges.push([order[Math.floor(rand() * i)]!, order[i]!]);
  return { edges, root: order[0]! };
}

// Brute force (undirected): try removing edges from last to first; keep the first removal that leaves a tree.
function isUndirectedTree(n: number, edges: Edge[]): boolean {
  const adj: number[][] = Array.from({ length: n + 1 }, () => []);
  for (const [a, b] of edges) { adj[a]!.push(b); adj[b]!.push(a); }
  const seen = new Set<number>([1]);
  const stack = [1];
  while (stack.length) for (const v of adj[stack.pop()!]!) if (!seen.has(v)) { seen.add(v); stack.push(v); }
  return seen.size === n && edges.length === n - 1;
}
function bruteUndirected(edges: Edge[]): Edge {
  for (let i = edges.length - 1; i >= 0; i--) {
    if (isUndirectedTree(edges.length, edges.filter((_, j) => j !== i))) return edges[i]!;
  }
  throw new Error('unreachable');
}

// Brute force (directed): rooted tree = one root, every other node has exactly one parent, all reachable.
function isRootedTree(n: number, edges: Edge[]): boolean {
  const indeg = new Array<number>(n + 1).fill(0);
  const adj: number[][] = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of edges) { indeg[v]!++; adj[u]!.push(v); }
  const roots = [];
  for (let i = 1; i <= n; i++) { if (indeg[i] === 0) roots.push(i); else if (indeg[i]! > 1) return false; }
  if (roots.length !== 1) return false;
  const seen = new Set<number>([roots[0]!]);
  const stack = [roots[0]!];
  while (stack.length) for (const v of adj[stack.pop()!]!) if (!seen.has(v)) { seen.add(v); stack.push(v); }
  return seen.size === n;
}
function bruteDirected(edges: Edge[]): Edge {
  for (let i = edges.length - 1; i >= 0; i--) {
    if (isRootedTree(edges.length, edges.filter((_, j) => j !== i))) return edges[i]!;
  }
  throw new Error('unreachable');
}

function undirectedCase(rand: () => number, n: number): Edge[] {
  const { edges } = randomTree(rand, n);
  const have = new Set(edges.map(([a, b]) => `${Math.min(a, b)},${Math.max(a, b)}`));
  for (;;) {
    const a = 1 + Math.floor(rand() * n);
    const b = 1 + Math.floor(rand() * n);
    if (a === b || have.has(`${Math.min(a, b)},${Math.max(a, b)}`)) continue;
    edges.push([a, b]);
    return shuffle(rand, edges);
  }
}

function directedCase(rand: () => number, n: number): Edge[] {
  const { edges } = randomTree(rand, n);
  const have = new Set(edges.map(([a, b]) => `${a},${b}`));
  for (;;) {
    const u = 1 + Math.floor(rand() * n);
    const v = 1 + Math.floor(rand() * n);
    if (u === v || have.has(`${u},${v}`) || have.has(`${v},${u}`)) continue;
    edges.push([u, v]);
    return shuffle(rand, edges);
  }
}

describe('L1 · undirected redundant edge', () => {
  it('finds the extra edge in a triangle', () => {
    expect(findRedundantConnection([[1, 2], [1, 3], [2, 3]])).toEqual([2, 3]);
  });

  it('returns the cycle edge that appears last in the input', () => {
    expect(findRedundantConnection([[1, 2], [2, 3], [3, 4], [1, 4], [1, 5]])).toEqual([1, 4]);
    expect(findRedundantConnection([[3, 4], [1, 4], [1, 5], [1, 2], [2, 3]])).toEqual([2, 3]);
  });

  it('handles the smallest possible input: two nodes joined twice', () => {
    expect(findRedundantConnection([[1, 2], [2, 1]])).toEqual([2, 1]);
  });

  it('throws RangeError for empty input or an out-of-range node', () => {
    expect(() => findRedundantConnection([])).toThrow(RangeError);
    expect(() => findRedundantConnection([[1, 2], [2, 3], [1, 4]])).toThrow(RangeError);
    expect(() => findRedundantConnection([[0, 1], [1, 2]])).toThrow(RangeError);
  });

  it('matches brute force (remove each edge, check for a tree) on 300 random graphs', () => {
    const rand = mulberry32(102);
    for (let t = 0; t < 300; t++) {
      const edges = undirectedCase(rand, 3 + Math.floor(rand() * 20));
      expect(findRedundantConnection(edges)).toEqual(bruteUndirected(edges));
    }
  });
});

describe('L2 · near-linear time on 100,000 nodes', () => {
  it('answers a 100,000-edge graph quickly, with the extra edge hidden mid-list', () => {
    const rand = mulberry32(9);
    const n = 100_000;
    const edges = undirectedCase(rand, n);
    const start = performance.now();
    const got = findRedundantConnection(edges);
    expect(performance.now() - start).toBeLessThan(1500);
    // Check without brute force: removing `got` must leave a tree, and every other edge on the
    // cycle (the tree path between got's endpoints) must appear earlier in the input.
    const key = (a: number, b: number) => `${Math.min(a, b)},${Math.max(a, b)}`;
    const index = new Map(edges.map(([a, b], i) => [key(a, b), i] as const));
    const gotIndex = index.get(key(got[0], got[1]))!;
    const rest = edges.filter((_, i) => i !== gotIndex);
    expect(isUndirectedTree(n, rest)).toBe(true);
    const adj: number[][] = Array.from({ length: n + 1 }, () => []);
    for (const [a, b] of rest) { adj[a]!.push(b); adj[b]!.push(a); }
    const parent = new Int32Array(n + 1).fill(-1);
    parent[got[0]] = got[0];
    const queue = [got[0]];
    for (let qi = 0; qi < queue.length; qi++) {
      for (const v of adj[queue[qi]!]!) if (parent[v] === -1) { parent[v] = queue[qi]!; queue.push(v); }
    }
    for (let v = got[1]; v !== got[0]; v = parent[v]!) {
      expect(index.get(key(v, parent[v]!))!).toBeLessThan(gotIndex);
    }
  });

  it('handles a 100,000-node path closed into a ring', () => {
    const n = 100_000;
    const edges: Edge[] = [];
    for (let i = 1; i < n; i++) edges.push([i, i + 1]);
    edges.push([n, 1]);
    expect(findRedundantConnection(edges)).toEqual([n, 1]);
  });

  it('handles a star where the extra edge comes first', () => {
    const n = 50_000;
    const edges: Edge[] = [[2, 3]];
    for (let i = 2; i <= n; i++) edges.push([1, i]);
    expect(findRedundantConnection(edges)).toEqual([1, 3]);
  });

  it('agrees with brute force on 20 larger random graphs (n = 150)', () => {
    const rand = mulberry32(44);
    for (let t = 0; t < 20; t++) {
      const edges = undirectedCase(rand, 150);
      expect(findRedundantConnection(edges)).toEqual(bruteUndirected(edges));
    }
  });
});

describe('L3 · directed version (rooted tree plus one edge)', () => {
  it('node with two parents, no cycle: remove the later parent edge', () => {
    expect(findRedundantDirectedConnection([[1, 2], [1, 3], [2, 3]])).toEqual([2, 3]);
  });

  it('cycle through the root, no node with two parents: remove the last cycle edge', () => {
    expect(findRedundantDirectedConnection([[1, 2], [2, 3], [3, 4], [4, 1], [1, 5]])).toEqual([4, 1]);
  });

  it('two parents and a cycle: remove the parent edge that is on the cycle, even if it came first', () => {
    // Node 1 has two parents (2 and 3), and 1 -> 4 -> 2 -> 1 is a cycle. Removing the later
    // parent edge [3,1] would leave the cycle, so the earlier one, [2,1], must go.
    expect(findRedundantDirectedConnection([[2, 1], [3, 1], [4, 2], [1, 4]])).toEqual([2, 1]);
  });

  it('throws RangeError for an out-of-range node', () => {
    expect(() => findRedundantDirectedConnection([[1, 2], [2, 5]])).toThrow(RangeError);
  });

  it('matches brute force on 400 random rooted trees plus one edge', () => {
    const rand = mulberry32(1020);
    for (let t = 0; t < 400; t++) {
      const edges = directedCase(rand, 3 + Math.floor(rand() * 15));
      expect(findRedundantDirectedConnection(edges)).toEqual(bruteDirected(edges));
    }
  });
});
