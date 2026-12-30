import { describe, it, expect } from 'vitest';
import { canFinish, findCycle } from '../src/index';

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

// A random DAG: edges only go from a lower-ranked course to a higher-ranked one.
function randomDag(rand: () => number, n: number, m: number): [number, number][] {
  const rank = Array.from({ length: n }, (_, i) => i).sort(() => rand() - 0.5);
  const edges: [number, number][] = [];
  for (let e = 0; e < m; e++) {
    const x = Math.floor(rand() * n);
    const y = Math.floor(rand() * n);
    if (x === y) continue;
    const [lo, hi] = rank[x]! < rank[y]! ? [x, y] : [y, x];
    edges.push([hi, lo]); // lo before hi
  }
  return edges;
}

// Brute-force reference: repeatedly take any course whose prerequisites are all taken.
function bruteCanFinish(n: number, prereqs: [number, number][]): boolean {
  const taken = new Set<number>();
  let progress = true;
  while (progress) {
    progress = false;
    for (let c = 0; c < n; c++) {
      if (taken.has(c)) continue;
      if (prereqs.every(([a, b]) => a !== c || taken.has(b))) {
        taken.add(c);
        progress = true;
      }
    }
  }
  return taken.size === n;
}

// A valid cycle: non-empty, no repeats, and each course is a prerequisite of the next (wrapping round).
function isValidCycle(cycle: number[], prereqs: [number, number][]): boolean {
  if (cycle.length === 0 || new Set(cycle).size !== cycle.length) return false;
  const edges = new Set(prereqs.map(([a, b]) => `${b}>${a}`));
  return cycle.every((c, i) => edges.has(`${c}>${cycle[(i + 1) % cycle.length]}`));
}

describe('L1 · can every course be finished?', () => {
  it('solves the two small examples', () => {
    expect(canFinish(2, [[1, 0]])).toBe(true);
    expect(canFinish(2, [[1, 0], [0, 1]])).toBe(false);
  });

  it('handles no courses and courses without prerequisites', () => {
    expect(canFinish(0, [])).toBe(true);
    expect(canFinish(5, [])).toBe(true);
  });

  it('a course that requires itself can never be finished', () => {
    expect(canFinish(3, [[1, 0], [2, 2]])).toBe(false);
  });

  it('a diamond is fine, a longer cycle is not', () => {
    expect(canFinish(4, [[1, 0], [2, 0], [3, 1], [3, 2]])).toBe(true);
    expect(canFinish(4, [[1, 0], [2, 1], [3, 2], [1, 3]])).toBe(false);
  });

  it('duplicate prerequisites are harmless', () => {
    expect(canFinish(2, [[1, 0], [1, 0]])).toBe(true);
  });

  it('rejects course ids outside the range', () => {
    expect(() => canFinish(2, [[2, 0]])).toThrow(RangeError);
    expect(() => canFinish(2, [[0, -1]])).toThrow(RangeError);
  });

  it('matches a brute-force simulation on 300 random inputs', () => {
    const rand = mulberry32(98);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rand() * 10);
      const prereqs = rand() < 0.5 ? randomDag(rand, n, Math.floor(rand() * 20)) : randomPrereqs(rand, n, Math.floor(rand() * 12));
      expect(canFinish(n, prereqs)).toBe(bruteCanFinish(n, prereqs));
    }
  });
});

describe('L2 · large inputs without recursion', () => {
  it('a 100,000-course chain', () => {
    const n = 100_000;
    const prereqs: [number, number][] = Array.from({ length: n - 1 }, (_, i): [number, number] => [i + 1, i]);
    const start = performance.now();
    expect(canFinish(n, prereqs)).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('the same chain closed into one giant cycle', () => {
    const n = 100_000;
    const prereqs: [number, number][] = Array.from({ length: n - 1 }, (_, i): [number, number] => [i + 1, i]);
    prereqs.push([0, n - 1]);
    expect(canFinish(n, prereqs)).toBe(false);
  });

  it('100,000 courses and 300,000 prerequisites in linear time', () => {
    const rand = mulberry32(2098);
    const n = 100_000;
    const prereqs = randomDag(rand, n, 300_000);
    const start = performance.now();
    expect(canFinish(n, prereqs)).toBe(true);
    prereqs.push(prereqs[0]!.slice().reverse() as [number, number]); // add one back edge
    expect(canFinish(n, prereqs)).toBe(false);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('matches the brute force on medium random inputs', () => {
    const rand = mulberry32(2198);
    for (let t = 0; t < 20; t++) {
      const n = 40;
      const prereqs = randomDag(rand, n, 80);
      if (rand() < 0.5) prereqs.push(randomPrereqs(rand, n, 1)[0]!);
      expect(canFinish(n, prereqs)).toBe(bruteCanFinish(n, prereqs));
    }
  });
});

describe('L3 · show the cycle', () => {
  it('returns null when every course can be finished', () => {
    expect(findCycle(4, [[1, 0], [2, 0], [3, 1], [3, 2]])).toBeNull();
    expect(findCycle(0, [])).toBeNull();
  });

  it('finds a two-course cycle', () => {
    const prereqs: [number, number][] = [[1, 0], [0, 1]];
    const cycle = findCycle(2, prereqs)!;
    expect(cycle.slice().sort()).toEqual([0, 1]);
    expect(isValidCycle(cycle, prereqs)).toBe(true);
  });

  it('finds a self-loop as a cycle of one', () => {
    expect(findCycle(3, [[1, 0], [2, 2]])).toEqual([2]);
  });

  it('finds the cycle hidden behind courses that are fine', () => {
    // 0 -> 1 -> 2 -> 3 -> 1 is a cycle (1, 2, 3); 4 depends on the cycle; 5 is unrelated.
    const prereqs: [number, number][] = [[1, 0], [2, 1], [3, 2], [1, 3], [4, 3], [5, 0]];
    const cycle = findCycle(6, prereqs)!;
    expect(cycle.slice().sort()).toEqual([1, 2, 3]);
    expect(isValidCycle(cycle, prereqs)).toBe(true);
  });

  it('finds the 100,000-course cycle without recursion', () => {
    const n = 100_000;
    const prereqs: [number, number][] = Array.from({ length: n - 1 }, (_, i): [number, number] => [i + 1, i]);
    prereqs.push([0, n - 1]);
    const cycle = findCycle(n, prereqs)!;
    expect(cycle.length).toBe(n);
    expect(isValidCycle(cycle, prereqs)).toBe(true);
  });

  it('returns a valid cycle exactly when the brute force says it is impossible', () => {
    const rand = mulberry32(3098);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rand() * 10);
      const prereqs = randomPrereqs(rand, n, Math.floor(rand() * 14));
      const cycle = findCycle(n, prereqs);
      if (bruteCanFinish(n, prereqs)) expect(cycle).toBeNull();
      else expect(isValidCycle(cycle!, prereqs)).toBe(true);
    }
  });
});
