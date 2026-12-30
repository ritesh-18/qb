import { describe, it, expect } from 'vitest';
import { GraphNode, buildGraph, buildNodes, reachable, toAdjList, cloneGraph, cloneGraphs } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A random undirected graph on n nodes, as an adjacency list with values 1..n.
function randomUndirected(rand: () => number, n: number, edges: number): number[][] {
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (let e = 0; e < edges; e++) {
    const a = 1 + Math.floor(rand() * n);
    const b = 1 + Math.floor(rand() * n);
    if (a === b) continue;
    adj[a - 1]!.push(b);
    adj[b - 1]!.push(a);
  }
  return adj;
}

// Brute-force reference: the obvious recursive clone with a memo map. Fine for small graphs.
function bruteClone(node: GraphNode | null, memo = new Map<GraphNode, GraphNode>()): GraphNode | null {
  if (!node) return null;
  const known = memo.get(node);
  if (known) return known;
  const copy = new GraphNode(node.val);
  memo.set(node, copy);
  copy.neighbors = node.neighbors.map((n) => bruteClone(n, memo)!);
  return copy;
}

// No node of the copy may be a node of the original.
function sharesNothing(original: GraphNode | null, copy: GraphNode | null): boolean {
  const originals = new Set(reachable(original));
  return reachable(copy).every((n) => !originals.has(n));
}

describe('L1 · deep-copy a graph', () => {
  it('copies the four-node cycle from the example', () => {
    const adj = [[2, 4], [1, 3], [2, 4], [1, 3]];
    const original = buildGraph(adj);
    const copy = cloneGraph(original);
    expect(copy).not.toBe(original);
    expect(toAdjList(copy)).toEqual(adj);
    expect(sharesNothing(original, copy)).toBe(true);
  });

  it('returns null for null and copies a lone node', () => {
    expect(cloneGraph(null)).toBeNull();
    const lone = new GraphNode(1);
    const copy = cloneGraph(lone)!;
    expect(copy).not.toBe(lone);
    expect(copy.val).toBe(1);
    expect(copy.neighbors).toEqual([]);
  });

  it('keeps cycles as cycles: each node is copied exactly once', () => {
    const original = buildGraph([[2], [1, 3], [2, 1]])!;
    original.neighbors.push(original.neighbors[0]!.neighbors[1]!); // 1 -> 3 too
    const copy = cloneGraph(original)!;
    const nodes = reachable(copy);
    expect(nodes.length).toBe(3);
    const three = nodes.find((n) => n.val === 3)!;
    expect(copy.neighbors[1]).toBe(three);
    expect(three.neighbors[1]).toBe(copy);
  });

  it('handles a self-loop', () => {
    const a = new GraphNode(1);
    a.neighbors.push(a);
    const copy = cloneGraph(a)!;
    expect(copy).not.toBe(a);
    expect(copy.neighbors[0]).toBe(copy);
  });

  it('changing the copy does not touch the original', () => {
    const original = buildGraph([[2], [1]])!;
    const copy = cloneGraph(original)!;
    copy.val = 99;
    copy.neighbors[0]!.neighbors = [];
    expect(toAdjList(original)).toEqual([[2], [1]]);
    expect(original.val).toBe(1);
  });

  it('matches a brute-force recursive clone on 200 random graphs', () => {
    const rand = mulberry32(92);
    for (let t = 0; t < 200; t++) {
      const n = 1 + Math.floor(rand() * 15);
      const original = buildGraph(randomUndirected(rand, n, Math.floor(rand() * 30)));
      const copy = cloneGraph(original);
      expect(toAdjList(copy)).toEqual(toAdjList(bruteClone(original)));
      expect(sharesNothing(original, copy)).toBe(true);
    }
  });
});

