import { describe, it, expect } from 'vitest';
import { networkDelayTime, shortestPath, type Edge } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomGraph(rand: () => number, n: number, m: number, maxW: number): Edge[] {
  const edges: Edge[] = [];
  for (let i = 0; i < m; i++) {
    edges.push([1 + Math.floor(rand() * n), 1 + Math.floor(rand() * n), Math.floor(rand() * (maxW + 1))]);
  }
  return edges;
}

// Brute-force reference: Bellman-Ford, O(n · m).
function bellmanFord(edges: Edge[], n: number, k: number): number[] {
  const dist = new Array<number>(n + 1).fill(Infinity);
  dist[k] = 0;
  for (let round = 1; round < n; round++) {
    let changed = false;
    for (const [u, v, w] of edges) {
      if (dist[u]! + w < dist[v]!) { dist[v] = dist[u]! + w; changed = true; }
    }
    if (!changed) break;
  }
  return dist;
}
function bruteDelay(edges: Edge[], n: number, k: number): number {
  const d = bellmanFord(edges, n, k).slice(1);
  return d.some((x) => x === Infinity) ? -1 : Math.max(...d);
}

// Checks that `path` is a real route from k to target whose total time is `time`.
function routeCost(edges: Edge[], path: number[]): number {
  let total = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    let best = Infinity;
    for (const [u, v, w] of edges) if (u === path[i] && v === path[i + 1] && w < best) best = w;
    if (best === Infinity) return NaN; // not an edge
    total += best;
  }
  return total;
}

describe('L1 · network delay time', () => {
  it('solves the classic example', () => {
    expect(networkDelayTime([[2, 1, 1], [2, 3, 1], [3, 4, 1]], 4, 2)).toBe(2);
  });

  it('returns -1 when some node is unreachable (edges are one-way)', () => {
    expect(networkDelayTime([[1, 2, 1]], 2, 2)).toBe(-1);
    expect(networkDelayTime([], 3, 1)).toBe(-1);
  });

  it('handles a single node, zero-weight edges and parallel edges', () => {
    expect(networkDelayTime([], 1, 1)).toBe(0);
    expect(networkDelayTime([[1, 2, 0], [2, 3, 0]], 3, 1)).toBe(0);
    expect(networkDelayTime([[1, 2, 9], [1, 2, 4], [1, 2, 7]], 2, 1)).toBe(4);
  });

  it('prefers a longer route with a smaller total time', () => {
    expect(networkDelayTime([[1, 2, 10], [1, 3, 1], [3, 4, 1], [4, 2, 1]], 4, 1)).toBe(3);
  });

  it('throws RangeError for a negative weight, a bad node or a bad n', () => {
    expect(() => networkDelayTime([[1, 2, -1]], 2, 1)).toThrow(RangeError);
    expect(() => networkDelayTime([[1, 5, 1]], 2, 1)).toThrow(RangeError);
    expect(() => networkDelayTime([], 2, 3)).toThrow(RangeError);
    expect(() => networkDelayTime([], 0, 1)).toThrow(RangeError);
  });

  it('matches Bellman-Ford on 300 random graphs', () => {
    const rand = mulberry32(104);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rand() * 12);
      const edges = randomGraph(rand, n, Math.floor(rand() * n * 4), 20);
      const k = 1 + Math.floor(rand() * n);
      expect(networkDelayTime(edges, n, k)).toBe(bruteDelay(edges, n, k));
    }
  });
});

describe('L2 · O((n + m) log n) with a heap', () => {
  it('100,000 nodes and 300,000 edges finish quickly (O(n²) Dijkstra would not)', () => {
    const rand = mulberry32(42);
    const n = 100_000;
    const edges = randomGraph(rand, n, 300_000, 1000);
    for (let i = 1; i < n; i++) edges.push([i, i + 1, 100_000]); // guarantees everything is reachable
    const start = performance.now();
    const got = networkDelayTime(edges, n, 1);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toBe(404_050);
  });

  it('a 100,000-node chain gives the sum of its weights', () => {
    const n = 100_000;
    const edges: Edge[] = [];
    for (let i = n - 1; i >= 1; i--) edges.push([i, i + 1, 3]);
    expect(networkDelayTime(edges, n, 1)).toBe(3 * (n - 1));
  });

  it('handles many decrease-key events: a star whose distances keep improving', () => {
    // Node 1 reaches every node directly but slowly; node 2 reaches every node faster.
    const n = 50_000;
    const edges: Edge[] = [[1, 2, 1]];
    for (let v = 3; v <= n; v++) edges.push([1, v, 1_000_000 - v], [2, v, v]);
    expect(networkDelayTime(edges, n, 1)).toBe(1 + n);
  });

  it('matches Bellman-Ford on 30 medium random graphs with fractional weights', () => {
    const rand = mulberry32(5);
    for (let t = 0; t < 30; t++) {
      const n = 60;
      const edges = randomGraph(rand, n, 400, 50).map(([u, v, w]) => [u, v, w / 4] as Edge);
      const k = 1 + Math.floor(rand() * n);
      expect(networkDelayTime(edges, n, k)).toBe(bruteDelay(edges, n, k));
    }
  });
});

describe('L3 · reconstruct the fastest route', () => {
  it('returns the time and the route', () => {
    const edges: Edge[] = [[1, 2, 10], [1, 3, 1], [3, 4, 1], [4, 2, 1]];
    expect(shortestPath(edges, 4, 1, 2)).toEqual({ time: 3, path: [1, 3, 4, 2] });
  });

  it('returns a one-node route to itself and null when unreachable', () => {
    expect(shortestPath([[1, 2, 5]], 3, 2, 2)).toEqual({ time: 0, path: [2] });
    expect(shortestPath([[1, 2, 5]], 3, 1, 3)).toBeNull();
  });

  it('throws RangeError for an out-of-range target', () => {
    expect(() => shortestPath([[1, 2, 5]], 2, 1, 3)).toThrow(RangeError);
  });

  it('every returned route is real and optimal on 300 random graphs', () => {
    const rand = mulberry32(1040);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rand() * 10);
      const edges = randomGraph(rand, n, Math.floor(rand() * n * 3), 15);
      const k = 1 + Math.floor(rand() * n);
      const target = 1 + Math.floor(rand() * n);
      const best = bellmanFord(edges, n, k)[target]!;
      const got = shortestPath(edges, n, k, target);
      if (best === Infinity) { expect(got).toBeNull(); continue; }
      expect(got).not.toBeNull();
      expect(got!.time).toBe(best);
      expect(got!.path[0]).toBe(k);
      expect(got!.path[got!.path.length - 1]).toBe(target);
      expect(routeCost(edges, got!.path)).toBe(best);
    }
  });

  it('reconstructs a 50,000-hop route without recursion', () => {
    const n = 50_000;
    const edges: Edge[] = [];
    for (let i = 1; i < n; i++) edges.push([i, i + 1, 1]);
    const got = shortestPath(edges, n, 1, n)!;
    expect(got.time).toBe(n - 1);
    expect(got.path).toHaveLength(n);
    expect(got.path[12_345]).toBe(12_346);
  });
});
