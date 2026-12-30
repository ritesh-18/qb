import { describe, it, expect } from 'vitest';
import { minCostConnectPoints, minCostWithExisting, type Point } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomPoints(rand: () => number, n: number, range: number): Point[] {
  return Array.from({ length: n }, () => [Math.floor(rand() * (2 * range + 1)) - range, Math.floor(rand() * (2 * range + 1)) - range] as Point);
}

// Brute-force reference: Kruskal over all n² / 2 edges, with free edges for existing cables.
function bruteKruskal(points: Point[], existing: [number, number][] = []): number {
  const n = points.length;
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
  for (const [a, b] of existing) parent[find(a)] = find(b);
  const edges: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      edges.push([Math.abs(points[i]![0] - points[j]![0]) + Math.abs(points[i]![1] - points[j]![1]), i, j]);
    }
  }
  edges.sort((a, b) => a[0] - b[0]);
  let total = 0;
  for (const [w, i, j] of edges) {
    const ri = find(i), rj = find(j);
    if (ri !== rj) { parent[ri] = rj; total += w; }
  }
  return total;
}

describe('L1 · minimum cost to connect all points', () => {
  it('solves the classic example', () => {
    expect(minCostConnectPoints([[0, 0], [2, 2], [3, 10], [5, 2], [7, 0]])).toBe(20);
  });

  it('returns 0 for no points or one point', () => {
    expect(minCostConnectPoints([])).toBe(0);
    expect(minCostConnectPoints([[5, -5]])).toBe(0);
  });

  it('handles duplicate points, negative coordinates and a straight line', () => {
    expect(minCostConnectPoints([[1, 1], [1, 1], [1, 1]])).toBe(0);
    expect(minCostConnectPoints([[-3, -4], [3, 4]])).toBe(14);
    expect(minCostConnectPoints([[0, 0], [10, 0], [3, 0], [7, 0]])).toBe(10);
  });

  it('handles large coordinates exactly', () => {
    expect(minCostConnectPoints([[-1_000_000, -1_000_000], [1_000_000, 1_000_000], [0, 0]])).toBe(4_000_000);
  });

  it('throws RangeError for a non-finite coordinate', () => {
    expect(() => minCostConnectPoints([[0, 0], [NaN, 1]])).toThrow(RangeError);
    expect(() => minCostConnectPoints([[Infinity, 0], [0, 1]])).toThrow(RangeError);
  });

  it('matches Kruskal on 200 random point sets', () => {
    const rand = mulberry32(106);
    for (let t = 0; t < 200; t++) {
      const pts = randomPoints(rand, 1 + Math.floor(rand() * 30), 50);
      expect(minCostConnectPoints(pts)).toBe(bruteKruskal(pts));
    }
  });
});

describe('L2 · O(n²) time and O(n) memory for a dense graph', () => {
  it('4,000 points finish quickly (building and sorting all 8 million edges would not)', () => {
    const rand = mulberry32(2);
    const pts = randomPoints(rand, 4000, 1_000_000);
    const start = performance.now();
    const got = minCostConnectPoints(pts);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toBe(102_729_606);
  });

  it('a 3,000-point grid with spacing 7 costs 7 · (n - 1)', () => {
    const pts: Point[] = [];
    for (let x = 0; x < 60; x++) for (let y = 0; y < 50; y++) pts.push([x * 7, y * 7]);
    expect(minCostConnectPoints(pts)).toBe(7 * (pts.length - 1));
  });

  it('2,000 identical points cost 0', () => {
    const pts: Point[] = Array.from({ length: 2000 }, () => [42, -42] as Point);
    expect(minCostConnectPoints(pts)).toBe(0);
  });

  it('matches Kruskal on 5 medium point sets (n = 300)', () => {
    const rand = mulberry32(60);
    for (let t = 0; t < 5; t++) {
      const pts = randomPoints(rand, 300, 10_000);
      expect(minCostConnectPoints(pts)).toBe(bruteKruskal(pts));
    }
  });
});

describe('L3 · some cables already exist', () => {
  it('existing cables cost nothing', () => {
    const pts: Point[] = [[0, 0], [2, 2], [3, 10], [5, 2], [7, 0]];
    expect(minCostWithExisting(pts, [])).toBe(20);
    expect(minCostWithExisting(pts, [[0, 2]])).toBe(11); // [0,0]-[3,10] is free; then 4 + 3 + 4
    expect(minCostWithExisting(pts, [[0, 1], [1, 2], [2, 3], [3, 4]])).toBe(0);
  });

  it('existing cables may repeat, form cycles or join a point to itself', () => {
    const pts: Point[] = [[0, 0], [10, 0], [20, 0], [30, 0]];
    expect(minCostWithExisting(pts, [[0, 1], [1, 0], [1, 1], [0, 1]])).toBe(20);
    expect(minCostWithExisting(pts, [[0, 3], [3, 0]])).toBe(20);
  });

  it('throws RangeError for an out-of-range index', () => {
    expect(() => minCostWithExisting([[0, 0], [1, 1]], [[0, 2]])).toThrow(RangeError);
    expect(() => minCostWithExisting([[0, 0], [1, 1]], [[-1, 0]])).toThrow(RangeError);
  });

  it('matches Kruskal with free edges on 200 random cases', () => {
    const rand = mulberry32(1060);
    for (let t = 0; t < 200; t++) {
      const n = 1 + Math.floor(rand() * 25);
      const pts = randomPoints(rand, n, 40);
      const existing: [number, number][] = [];
      const m = Math.floor(rand() * n);
      for (let i = 0; i < m; i++) existing.push([Math.floor(rand() * n), Math.floor(rand() * n)]);
      expect(minCostWithExisting(pts, existing)).toBe(bruteKruskal(pts, existing));
    }
  });

  it('stays O(n²) with 3,000 points and many existing cables', () => {
    const rand = mulberry32(9);
    const n = 3000;
    const pts = randomPoints(rand, n, 100_000);
    const existing: [number, number][] = [];
    for (let i = 0; i + 1 < n; i += 2) existing.push([i, i + 1]);
    const start = performance.now();
    const free = minCostWithExisting(pts, existing);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(free).toBeLessThan(minCostConnectPoints(pts));
  });
});