describe('L2 · large and deep graphs', () => {
  it('copies a 100,000-node path without a stack overflow', () => {
    const n = 100_000;
    const adj = Array.from({ length: n }, (_, i) => [i, i + 2].filter((v) => v >= 1 && v <= n));
    const original = buildGraph(adj);
    const start = performance.now();
    const copy = cloneGraph(original);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(reachable(copy).length).toBe(n);
    expect(toAdjList(copy)).toEqual(adj);
  });

  it('copies 50,000 nodes and 400,000 neighbour links quickly', () => {
    const rand = mulberry32(2092);
    const adj = randomUndirected(rand, 50_000, 200_000);
    for (let i = 0; i + 1 < adj.length; i++) adj[i]!.push(i + 2), adj[i + 1]!.push(i + 1); // keep it connected
    const original = buildGraph(adj);
    const start = performance.now();
    const copy = cloneGraph(original);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(toAdjList(copy)).toEqual(adj);
  });

  it('keeps neighbour order and duplicate neighbour links', () => {
    const adj = [[3, 2, 3], [1], [1, 1]];
    expect(toAdjList(cloneGraph(buildGraph(adj)))).toEqual(adj);
  });

  it('copies only what is reachable', () => {
    const nodes = buildNodes([[2], [1], [4], [3]]);
    const copy = cloneGraph(nodes[0]!);
    expect(reachable(copy).map((n) => n.val).sort()).toEqual([1, 2]);
  });
});

describe('L3 · clone several entry points at once', () => {
  it('copies two separate components', () => {
    const nodes = buildNodes([[2], [1], [4], [3]]);
    const [a, c] = cloneGraphs([nodes[0]!, nodes[2]!]);
    expect(toAdjList(a!)).toEqual([[2], [1]]);
    expect(a!.neighbors[0]!.val).toBe(2);
    expect(c!.val).toBe(3);
    expect(c!.neighbors[0]!.neighbors[0]).toBe(c);
  });

  it('shares one copy between entry points that reach the same nodes', () => {
    const nodes = buildNodes([[2], [1, 3], [2]]);
    const copies = cloneGraphs([nodes[0]!, nodes[2]!]);
    expect(copies[0]!.neighbors[0]).toBe(copies[1]!.neighbors[0]);
    expect(nodes).not.toContain(copies[0]);
  });

  it('returns the same copy when an entry point is repeated', () => {
    const nodes = buildNodes([[2], [1]]);
    const copies = cloneGraphs([nodes[1]!, nodes[0]!, nodes[1]!]);
    expect(copies.length).toBe(3);
    expect(copies[0]).toBe(copies[2]);
    expect(copies[1]!.neighbors[0]).toBe(copies[0]);
  });

  it('returns [] for no entry points and works on directed graphs', () => {
    expect(cloneGraphs([])).toEqual([]);
    const nodes = buildNodes([[2], [3], []]); // 1 -> 2 -> 3, one-way
    const [three, one] = cloneGraphs([nodes[2]!, nodes[0]!]);
    expect(three!.neighbors).toEqual([]);
    expect(one!.neighbors[0]!.neighbors[0]).toBe(three);
  });

  it('matches cloning every node with one shared memo on random graphs', () => {
    const rand = mulberry32(3092);
    for (let t = 0; t < 100; t++) {
      const n = 1 + Math.floor(rand() * 12);
      const nodes = buildNodes(randomUndirected(rand, n, Math.floor(rand() * 10)));
      const picks = Array.from({ length: Math.floor(rand() * 5) }, () => nodes[Math.floor(rand() * n)]!);
      const memo = new Map<GraphNode, GraphNode>();
      const expected = picks.map((p) => bruteClone(p, memo)!);
      const actual = cloneGraphs(picks);
      expect(actual.map((x) => toAdjList(x))).toEqual(expected.map((x) => toAdjList(x)));
      for (let i = 0; i < picks.length; i++) {
        for (let j = 0; j < picks.length; j++) {
          expect(actual[i] === actual[j]).toBe(picks[i] === picks[j]);
        }
      }
    }
  });
});
