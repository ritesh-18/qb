import { describe, it, expect } from 'vitest';
import { findOrder, scheduleBySemester } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomPrereqs(rand: () => number, n: number, m: number): [number, number][] {
  return Array.from({ length: m }, (): [number, number] => [Math.floor(rand() * n), Math.floor(rand() * n)]);
}

// A random DAG: shuffle the courses, and only add edges from earlier to later in the shuffle.
function randomDag(rand: () => number, n: number, m: number): [number, number][] {
  const perm = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [perm[i], perm[j]] = [perm[j]!, perm[i]!];
  }
  const edges: [number, number][] = [];
  for (let e = 0; e < m; e++) {
    const x = Math.floor(rand() * n);
    const y = Math.floor(rand() * n);
    if (x === y) continue;
    const [lo, hi] = x < y ? [x, y] : [y, x];
    edges.push([perm[hi]!, perm[lo]!]); // perm[lo] before perm[hi]
  }
  return edges;
}

function isValidOrder(n: number, order: number[], prereqs: [number, number][]): boolean {
  if (order.length !== n) return false;
  const pos = new Map<number, number>();
  order.forEach((c, i) => pos.set(c, i));
  if (pos.size !== n || order.some((c) => !Number.isInteger(c) || c < 0 || c >= n)) return false;
  return prereqs.every(([a, b]) => pos.get(b)! < pos.get(a)!);
}

// Brute-force reference: each round, take every course whose prerequisites were all taken in earlier rounds.
function bruteSemesters(n: number, prereqs: [number, number][]): number[][] {
  const taken = new Set<number>();
  const semesters: number[][] = [];
  for (;;) {
    const now: number[] = [];
    for (let c = 0; c < n; c++) {
      if (!taken.has(c) && prereqs.every(([a, b]) => a !== c || taken.has(b))) now.push(c);
    }
    if (now.length === 0) break;
    now.forEach((c) => taken.add(c));
    semesters.push(now);
  }
  return taken.size === n ? semesters : [];
}

describe('L1 · a valid course order', () => {
  it('orders the small examples', () => {
    expect(findOrder(2, [[1, 0]])).toEqual([0, 1]);
    const prereqs: [number, number][] = [[1, 0], [2, 0], [3, 1], [3, 2]];
    expect(isValidOrder(4, findOrder(4, prereqs), prereqs)).toBe(true);
  });

  it('returns [] when there is a cycle', () => {
    expect(findOrder(2, [[1, 0], [0, 1]])).toEqual([]);
    expect(findOrder(3, [[0, 0]])).toEqual([]);
  });

  it('returns every course when there are no prerequisites', () => {
    expect(findOrder(3, []).slice().sort()).toEqual([0, 1, 2]);
    expect(findOrder(0, [])).toEqual([]);
    expect(findOrder(1, [])).toEqual([0]);
  });

  it('handles duplicate prerequisites', () => {
    expect(findOrder(2, [[0, 1], [0, 1]])).toEqual([1, 0]);
  });

  it('rejects course ids outside the range', () => {
    expect(() => findOrder(3, [[3, 0]])).toThrow(RangeError);
    expect(() => findOrder(3, [[0, 1.5]])).toThrow(RangeError);
  });

  it('agrees with the brute force on 300 random inputs', () => {
    const rand = mulberry32(99);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rand() * 10);
      const prereqs = rand() < 0.6 ? randomDag(rand, n, Math.floor(rand() * 20)) : randomPrereqs(rand, n, Math.floor(rand() * 10));
      const order = findOrder(n, prereqs);
      const possible = bruteSemesters(n, prereqs).length > 0 || n === 0;
      if (possible) expect(isValidOrder(n, order, prereqs)).toBe(true);
      else expect(order).toEqual([]);
    }
  });
});

describe('L2 · large inputs in linear time', () => {
  it('orders a 100,000-course chain given in reverse', () => {
    const n = 100_000;
    // Course i needs course i + 1, so the only valid order is n-1, n-2, ..., 0.
    const prereqs: [number, number][] = Array.from({ length: n - 1 }, (_, i): [number, number] => [i, i + 1]);
    const start = performance.now();
    const order = findOrder(n, prereqs);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(order[0]).toBe(n - 1);
    expect(order[n - 1]).toBe(0);
  });

  it('orders 100,000 courses with 300,000 prerequisites', () => {
    const rand = mulberry32(2099);
    const n = 100_000;
    const prereqs = randomDag(rand, n, 300_000);
    const start = performance.now();
    const order = findOrder(n, prereqs);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(isValidOrder(n, order, prereqs)).toBe(true);
  });

  it('returns [] for a 100,000-course cycle', () => {
    const n = 100_000;
    const prereqs: [number, number][] = Array.from({ length: n }, (_, i): [number, number] => [(i + 1) % n, i]);
    expect(findOrder(n, prereqs)).toEqual([]);
  });

  it('only the cycle part blocks: a cycle anywhere means []', () => {
    expect(findOrder(5, [[1, 0], [2, 1], [4, 3], [3, 4]])).toEqual([]);
  });
});

describe('L3 · semesters', () => {
  it('groups the diamond into three semesters', () => {
    expect(scheduleBySemester(4, [[1, 0], [2, 0], [3, 1], [3, 2]])).toEqual([[0], [1, 2], [3]]);
  });

  it('puts a course in the semester after its LATEST prerequisite', () => {
    // 3 needs 0 (semester 1) and 2 (semester 3), so 3 goes in semester 4.
    expect(scheduleBySemester(4, [[1, 0], [2, 1], [3, 2], [3, 0]])).toEqual([[0], [1], [2], [3]]);
  });

  it('sorts each semester and handles courses without prerequisites', () => {
    expect(scheduleBySemester(5, [[0, 4]])).toEqual([[1, 2, 3, 4], [0]]);
    expect(scheduleBySemester(0, [])).toEqual([]);
  });

  it('returns [] when there is a cycle', () => {
    expect(scheduleBySemester(3, [[1, 0], [2, 1], [1, 2]])).toEqual([]);
  });

  it('matches the brute force on random inputs', () => {
    const rand = mulberry32(3099);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rand() * 10);
      const prereqs = rand() < 0.7 ? randomDag(rand, n, Math.floor(rand() * 20)) : randomPrereqs(rand, n, Math.floor(rand() * 10));
      expect(scheduleBySemester(n, prereqs)).toEqual(bruteSemesters(n, prereqs));
    }
  });

  it('handles 100,000 courses quickly', () => {
    const rand = mulberry32(4099);
    const n = 100_000;
    const prereqs = randomDag(rand, n, 200_000);
    const start = performance.now();
    const semesters = scheduleBySemester(n, prereqs);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(semesters.reduce((sum, s) => sum + s.length, 0)).toBe(n);
  });
});
